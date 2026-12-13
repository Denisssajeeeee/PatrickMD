/**
 * lib/function.js — util + Anti SW (group mention status)
 * Deteksi:
 *  - groupStatusMentionMessage
 *  - groupMentionedMessage
 *  - statusMentionMessage
 *  - contextInfo.groupMentions
 *  - status@broadcast + mentionedJid @g.us
 */

import { sendFakeQuoted } from './fakequoted.js'

function chatDb(gid) {
  if (!global.db) return null
  if (!global.db.chats) global.db.chats = {}
  return global.db.chats[gid] || null
}

function isAntiOn(db, key) {
  if (!db) return false
  const v = db[key]
  return v === true || v === 'on' || v === 1 || v === '1'
}

/** Semua tipe pesan SW mention yang masuk ke grup */
function isSwGroupMentionMessage(m) {
  const msg = m.message || {}
  if (msg.groupStatusMentionMessage) return true
  if (msg.statusMentionMessage) return true
  if (msg.groupMentionedMessage) return true
  // nested / ephemeral wrappers
  for (const k of Object.keys(msg)) {
    const inner = msg[k]?.message
    if (!inner) continue
    if (inner.groupStatusMentionMessage || inner.statusMentionMessage || inner.groupMentionedMessage) {
      return true
    }
  }
  // contextInfo.groupMentions di salah satu node
  for (const k of Object.keys(msg)) {
    const node = msg[k]
    if (!node || typeof node !== 'object') continue
    const gm = node.contextInfo?.groupMentions
    if (Array.isArray(gm) && gm.length > 0) return true
  }
  return false
}

function collectMentionedGroups(m) {
  const groups = new Set()
  const msg = m.message || {}
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    const ctx = node.contextInfo
    if (ctx) {
      for (const jid of ctx.mentionedJid || []) {
        if (String(jid).endsWith('@g.us')) groups.add(String(jid))
      }
      for (const g of ctx.groupMentions || []) {
        const jid = g?.groupJid || g?.jid || g
        if (String(jid).endsWith('@g.us')) groups.add(String(jid))
      }
    }
    if (node.message) walk(node.message)
  }
  for (const k of Object.keys(msg)) walk(msg[k])
  return [...groups]
}

async function safeDelete(denn, key) {
  try {
    await denn.sendMessage(key.remoteJid, { delete: key })
  } catch (_) {}
  try {
    if (key.remoteJid !== 'status@broadcast') {
      await denn.sendMessage('status@broadcast', { delete: key })
    }
  } catch (_) {}
}

async function safeKick(denn, gid, userJid) {
  if (!userJid || !gid) return false
  try {
    await denn.groupParticipantsUpdate(gid, [userJid], 'remove')
    return true
  } catch (_) {
    return false
  }
}

async function notifyGroup(denn, gid, senderJid, text, title) {
  const mentions = senderJid ? [senderJid] : []
  try {
    await sendFakeQuoted(
      denn,
      { chat: gid, sender: senderJid || gid, isGroup: true },
      text,
      { title, body: 'Anti SW', mentions }
    )
  } catch (_) {
    try {
      await denn.sendMessage(gid, { text, mentions })
    } catch (_) {}
  }
}

/**
 * @returns {Promise<boolean>} true = sudah ditangani
 */
export async function handleAntiSw(denn, m) {
  if (!m?.message || !m?.key) return false

  const remote = m.key.remoteJid || ''

  // ── A. SW mention yang masuk LANGSUNG ke grup ──
  if (remote.endsWith('@g.us') && isSwGroupMentionMessage(m)) {
    const gid = remote
    const db = chatDb(gid)
    if (!db) return false

    const onTag = isAntiOn(db, 'antitagsw')
    const onGc = isAntiOn(db, 'antiswgc')
    const onV2 = isAntiOn(db, 'antiswgc2')
    if (!onTag && !onGc && !onV2) return false

    const senderJid =
      m.key.participant ||
      m.participant ||
      m.key.participantAlt ||
      ''

    await safeDelete(denn, m.key)

    const tag = senderJid ? `@${String(senderJid).split('@')[0]}` : 'seseorang'

    if (onV2 && senderJid) {
      await safeKick(denn, gid, senderJid)
      await notifyGroup(
        denn,
        gid,
        senderJid,
        `Member dikeluarkan karena SW men-tag grup.\n${tag}`,
        'Anti SW V2'
      )
    } else {
      await notifyGroup(
        denn,
        gid,
        senderJid,
        `Status (SW) yang men-tag grup telah dihapus.\n${tag}`,
        onTag ? 'Anti Tag SW' : 'Anti SW Grup'
      )
    }
    return true
  }

  // ── B. status@broadcast yang mention grup ──
  if (remote === 'status@broadcast') {
    const senderJid =
      m.key.participant ||
      m.key.participantAlt ||
      m.key.remoteJidAlt ||
      m.participant ||
      ''

    const taggedGroups = collectMentionedGroups(m)

    for (const gid of taggedGroups) {
      const db = chatDb(gid)
      if (!db) continue

      const onTag = isAntiOn(db, 'antitagsw')
      const onGc = isAntiOn(db, 'antiswgc')
      const onV2 = isAntiOn(db, 'antiswgc2')
      if (!onTag && !onGc && !onV2) continue

      await safeDelete(denn, m.key)
      const tag = senderJid ? `@${String(senderJid).split('@')[0]}` : 'seseorang'

      if (onV2 && senderJid) {
        await safeKick(denn, gid, senderJid)
        await notifyGroup(
          denn,
          gid,
          senderJid,
          `Member dikeluarkan karena SW men-tag grup.\n${tag}`,
          'Anti SW V2'
        )
      } else {
        await notifyGroup(
          denn,
          gid,
          senderJid,
          `Status (SW) yang men-tag grup telah dihapus.\n${tag}`,
          onTag ? 'Anti Tag SW' : 'Anti SW Grup'
        )
      }
      break
    }

    if (global.autoreadsw) {
      try {
        await denn.readMessages([m.key])
      } catch (_) {}
    }
    if (global.autolikesw || global.autoreactsw) {
      try {
        const emojis = ['🔥', '💯', '😂', '😮', '👍', '❤️']
        const emoji = emojis[Math.floor(Math.random() * emojis.length)]
        await denn.sendMessage(
          'status@broadcast',
          { react: { text: emoji, key: m.key } },
          { statusJidList: senderJid ? [senderJid] : undefined }
        )
      } catch (_) {}
    }
    return true
  }

  return false
}

export default { handleAntiSw }
