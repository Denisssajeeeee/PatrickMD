import * as config from '../settings.js'
Object.assign(global, config)

import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  Browsers,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore
} from '@rexxhayanasi/elaina-baileys'
import pino from 'pino'
import path from 'path'
import fs from 'fs'
import { jadibotHandler, jadibotPluginsReady } from './jadibot-handler.js'

const sessionId = process.argv[2]
const mode = process.argv[3] || 'qr'
const number = process.argv[4] || ''

if (!sessionId) {
  console.error('SESSION_ID kosong')
  process.exit(1)
}

const SESSIONS_DIR = path.join(process.cwd(), 'sessions', 'jadibot')
const sessionDir = path.join(SESSIONS_DIR, sessionId)
const pidFile = path.join(SESSIONS_DIR, `${sessionId}.pid`)

if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true })
fs.writeFileSync(pidFile, String(process.pid))

await jadibotPluginsReady

const sentIds = new Set()
let sock = null
let pairingRequested = false
let connectTimeout = null
let reconnectTimer = null
let isClosing = false

function startConnectTimeout() {
  if (connectTimeout) clearTimeout(connectTimeout)
  connectTimeout = setTimeout(() => {
    console.log('TIMEOUT_CONNECT')
    cleanupAndExit(2)
  }, 120000)
}

function cleanupAndExit(code = 0) {
  isClosing = true
  if (connectTimeout) clearTimeout(connectTimeout)
  if (reconnectTimer) clearTimeout(reconnectTimer)
  try {
    if (sock) {
      sock.ev.removeAllListeners()
      sock.end?.(undefined)
    }
  } catch (_) {}
  try {
    if (fs.existsSync(pidFile)) fs.unlinkSync(pidFile)
  } catch (_) {}
  process.exit(code)
}

function trackOutbound(res) {
  try {
    const id = res?.key?.id
    if (id) {
      sentIds.add(id)
      if (sentIds.size > 4000) {
        const first = sentIds.values().next().value
        sentIds.delete(first)
      }
    }
  } catch (_) {}
  return res
}

async function start() {
  if (isClosing) return

  if (sock) {
    try {
      sock.ev.removeAllListeners()
      sock.end?.(undefined)
    } catch (_) {}
    sock = null
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir)
  const { version } = await fetchLatestBaileysVersion()
  const pinoLogger = pino({ level: 'silent' })

  sock = makeWASocket({
    version,
    logger: pinoLogger,
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, pinoLogger)
    },
    syncFullHistory: false,
    markOnlineOnConnect: true,
    generateHighQualityLinkPreview: false,
    emitOwnEvents: true,
    connectTimeoutMs: 60000,
    keepAliveIntervalMs: 25000,
    defaultQueryTimeoutMs: 60000,
    getMessage: async () => undefined
  })

  const _send = sock.sendMessage.bind(sock)
  sock.sendMessage = async (...args) => trackOutbound(await _send(...args))

  sock.ev.on('creds.update', saveCreds)

  if (!state.creds.registered) {
    if (mode === 'pairing' && number && !pairingRequested) {
      pairingRequested = true
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(number)
          console.log(`PAIRING_CODE:${code}`)
        } catch (e) {
          console.log(`PAIRING_ERROR:${e.message}`)
        }
      }, 2500)
    } else if (mode === 'reconnect') {
      console.log('NOT_REGISTERED')
    }
  }

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update

    if (qr && (mode === 'qr' || mode === 'reconnect')) {
      console.log(`QR:${qr}`)
    }

    if (connection === 'open') {
      if (connectTimeout) clearTimeout(connectTimeout)
      const jid = sock.user?.id || ''
      const num = jid.split(':')[0].split('@')[0]
      console.log(`CONNECTED:${num}`)
    }

    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut || code === 401) {
        console.log('LOGGED_OUT')
        cleanupAndExit(1)
        return
      }
      console.log(`RECONNECT:${code}`)
      if (reconnectTimer) clearTimeout(reconnectTimer)
      reconnectTimer = setTimeout(() => {
        start().catch((e) => {
          console.log('RESTART_ERR:' + e.message)
          cleanupAndExit(1)
        })
      }, 3000)
    }
  })

  sock.ev.on('messages.upsert', async (chatUpdate) => {
    if (chatUpdate.type !== 'notify' || !Array.isArray(chatUpdate.messages)) return

    for (const m of chatUpdate.messages) {
      if (!m?.message) continue
      if (m.key?.id && sentIds.has(m.key.id)) continue
      if (m.key?.remoteJid === 'status@broadcast') continue
      if (m.key?.remoteJid?.endsWith?.('@newsletter')) continue

      Promise.resolve(jadibotHandler(sock, m)).catch((err) => {
        if (!err?.message?.includes('Bad MAC')) {
          console.error('HANDLER_ERR:', err?.message || err)
        }
      })
    }
  })

  return sock
}

startConnectTimeout()
start().catch((e) => {
  console.log('START_ERR:' + e.message)
  cleanupAndExit(1)
})

process.on('SIGTERM', () => cleanupAndExit(0))
process.on('SIGINT', () => cleanupAndExit(0))
