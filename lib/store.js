/**
 * @file lib/store.js
 * Zero-native-addon dual-driver store (node:sqlite WAL primary, hardened file fallback)
 * with bounded LRU RAM caches, PN/LID alias mapping, and auth completeness guards.
 */

import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import {
  BufferJSON,
  initAuthCreds,
  jidNormalizedUser,
  proto,
  useMultiFileAuthState
} from '@rexxhayanasi/elaina-baileys'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')

const GROUP_META_RAM_MAX = 300
const GROUP_META_RAM_TTL_MS = 5 * 60 * 1000
const MSG_RAM_MAX = 2000
const MSG_RAM_TTL_MS = 30 * 60 * 1000
const LID_RAM_MAX = 5000
const RETRY_CACHE_MAX = 2000
const PROCESSED_RAM_MAX = 5000
const MSG_FLUSH_INTERVAL_MS = 1500
const MSG_FLUSH_BATCH_SIZE = 50
const FILE_LID_FLUSH_DELAY_MS = 2000

const SIGNAL_KEY_PREFIXES = [
  'app-state-sync-version',
  'app-state-sync-key',
  'sender-key-memory',
  'username-mapping',
  'identity-key',
  'lid-mapping',
  'device-list',
  'sender-key',
  'pre-key',
  'session',
  'tctoken'
]

/**
 * Returns true if credentials hold incomplete mid-pairing fields that must not be persisted.
 */
export function isIncompletePairingCreds(creds) {
  return Boolean(creds?.me?.id && !creds.account)
}

/**
 * Returns true when auth credentials are safe to write to persistent storage.
 */
export function canPersistAuthCreds(creds) {
  return !isIncompletePairingCreds(creds)
}

/**
 * Returns true when credentials represent a completed WhatsApp session.
 */
export function isAuthCredsComplete(creds) {
  return Boolean(creds?.me?.id && creds?.account && creds.registered === true)
}

/**
 * Promotes legacy credentials that have account and me.id fields to registered status.
 */
export function migrateLegacyAuthCreds(creds) {
  if (creds?.me?.id && creds?.account && creds.registered === false) {
    creds.registered = true
    return true
  }
  return false
}

function normalizeJidSafe(jid) {
  if (!jid || typeof jid !== 'string') return ''
  const trimmed = jid.trim()
  if (!trimmed) return ''
  try {
    return jidNormalizedUser(trimmed)
  } catch {
    return trimmed
  }
}

function reviveLegacyBuffers(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 12) return value
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return value
  if (value.type === 'Buffer') {
    if (typeof value.data === 'string') return Buffer.from(value.data, 'base64')
    if (Array.isArray(value.data)) return Buffer.from(value.data)
  }
  if (Array.isArray(value)) {
    return value.map((item) => reviveLegacyBuffers(item, depth + 1))
  }
  const keys = Object.keys(value)
  if (keys.length > 0 && keys.every((k) => /^\d+$/.test(k))) {
    return Buffer.from(keys.sort((a, b) => Number(a) - Number(b)).map((k) => Number(value[k])))
  }
  for (const key of keys) {
    value[key] = reviveLegacyBuffers(value[key], depth + 1)
  }
  return value
}

function serializeMessageJson(message) {
  return JSON.stringify(message, BufferJSON.replacer)
}

function deserializeMessageJson(raw) {
  if (!raw) return undefined
  const parsed = JSON.parse(raw, BufferJSON.reviver)
  return reviveLegacyBuffers(parsed)
}

function setBoundedEntry(map, key, value, maxSize) {
  if (map.has(key)) map.delete(key)
  else if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value
    map.delete(oldestKey)
  }
  map.set(key, value)
}

function parseLegacySignalFileName(fileName) {
  if (!fileName.endsWith('.json')) return null
  if (fileName === 'creds.json' || fileName === 'lid-mappings.json') return null
  if (fileName.includes('.tmp') || fileName.endsWith('.bak')) return null
  const stem = fileName.slice(0, -5)
  for (const prefix of SIGNAL_KEY_PREFIXES) {
    const marker = `${prefix}-`
    if (!stem.startsWith(marker)) continue
    let rawId = stem.slice(marker.length)
    if (!rawId) return null
    rawId = rawId.replace(/__/g, '/')
    if (prefix === 'sender-key') {
      rawId = rawId.replace(/--/g, '::').replace(/-/g, ':')
    } else if (prefix !== 'app-state-sync-key' && prefix !== 'app-state-sync-version') {
      rawId = rawId.replace(/-/g, ':')
    }
    return { type: prefix, id: rawId }
  }
  return null
}

function writeFileAtomicSync(filePath, data) {
  const tempPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  try {
    fs.writeFileSync(tempPath, data, { mode: 0o600 })
    fs.renameSync(tempPath, filePath)
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath)
    } catch {}
    throw err
  }
}

async function writeFileAtomicAsync(filePath, data) {
  const tempPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  try {
    await fsp.writeFile(tempPath, data, { mode: 0o600 })
    await fsp.rename(tempPath, filePath)
  } catch (err) {
    await fsp.unlink(tempPath).catch(() => {})
    throw err
  }
}

/**
 * Creates a self-contained store bound to a session directory (useful both as default singleton and in tests).
 */
export function createStore(options = {}) {
  const sessionDir = options.sessionDir
    ? path.resolve(options.sessionDir)
    : (process.env.PATRICK_SESSION_DIR
        ? path.resolve(process.env.PATRICK_SESSION_DIR)
        : path.join(ROOT_DIR, 'session'))

  const preferFile = (options.driver || process.env.SESSION_DRIVER || '').toLowerCase() === 'file'

  let driver = 'file'
  let db = null
  let stmts = null
  let initialized = false

  // Shared bounded RAM caches across both drivers
  const groupMetaRamCache = new Map()
  const messageRamCache = new Map()
  const messageByIdRamCache = new Map()
  const lidToPnCache = new Map()
  const pnToLidCache = new Map()
  const msgRetryMap = new Map()
  const processedMsgSet = new Set()

  const pendingMessageWrites = new Map()
  let msgFlushTimer = null
  let fileLidFlushTimer = null
  let fileCredsWriteQueue = Promise.resolve()
  let fileKeysWriteQueue = Promise.resolve()
  let txDepth = 0

  const msgRetryCounterCache = {
    get: (key) => msgRetryMap.get(key),
    set: (key, value) => {
      setBoundedEntry(msgRetryMap, key, value, RETRY_CACHE_MAX)
    },
    del: (key) => msgRetryMap.delete(key),
    flushAll: () => msgRetryMap.clear()
  }

  function setGroupMetaRam(groupId, data) {
    const normId = normalizeJidSafe(groupId)
    if (!normId || !data) return
    setBoundedEntry(groupMetaRamCache, normId, { data, ts: Date.now() }, GROUP_META_RAM_MAX)
  }

  function getGroupMetaRam(groupId, maxAgeMs = GROUP_META_RAM_TTL_MS) {
    const normId = normalizeJidSafe(groupId)
    if (!normId) return null
    const entry = groupMetaRamCache.get(normId)
    if (!entry) return null
    const effectiveTtl = maxAgeMs > 0 ? Math.min(GROUP_META_RAM_TTL_MS, maxAgeMs) : GROUP_META_RAM_TTL_MS
    if (Date.now() - entry.ts > effectiveTtl) {
      groupMetaRamCache.delete(normId)
      return null
    }
    return entry.data
  }

  function deleteGroupMetaRam(groupId) {
    const normId = normalizeJidSafe(groupId)
    if (!normId) return
    groupMetaRamCache.delete(normId)
  }

  function setMessageRam(remoteJid, id, message) {
    if (!id || !message) return
    const normJid = normalizeJidSafe(remoteJid) || remoteJid || ''
    const now = Date.now()
    if (normJid) {
      setBoundedEntry(messageRamCache, `${normJid}:${id}`, { message, ts: now }, MSG_RAM_MAX)
    }
    if (remoteJid && remoteJid !== normJid) {
      setBoundedEntry(messageRamCache, `${remoteJid}:${id}`, { message, ts: now }, MSG_RAM_MAX)
    }
    setBoundedEntry(messageByIdRamCache, id, { message, ts: now }, MSG_RAM_MAX)
  }

  function getMessageRam(remoteJid, id) {
    if (!id) return undefined
    const normJid = normalizeJidSafe(remoteJid) || remoteJid || ''
    const keysToTry = normJid && normJid !== remoteJid ? [`${remoteJid}:${id}`, `${normJid}:${id}`] : [`${normJid}:${id}`]
    for (const key of keysToTry) {
      const entry = messageRamCache.get(key)
      if (!entry) continue
      if (Date.now() - entry.ts > MSG_RAM_TTL_MS) {
        messageRamCache.delete(key)
        continue
      }
      return entry.message
    }
    return undefined
  }

  function getMessageByIdRam(id) {
    if (!id) return undefined
    const entry = messageByIdRamCache.get(id)
    if (!entry) return undefined
    if (Date.now() - entry.ts > MSG_RAM_TTL_MS) {
      messageByIdRamCache.delete(id)
      return undefined
    }
    return entry.message
  }

  function runTx(fn) {
    if (!db) return fn()
    const depth = txDepth
    const spName = `sp_${depth}`
    txDepth += 1
    if (depth === 0) {
      db.exec('BEGIN IMMEDIATE')
    } else {
      db.exec(`SAVEPOINT ${spName}`)
    }
    try {
      const result = fn()
      if (depth === 0) {
        db.exec('COMMIT')
      } else {
        db.exec(`RELEASE SAVEPOINT ${spName}`)
      }
      return result
    } catch (err) {
      try {
        if (depth === 0) {
          db.exec('ROLLBACK')
        } else {
          db.exec(`ROLLBACK TO SAVEPOINT ${spName}; RELEASE SAVEPOINT ${spName}`)
        }
      } catch {}
      throw err
    } finally {
      txDepth -= 1
    }
  }

  function flushPendingMessages() {
    if (msgFlushTimer) {
      clearTimeout(msgFlushTimer)
      msgFlushTimer = null
    }
    if (pendingMessageWrites.size === 0) return 0
    if (driver !== 'node:sqlite' || !db || !stmts) {
      pendingMessageWrites.clear()
      return 0
    }
    const batch = [...pendingMessageWrites.values()]
    pendingMessageWrites.clear()
    try {
      runTx(() => {
        for (const row of batch) {
          stmts.insertMessage.run(row.id, row.remoteJid, row.participant, row.fromMe, row.message, row.timestamp)
        }
      })
      return batch.length
    } catch {
      return 0
    }
  }

  function queueMessagePersist(remoteJid, id, message, { participant = null, fromMe = false, timestamp = Math.floor(Date.now() / 1000) } = {}) {
    if (!id || !message) return
    const normJid = normalizeJidSafe(remoteJid) || remoteJid || ''
    if (!normJid) return
    setMessageRam(normJid, id, message)
    if (driver !== 'node:sqlite' || !db || !stmts) return

    pendingMessageWrites.set(`${normJid}:${id}`, {
      id,
      remoteJid: normJid,
      participant: participant || null,
      fromMe: fromMe ? 1 : 0,
      message: serializeMessageJson(message),
      timestamp: Number(timestamp || Math.floor(Date.now() / 1000))
    })

    if (pendingMessageWrites.size >= MSG_FLUSH_BATCH_SIZE) {
      flushPendingMessages()
      return
    }
    if (!msgFlushTimer) {
      msgFlushTimer = setTimeout(() => {
        flushPendingMessages()
      }, MSG_FLUSH_INTERVAL_MS)
      msgFlushTimer.unref?.()
    }
  }

  function scheduleFileLidFlush() {
    if (driver !== 'file') return
    if (fileLidFlushTimer) return
    fileLidFlushTimer = setTimeout(() => {
      fileLidFlushTimer = null
      flushFileLidMappingsSync()
    }, FILE_LID_FLUSH_DELAY_MS)
    fileLidFlushTimer.unref?.()
  }

  function flushFileLidMappingsSync() {
    if (fileLidFlushTimer) {
      clearTimeout(fileLidFlushTimer)
      fileLidFlushTimer = null
    }
    if (driver !== 'file') return
    try {
      if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true })
      const entries = []
      for (const [lid, pn] of lidToPnCache.entries()) {
        entries.push([lid, pn])
      }
      const lidPath = path.join(sessionDir, 'lid-mappings.json')
      writeFileAtomicSync(lidPath, JSON.stringify({ mappings: entries }))
    } catch {}
  }

  function loadFileLidMappingsSync() {
    const lidPath = path.join(sessionDir, 'lid-mappings.json')
    try {
      if (!fs.existsSync(lidPath)) return
      const raw = JSON.parse(fs.readFileSync(lidPath, 'utf8'))
      const rows = Array.isArray(raw?.mappings) ? raw.mappings : []
      for (const pair of rows) {
        if (Array.isArray(pair) && pair.length === 2) {
          const [lid, pn] = pair
          if (typeof lid === 'string' && typeof pn === 'string') {
            setBoundedEntry(lidToPnCache, lid, pn, LID_RAM_MAX)
            setBoundedEntry(pnToLidCache, pn, lid, LID_RAM_MAX)
          }
        }
      }
    } catch {}
  }

  function migrateLegacyFilesToSqlite() {
    if (driver !== 'node:sqlite' || !db || !stmts) return false
    const existingCreds = stmts.credsSelect.get('__creds__')
    if (existingCreds) return false

    const credsFile = path.join(sessionDir, 'creds.json')
    const credsBak = path.join(sessionDir, 'creds.json.bak')
    let sourceCredsPath = null
    if (fs.existsSync(credsFile)) sourceCredsPath = credsFile
    else if (fs.existsSync(credsBak)) sourceCredsPath = credsBak
    if (!sourceCredsPath) return false

    let parsedCreds = null
    try {
      parsedCreds = JSON.parse(fs.readFileSync(sourceCredsPath, 'utf8'), BufferJSON.reviver)
    } catch {
      if (sourceCredsPath !== credsBak && fs.existsSync(credsBak)) {
        try {
          parsedCreds = JSON.parse(fs.readFileSync(credsBak, 'utf8'), BufferJSON.reviver)
        } catch {
          parsedCreds = null
        }
      }
    }
    if (!parsedCreds || typeof parsedCreds !== 'object') return false

    let migratedKeys = 0
    const entries = fs.readdirSync(sessionDir, { withFileTypes: true })
    runTx(() => {
      stmts.credsUpsert.run('__creds__', JSON.stringify(parsedCreds, BufferJSON.replacer))
      for (const entry of entries) {
        if (!entry.isFile()) continue
        const parsedName = parseLegacySignalFileName(entry.name)
        if (!parsedName) continue
        try {
          const raw = fs.readFileSync(path.join(sessionDir, entry.name), 'utf8')
          const val = JSON.parse(raw, BufferJSON.reviver)
          if (val !== null && val !== undefined) {
            stmts.keyUpsert.run(parsedName.type, parsedName.id, JSON.stringify(val, BufferJSON.replacer))
            migratedKeys++
          }
        } catch {
          // Skip corrupt individual key files so valid creds & keys migrate cleanly.
        }
      }
    })
    return migratedKeys >= 0
  }

  async function init() {
    if (initialized) return driver
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true })
    }

    if (!preferFile) {
      try {
        const sqliteMod = await import('node:sqlite')
        const DatabaseSync = sqliteMod.DatabaseSync
        if (typeof DatabaseSync === 'function') {
          const dbPath = path.join(sessionDir, 'session.db')
          const bakPath = `${dbPath}.bak`
          const configureDb = (instance) => {
            instance.exec(`
              PRAGMA journal_mode = WAL;
              PRAGMA synchronous = NORMAL;
              PRAGMA busy_timeout = 5000;
              PRAGMA temp_store = MEMORY;
              PRAGMA cache_size = -32000;
              PRAGMA mmap_size = 134217728;
            `)
          }

          let isQuickOk = false
          try {
            db = new DatabaseSync(dbPath)
            configureDb(db)
            const checkRow = db.prepare('PRAGMA quick_check').get()
            const checkVal = checkRow ? Object.values(checkRow)[0] : null
            isQuickOk = String(checkVal || '').toLowerCase() === 'ok'
          } catch {
            isQuickOk = false
          }

          if (!isQuickOk && fs.existsSync(bakPath)) {
            try { db?.close() } catch {}
            db = null
            const corruptPath = `${dbPath}.corrupt.${Date.now()}`
            try {
              if (fs.existsSync(dbPath)) fs.renameSync(dbPath, corruptPath)
            } catch {}
            for (const suffix of ['-wal', '-shm']) {
              try {
                if (fs.existsSync(`${dbPath}${suffix}`)) fs.unlinkSync(`${dbPath}${suffix}`)
              } catch {}
            }
            fs.copyFileSync(bakPath, dbPath)
            db = new DatabaseSync(dbPath)
            configureDb(db)
          } else if (!db) {
            db = new DatabaseSync(dbPath)
            configureDb(db)
          }

          db.exec(`
            CREATE TABLE IF NOT EXISTS creds (
              key TEXT PRIMARY KEY,
              value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS signal_keys (
              type TEXT NOT NULL,
              id TEXT NOT NULL,
              value TEXT NOT NULL,
              PRIMARY KEY (type, id)
            );
            CREATE INDEX IF NOT EXISTS idx_signal_keys_type ON signal_keys(type);
            CREATE TABLE IF NOT EXISTS messages (
              id TEXT NOT NULL,
              remoteJid TEXT NOT NULL,
              participant TEXT,
              fromMe INTEGER,
              message TEXT NOT NULL,
              timestamp INTEGER NOT NULL,
              PRIMARY KEY (remoteJid, id)
            );
            CREATE INDEX IF NOT EXISTS idx_messages_id ON messages(id);
            CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);
            CREATE TABLE IF NOT EXISTS groups (
              id TEXT PRIMARY KEY,
              subject TEXT,
              metadata TEXT NOT NULL,
              updatedAt INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS lid_mappings (
              lid TEXT PRIMARY KEY,
              pn TEXT NOT NULL,
              updatedAt INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_lid_mappings_pn ON lid_mappings(pn);
            CREATE TABLE IF NOT EXISTS processed_messages (
              remoteJid TEXT NOT NULL,
              id TEXT NOT NULL,
              processedAt INTEGER NOT NULL,
              PRIMARY KEY (remoteJid, id)
            );
            CREATE INDEX IF NOT EXISTS idx_processed_at ON processed_messages(processedAt);
          `)

          stmts = {
            credsSelect: db.prepare('SELECT value FROM creds WHERE key = ?'),
            credsUpsert: db.prepare('INSERT INTO creds (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
            clearCreds: db.prepare('DELETE FROM creds'),
            keySelect: db.prepare('SELECT value FROM signal_keys WHERE type = ? AND id = ?'),
            keyUpsert: db.prepare('INSERT INTO signal_keys (type, id, value) VALUES (?, ?, ?) ON CONFLICT(type, id) DO UPDATE SET value = excluded.value'),
            keyDelete: db.prepare('DELETE FROM signal_keys WHERE type = ? AND id = ?'),
            deleteSessionExact: db.prepare("DELETE FROM signal_keys WHERE type = 'session' AND id = ?"),
            deleteSessionPrefix: db.prepare("DELETE FROM signal_keys WHERE type = 'session' AND (id LIKE ? ESCAPE '\\' OR id LIKE ? ESCAPE '\\')"),
            clearKeys: db.prepare('DELETE FROM signal_keys'),
            insertMessage: db.prepare('INSERT OR REPLACE INTO messages (id, remoteJid, participant, fromMe, message, timestamp) VALUES (?, ?, ?, ?, ?, ?)'),
            getMessage: db.prepare('SELECT message FROM messages WHERE remoteJid = ? AND id = ? LIMIT 1'),
            getMessageById: db.prepare('SELECT message FROM messages WHERE id = ? LIMIT 1'),
            deleteOldMessages: db.prepare('DELETE FROM messages WHERE timestamp < ?'),
            upsertGroup: db.prepare('INSERT INTO groups (id, subject, metadata, updatedAt) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET subject = excluded.subject, metadata = excluded.metadata, updatedAt = excluded.updatedAt'),
            getGroup: db.prepare('SELECT subject, metadata, updatedAt FROM groups WHERE id = ? LIMIT 1'),
            markGroupStale: db.prepare('UPDATE groups SET updatedAt = 0 WHERE id = ?'),
            markAllGroupsStale: db.prepare('UPDATE groups SET updatedAt = 0'),
            upsertLid: db.prepare('INSERT INTO lid_mappings (lid, pn, updatedAt) VALUES (?, ?, ?) ON CONFLICT(lid) DO UPDATE SET pn = excluded.pn, updatedAt = excluded.updatedAt'),
            getPnFromLid: db.prepare('SELECT pn FROM lid_mappings WHERE lid = ? LIMIT 1'),
            getLidFromPn: db.prepare('SELECT lid FROM lid_mappings WHERE pn = ? LIMIT 1'),
            hasProcessedMsg: db.prepare('SELECT 1 FROM processed_messages WHERE remoteJid = ? AND id = ? LIMIT 1'),
            insertProcessedMsg: db.prepare('INSERT OR IGNORE INTO processed_messages (remoteJid, id, processedAt) VALUES (?, ?, ?)'),
            deleteOldProcessedMsgs: db.prepare('DELETE FROM processed_messages WHERE processedAt < ?')
          }

          driver = 'node:sqlite'
          try {
            migrateLegacyFilesToSqlite()
          } catch {}
          initialized = true
          return driver
        }
      } catch {
        // Fallback silently to hardened file driver on Node < 22.5 or unavailable node:sqlite.
        if (db) {
          try { db.close() } catch {}
          db = null
          stmts = null
        }
      }
    }

    driver = 'file'
    loadFileLidMappingsSync()
    initialized = true
    return driver
  }

  function saveLidMapping(jidA, jidB) {
    const a = normalizeJidSafe(jidA)
    const b = normalizeJidSafe(jidB)
    if (!a || !b || a === b) return false
    let lid = null
    let pn = null
    if (a.endsWith('@lid') && b.endsWith('@s.whatsapp.net')) {
      lid = a
      pn = b
    } else if (b.endsWith('@lid') && a.endsWith('@s.whatsapp.net')) {
      lid = b
      pn = a
    }
    if (!lid || !pn) return false

    setBoundedEntry(lidToPnCache, lid, pn, LID_RAM_MAX)
    setBoundedEntry(pnToLidCache, pn, lid, LID_RAM_MAX)

    if (driver === 'node:sqlite' && stmts) {
      try {
        stmts.upsertLid.run(lid, pn, Date.now())
      } catch {}
    } else {
      scheduleFileLidFlush()
    }
    return true
  }

  function getPn(lid) {
    const norm = normalizeJidSafe(lid)
    if (!norm) return null
    if (norm.endsWith('@s.whatsapp.net')) return norm
    const cached = lidToPnCache.get(norm)
    if (cached) return cached
    if (driver === 'node:sqlite' && stmts) {
      try {
        const row = stmts.getPnFromLid.get(norm)
        if (row?.pn) {
          setBoundedEntry(lidToPnCache, norm, row.pn, LID_RAM_MAX)
          setBoundedEntry(pnToLidCache, row.pn, norm, LID_RAM_MAX)
          return row.pn
        }
      } catch {}
    }
    return null
  }

  function getLid(pn) {
    const norm = normalizeJidSafe(pn)
    if (!norm) return null
    if (norm.endsWith('@lid')) return norm
    const cached = pnToLidCache.get(norm)
    if (cached) return cached
    if (driver === 'node:sqlite' && stmts) {
      try {
        const row = stmts.getLidFromPn.get(norm)
        if (row?.lid) {
          setBoundedEntry(pnToLidCache, norm, row.lid, LID_RAM_MAX)
          setBoundedEntry(lidToPnCache, row.lid, norm, LID_RAM_MAX)
          return row.lid
        }
      } catch {}
    }
    return null
  }

  function getAllAliases(jid, extraAlt = null) {
    const set = new Set()
    const queue = [normalizeJidSafe(jid), normalizeJidSafe(extraAlt)].filter(Boolean)
    for (const item of queue) {
      if (set.has(item)) continue
      set.add(item)
      if (item.endsWith('@lid')) {
        const pn = getPn(item)
        if (pn) set.add(pn)
      } else if (item.endsWith('@s.whatsapp.net')) {
        const lid = getLid(item)
        if (lid) set.add(lid)
      }
    }
    return [...set]
  }

  async function getAuthState() {
    await init()

    if (driver === 'node:sqlite' && stmts) {
      const row = stmts.credsSelect.get('__creds__')
      const creds = row ? JSON.parse(row.value, BufferJSON.reviver) : initAuthCreds()
      if (migrateLegacyAuthCreds(creds)) {
        try {
          if (canPersistAuthCreds(creds)) {
            stmts.credsUpsert.run('__creds__', JSON.stringify(creds, BufferJSON.replacer))
          }
        } catch {}
      }

      const saveCreds = async () => {
        if (!canPersistAuthCreds(creds)) return
        stmts.credsUpsert.run('__creds__', JSON.stringify(creds, BufferJSON.replacer))
      }

      const clearAuth = async () => {
        runTx(() => {
          stmts.clearKeys.run()
          stmts.clearCreds.run()
        })
      }

      return {
        state: {
          creds,
          keys: {
            get: async (type, ids) => {
              const data = {}
              for (const id of ids) {
                const keyRow = stmts.keySelect.get(type, id)
                if (keyRow) {
                  try {
                    let val = JSON.parse(keyRow.value, BufferJSON.reviver)
                    if (type === 'app-state-sync-key' && val) {
                      val = proto.Message.AppStateSyncKeyData.fromObject(val)
                    }
                    data[id] = val
                  } catch {
                    try {
                      stmts.keyDelete.run(type, id)
                    } catch {}
                  }
                }
              }
              return data
            },
            set: async (data) => {
              runTx(() => {
                for (const category in data) {
                  for (const id in data[category]) {
                    const value = data[category][id]
                    if (value !== null && value !== undefined) {
                      stmts.keyUpsert.run(category, id, JSON.stringify(value, BufferJSON.replacer))
                    } else {
                      stmts.keyDelete.run(category, id)
                    }
                  }
                }
              })
            }
          }
        },
        saveCreds,
        clearAuth
      }
    }

    // Hardened file driver fallback
    const credsFile = path.join(sessionDir, 'creds.json')
    const credsBak = path.join(sessionDir, 'creds.json.bak')

    if (!fs.existsSync(credsFile) && fs.existsSync(credsBak)) {
      try {
        JSON.parse(fs.readFileSync(credsBak, 'utf8'))
        fs.copyFileSync(credsBak, credsFile)
      } catch {}
    } else if (fs.existsSync(credsFile)) {
      try {
        JSON.parse(fs.readFileSync(credsFile, 'utf8'))
        writeFileAtomicSync(credsBak, fs.readFileSync(credsFile))
      } catch {
        if (fs.existsSync(credsBak)) {
          try {
            JSON.parse(fs.readFileSync(credsBak, 'utf8'))
            fs.copyFileSync(credsBak, credsFile)
          } catch {}
        }
      }
    }

    const auth = await useMultiFileAuthState(sessionDir)
    if (migrateLegacyAuthCreds(auth.state.creds)) {
      try {
        if (canPersistAuthCreds(auth.state.creds)) {
          await auth.saveCreds()
        }
      } catch {}
    }

    const rawKeys = auth.state.keys
    const safeKeys = {
      get: async (type, ids) => {
        try {
          return await rawKeys.get(type, ids)
        } catch {
          const data = {}
          for (const id of ids) {
            try {
              const partial = await rawKeys.get(type, [id])
              if (partial && partial[id] !== undefined) {
                data[id] = partial[id]
              }
            } catch {}
          }
          return data
        }
      },
      set: async (data) => {
        fileKeysWriteQueue = fileKeysWriteQueue
          .catch(() => {})
          .then(() => rawKeys.set(data))
        return fileKeysWriteQueue
      }
    }

    const rawSaveCreds = auth.saveCreds
    const saveCreds = async () => {
      if (!canPersistAuthCreds(auth.state.creds)) return
      fileCredsWriteQueue = fileCredsWriteQueue.then(async () => {
        await rawSaveCreds()
        if (fs.existsSync(credsFile)) {
          const raw = await fsp.readFile(credsFile, 'utf8')
          JSON.parse(raw)
          await writeFileAtomicAsync(credsBak, raw)
        }
      })
      return fileCredsWriteQueue
    }

    const clearAuth = async () => {
      try {
        await fileCredsWriteQueue.catch(() => {})
        await fileKeysWriteQueue.catch(() => {})
        if (!fs.existsSync(sessionDir)) return
        const files = await fsp.readdir(sessionDir)
        await Promise.all(
          files.map(async (file) => {
            if (file === 'lid-mappings.json') return
            if (file.endsWith('.json') || file.endsWith('.bak') || file.endsWith('.tmp')) {
              await fsp.unlink(path.join(sessionDir, file)).catch(() => {})
            }
          })
        )
      } catch {}
    }

    return {
      state: {
        creds: auth.state.creds,
        keys: safeKeys
      },
      saveCreds,
      clearAuth
    }
  }

  function rememberMessage(remoteJid, id, message, opts = {}) {
    queueMessagePersist(remoteJid, id, message, opts)
  }

  async function loadMessage(remoteJid, id) {
    if (!id) return undefined
    const ramHit = getMessageRam(remoteJid, id)
    if (ramHit) return ramHit

    if (driver === 'node:sqlite' && stmts) {
      try {
        const normJid = normalizeJidSafe(remoteJid) || remoteJid || ''
        if (normJid) {
          const row = stmts.getMessage.get(normJid, id)
          if (row) {
            const msg = deserializeMessageJson(row.message)
            if (msg) setMessageRam(normJid, id, msg)
            return msg
          }
        }
        const ramById = getMessageByIdRam(id)
        if (ramById) return ramById
        const rowById = stmts.getMessageById.get(id)
        if (rowById) {
          const msgById = deserializeMessageJson(rowById.message)
          if (msgById) setMessageRam(normJid, id, msgById)
          return msgById
        }
      } catch {
        return undefined
      }
    }

    const ramById = getMessageByIdRam(id)
    if (ramById) return ramById

    return undefined
  }

  function getGroupMetadata(groupId, opts = {}) {
    if (!groupId) return undefined
    const normId = normalizeJidSafe(groupId)
    if (!normId) return undefined
    const maxAgeMs = Number(opts?.maxAgeMs || 0)
    const ramHit = getGroupMetaRam(normId, maxAgeMs > 0 ? maxAgeMs : GROUP_META_RAM_TTL_MS)
    if (ramHit) return ramHit

    if (driver === 'node:sqlite' && stmts) {
      try {
        const row = stmts.getGroup.get(normId)
        if (!row?.metadata) return undefined
        if (maxAgeMs > 0 && (!row.updatedAt || Date.now() - Number(row.updatedAt) > maxAgeMs)) {
          return undefined
        }
        const parsed = JSON.parse(row.metadata)
        if (parsed) setGroupMetaRam(normId, parsed)
        return parsed
      } catch {
        return undefined
      }
    }
    return undefined
  }

  function saveGroupMetadata(groupId, metadata) {
    if (!groupId || !metadata) return
    const normId = normalizeJidSafe(groupId)
    if (!normId) return
    setGroupMetaRam(normId, metadata)
    if (driver === 'node:sqlite' && stmts) {
      try {
        stmts.upsertGroup.run(normId, metadata.subject || 'Unknown Group', JSON.stringify(metadata), Date.now())
      } catch {}
    }
  }

  function invalidateGroupMetadata(groupId) {
    if (!groupId) {
      groupMetaRamCache.clear()
      if (driver === 'node:sqlite' && stmts) {
        try { stmts.markAllGroupsStale.run() } catch {}
      }
      return
    }
    deleteGroupMetaRam(groupId)
    if (driver === 'node:sqlite' && stmts) {
      try {
        const normId = normalizeJidSafe(groupId)
        if (normId) stmts.markGroupStale.run(normId)
      } catch {}
    }
  }

  function isMessageProcessed(remoteJid, id, checkDisk = true) {
    if (!id) return false
    const jid = normalizeJidSafe(remoteJid) || remoteJid || ''
    const key = `${jid}:${id}`
    if (processedMsgSet.has(key)) return true
    if (!checkDisk || driver !== 'node:sqlite' || !stmts) return false
    try {
      const row = stmts.hasProcessedMsg.get(jid, id)
      if (row) {
        processedMsgSet.add(key)
        if (processedMsgSet.size > PROCESSED_RAM_MAX) {
          const oldest = processedMsgSet.values().next().value
          processedMsgSet.delete(oldest)
        }
        return true
      }
    } catch {}
    return false
  }

  function markMessageProcessed(remoteJid, id, persist = true) {
    if (!id) return
    const jid = normalizeJidSafe(remoteJid) || remoteJid || ''
    const key = `${jid}:${id}`
    processedMsgSet.add(key)
    if (processedMsgSet.size > PROCESSED_RAM_MAX) {
      const oldest = processedMsgSet.values().next().value
      processedMsgSet.delete(oldest)
    }
    if (!persist || driver !== 'node:sqlite' || !stmts) return
    try {
      stmts.insertProcessedMsg.run(jid, id, Date.now())
    } catch {}
  }

  function bind(ev) {
    if (!ev || typeof ev.on !== 'function') return

    ev.on('lid-mapping.update', ({ lid, pn }) => {
      if (lid && pn) saveLidMapping(lid, pn)
    })

    ev.on('messages.upsert', ({ messages }) => {
      if (!Array.isArray(messages) || messages.length === 0) return
      const nowSec = Math.floor(Date.now() / 1000)
      for (const m of messages) {
        if (m?.key) {
          if (m.key.participant && m.key.participantAlt) {
            saveLidMapping(m.key.participant, m.key.participantAlt)
          }
          if (m.key.remoteJid && m.key.remoteJidAlt) {
            saveLidMapping(m.key.remoteJid, m.key.remoteJidAlt)
          }
        }
        if (m?.key?.remoteJid === 'status@broadcast') continue
        if (!m?.message || !m?.key?.id) continue

        const keys = Object.keys(m.message)
        if (
          keys.length > 0 &&
          keys.every((k) => k === 'protocolMessage' || k === 'reactionMessage' || k === 'messageContextInfo')
        ) {
          continue
        }

        queueMessagePersist(m.key.remoteJid, m.key.id, m.message, {
          participant: m.key.participant || null,
          fromMe: Boolean(m.key.fromMe),
          timestamp: Number(m.messageTimestamp || nowSec)
        })
      }
    })

    ev.on('groups.upsert', (groups) => {
      if (!Array.isArray(groups)) return
      for (const g of groups) {
        if (g?.id) saveGroupMetadata(g.id, g)
      }
    })

    ev.on('groups.update', (updates) => {
      if (!Array.isArray(updates)) return
      for (const g of updates) {
        if (!g?.id) continue
        const existing = getGroupMetadata(g.id) || {}
        const merged = { ...existing, ...g }
        saveGroupMetadata(g.id, merged)
      }
    })

    ev.on('group-participants.update', ({ id }) => {
      if (id) invalidateGroupMetadata(id)
    })
  }

  function pruneRamCaches() {
    const now = Date.now()
    for (const [k, v] of groupMetaRamCache.entries()) {
      if (now - v.ts > GROUP_META_RAM_TTL_MS) groupMetaRamCache.delete(k)
    }
    for (const [k, v] of messageRamCache.entries()) {
      if (now - v.ts > MSG_RAM_TTL_MS) messageRamCache.delete(k)
    }
    for (const [k, v] of messageByIdRamCache.entries()) {
      if (now - v.ts > MSG_RAM_TTL_MS) messageByIdRamCache.delete(k)
    }
  }

  // Never prune live signal_keys mid-session or E2EE decryption fails with 500 badSession disconnects.
  function pruneOldData() {
    if (driver !== 'node:sqlite' || !stmts) return { deletedMessages: 0, deletedProcessed: 0 }
    let deletedMessages = 0
    let deletedProcessed = 0
    try {
      const threeDaysAgoSec = Math.floor(Date.now() / 1000) - (3 * 24 * 60 * 60)
      deletedMessages = Number(stmts.deleteOldMessages.run(threeDaysAgoSec)?.changes || 0)
    } catch {}
    try {
      const sevenDaysAgoMs = Date.now() - (7 * 24 * 60 * 60 * 1000)
      deletedProcessed = Number(stmts.deleteOldProcessedMsgs.run(sevenDaysAgoMs)?.changes || 0)
    } catch {}
    return { deletedMessages, deletedProcessed }
  }

  function escapeLike(str) {
    return String(str).replace(/[\\%_]/g, (ch) => `\\${ch}`)
  }

  function deleteSignalSession(addressOrJid) {
    if (!addressOrJid || typeof addressOrJid !== 'string') return 0
    const raw = addressOrJid.trim()
    if (!raw) return 0

    const exactIds = new Set()
    const baseIds = new Set()

    if (raw.includes('@')) {
      const aliases = getAllAliases(raw)
      if (aliases.length === 0) aliases.push(raw)
      for (const alias of aliases) {
        const userPart = alias.split('@')[0].split(':')[0]
        if (userPart) baseIds.add(userPart)
        if (alias.endsWith('@lid')) {
          const lidUser = alias.split('@')[0].split(':')[0]
          if (lidUser) {
            baseIds.add(lidUser)
            baseIds.add(`${lidUser}_1`)
          }
        }
      }
    } else {
      exactIds.add(raw)
      if (!raw.includes('.')) {
        baseIds.add(raw)
      }
    }

    let deleted = 0
    if (driver === 'node:sqlite' && stmts) {
      try {
        runTx(() => {
          for (const id of exactIds) {
            deleted += Number(stmts.deleteSessionExact.run(id)?.changes || 0)
          }
          for (const base of baseIds) {
            const esc = escapeLike(base)
            deleted += Number(stmts.deleteSessionExact.run(base)?.changes || 0)
            deleted += Number(stmts.deleteSessionPrefix.run(`${esc}.%`, `${esc}\\_%`)?.changes || 0)
          }
        })
      } catch {}
      return deleted
    }

    if (driver === 'file') {
      try {
        if (!fs.existsSync(sessionDir)) return 0
        const files = fs.readdirSync(sessionDir)
        for (const file of files) {
          if (!file.startsWith('session-') || !file.endsWith('.json')) continue
          const stem = file.slice('session-'.length, -'.json'.length)
          const matchesExact = [...exactIds].some((id) => stem === id || stem === id.replace(/\//g, '__').replace(/:/g, '-'))
          const matchesBase = [...baseIds].some((b) => stem === b || stem.startsWith(`${b}.`) || stem.startsWith(`${b}_`) || stem.startsWith(`${b}-`))
          if (matchesExact || matchesBase) {
            try {
              fs.unlinkSync(path.join(sessionDir, file))
              deleted++
            } catch {}
          }
        }
      } catch {}
    }
    return deleted
  }

  function backupSessionSnapshot() {
    if (driver === 'node:sqlite' && db && stmts) {
      try {
        const row = stmts.credsSelect.get('__creds__')
        if (!row?.value) return false
        const creds = JSON.parse(row.value, BufferJSON.reviver)
        if (!isAuthCredsComplete(creds)) return false

        db.exec('PRAGMA wal_checkpoint(PASSIVE)')
        const dbPath = path.join(sessionDir, 'session.db')
        const bakPath = `${dbPath}.bak`
        const tmpBakPath = `${dbPath}.bak.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`
        try {
          if (fs.existsSync(tmpBakPath)) fs.unlinkSync(tmpBakPath)
        } catch {}
        const escapedPath = tmpBakPath.replace(/'/g, "''")
        db.exec(`VACUUM INTO '${escapedPath}'`)
        fs.renameSync(tmpBakPath, bakPath)
        return true
      } catch {
        return false
      }
    }

    if (driver === 'file') {
      try {
        const credsFile = path.join(sessionDir, 'creds.json')
        const credsBak = path.join(sessionDir, 'creds.json.bak')
        if (!fs.existsSync(credsFile)) return false
        const raw = fs.readFileSync(credsFile, 'utf8')
        const creds = JSON.parse(raw, BufferJSON.reviver)
        if (!isAuthCredsComplete(creds)) return false
        writeFileAtomicSync(credsBak, raw)
        return true
      } catch {
        return false
      }
    }
    return false
  }

  function checkpoint() {
    flushPendingMessages()
    if (driver === 'node:sqlite' && db) {
      try {
        db.exec('PRAGMA wal_checkpoint(PASSIVE)')
      } catch {}
    } else if (driver === 'file') {
      flushFileLidMappingsSync()
    }
  }

  function close() {
    flushPendingMessages()
    if (driver === 'node:sqlite' && db) {
      try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
      } catch {}
      try {
        db.close()
      } catch {}
      db = null
      stmts = null
    } else if (driver === 'file') {
      flushFileLidMappingsSync()
    }
    initialized = false
  }

  return {
    init,
    getDriver: () => driver,
    getSessionDir: () => sessionDir,
    msgRetryCounterCache,
    getAuthState,
    bind,
    rememberMessage,
    flushPendingMessages,
    loadMessage,
    getGroupMetadata,
    saveGroupMetadata,
    invalidateGroupMetadata,
    saveLidMapping,
    getPn,
    getLid,
    getAllAliases,
    isMessageProcessed,
    markMessageProcessed,
    deleteSignalSession,
    backupSessionSnapshot,
    pruneRamCaches,
    pruneOldData,
    checkpoint,
    close
  }
}

export const store = createStore()
export default store
