/**
 * JPM — broadcast ke semua grup (kecuali blacklist)
 * Format: .jpm teks|delay_ms
 * Reply media + caption|delay
 * Default delay: global.jpmDelay || 3000
 */

import { sendFakeQuoted } from '../../lib/fakequoted.js'
import { isBlacklisted } from '../../lib/blacklist.js'
import { downloadContentFromMessage } from '@rexxhayanasi/elaina-baileys'

function defaultDelay() {
  const n = Number(global.jpmDelay ?? global.jedaJpm ?? 3000)
  return Number.isFinite(n) && n >= 0 ? n : 3000
}

function parseTextAndDelay(raw) {
  const str = String(raw || '').trim()
  if (!str) return { caption: '', delay: defaultDelay() }
  const idx = str.lastIndexOf('|')
  if (idx === -1) return { caption: str, delay: defaultDelay() }
  const left = str.slice(0, idx).trim()
  const right = str.slice(idx + 1).trim()
  const ms = Number(right)
  if (right !== '' && Number.isFinite(ms) && ms >= 0) {
    return { caption: left, delay: Math.floor(ms) }
  }
  return { caption: str, delay: defaultDelay() }
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function streamToBuffer(stream) {
  const chunks = []
  for await (const c of stream) chunks.push(c)
  return Buffer.concat(chunks)
}

async function resolveMedia(m) {
  const src = m.quoted || m
  const msg = src.msg || src.message || src
  const type =
    src.mtype ||
    (msg.imageMessage && 'imageMessage') ||
    (msg.videoMessage && 'videoMessage') ||
    (msg.audioMessage && 'audioMessage') ||
    (msg.documentMessage && 'documentMessage') ||
    (msg.stickerMessage && 'stickerMessage') ||
    null
  if (!type) return null

  const mediaKey =
    msg.imageMessage ||
    msg.videoMessage ||
    msg.audioMessage ||
    msg.documentMessage ||
    msg.stickerMessage ||
    msg
  const kind = type.replace('Message', '')
  try {
    const stream = await downloadContentFromMessage(
      mediaKey,
      kind === 'sticker' ? 'sticker' : kind
    )
    const buffer = await streamToBuffer(stream)
    if (!buffer.length) return null
    if (type === 'imageMessage') {
      return { type: 'image', buffer, mimetype: mediaKey.mimetype || 'image/jpeg' }
    }
    if (type === 'videoMessage') {
      return { type: 'video', buffer, mimetype: mediaKey.mimetype || 'video/mp4' }
    }
    if (type === 'audioMessage') {
      return {
        type: 'audio',
        buffer,
        mimetype: mediaKey.mimetype || 'audio/mpeg',
        ptt: Boolean(mediaKey.ptt)
      }
    }
    if (type === 'documentMessage') {
      return {
        type: 'document',
        buffer,
        mimetype: mediaKey.mimetype || 'application/octet-stream',
        fileName: mediaKey.fileName || 'file'
      }
    }
    if (type === 'stickerMessage') return { type: 'sticker', buffer }
  } catch (_) {
    return null
  }
  return null
}

function buildPayload(media, caption) {
  if (!media) {
    if (!caption) return null
    return { text: caption }
  }
  if (media.type === 'image') return { image: media.buffer, caption: caption || undefined }
  if (media.type === 'video') return { video: media.buffer, caption: caption || undefined }
  if (media.type === 'audio') {
    return { audio: media.buffer, mimetype: media.mimetype, ptt: media.ptt }
  }
  if (media.type === 'document') {
    return {
      document: media.buffer,
      mimetype: media.mimetype,
      fileName: media.fileName,
      caption: caption || undefined
    }
  }
  if (media.type === 'sticker') return { sticker: media.buffer }
  return caption ? { text: caption } : null
}

export default {
  command: ['jpm'],
  category: 'store',
  help: ['jpm teks|jeda'],
  owner: true,
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, 'Khusus owner.', { title: 'JPM', body: 'Denied' })
    }

    const { caption, delay } = parseTextAndDelay(text)
    const media = await resolveMedia(m)
    const payload = buildPayload(media, caption)

    if (!payload) {
      return sendFakeQuoted(denn, m,
        `*JPM — Broadcast Grup*\n\n` +
        `Format:\n` +
        `• \`${prefix}${command} teks\`\n` +
        `• \`${prefix}${command} teks|jeda_ms\`\n` +
        `• \`${prefix}${command} teks|1000` +
        `• Reply media + \`${prefix}${command} caption|jeda_ms\`\n\n` +
        `Jeda default: \`${defaultDelay()}ms\`\n` +
        `1000 = 1 Detik.`,
        { title: 'JPM', body: 'Bantuan' }
      )
    }

    let groups = {}
    try {
      groups = await denn.groupFetchAllParticipating()
    } catch (e) {
      return sendFakeQuoted(denn, m, `Gagal ambil list grup: ${e.message || e}`, {
        title: 'JPM', body: 'Error'
      })
    }

    const targets = Object.keys(groups).filter((jid) => {
      if (!jid.endsWith('@g.us')) return false
      if (isBlacklisted(jid)) return false
      return true
    })

    if (!targets.length) {
      return sendFakeQuoted(denn, m, 'Tidak ada grup target.', { title: 'JPM', body: 'Kosong' })
    }

    await sendFakeQuoted(denn, m,
      `JPM ke *${targets.length}* grup\nJeda: \`${delay}ms\``,
      { title: 'JPM', body: 'Proses' }
    )

    let ok = 0
    let fail = 0
    for (const jid of targets) {
      try {
        await denn.sendMessage(jid, payload)
        ok++
      } catch (_) {
        fail++
      }
      if (delay > 0) await sleep(delay)
    }

    return sendFakeQuoted(denn, m,
      `*JPM Selesai*\n\nBerhasil: ${ok}\nGagal: ${fail}\nTotal: ${targets.length}\nJeda: ${delay}ms`,
      { title: 'JPM', body: 'Done' }
    )
  }
}
