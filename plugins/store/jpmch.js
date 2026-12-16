/**
 * JPMCH — broadcast ke channel (database/channel.json)
 * Format: .jpmch teks|delay_ms
 * Default delay: global.jpmDelay || global.jpmchDelay || 3000
 */

import fs from 'node:fs'
import path from 'node:path'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
import { downloadContentFromMessage } from '@rexxhayanasi/elaina-baileys'

const DB_PATH = path.join(process.cwd(), 'database', 'channel.json')

function defaultDelay() {
  const n = Number(global.jpmchDelay ?? global.jpmDelay ?? global.jedaJpm ?? 3000)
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

function loadChannels() {
  try {
    if (!fs.existsSync(DB_PATH)) return []
    const data = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
    return Array.isArray(data.channels) ? data.channels : []
  } catch {
    return []
  }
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
  command: ['jpmch'],
  category: 'store',
  help: ['jpmch teks|3000'],
  owner: true,
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, 'Khusus owner.', { title: 'JPMCH', body: 'Denied' })
    }

    const { caption, delay } = parseTextAndDelay(text)
    const media = await resolveMedia(m)
    const payload = buildPayload(media, caption)

    if (!payload) {
      return sendFakeQuoted(denn, m,
        `*JPMCH — Broadcast Channel*\n\n` +
        `Format:\n` +
        `• \`${prefix}${command} teks\`\n` +
        `• \`${prefix}${command} teks|jeda_ms\`\n` +
        `• Reply media + \`${prefix}${command} caption|jeda_ms\`\n\n` +
        `Jeda default: \`${defaultDelay()}ms\`\n` +
        `Channel: \`${prefix}addch\` / \`${prefix}listch\``,
        { title: 'JPMCH', body: 'Bantuan' }
      )
    }

    const channels = loadChannels()
    if (!channels.length) {
      return sendFakeQuoted(denn, m,
        `Belum ada channel.\n\`${prefix}addch uid@newsletter\``,
        { title: 'JPMCH', body: 'Kosong' }
      )
    }

    await sendFakeQuoted(denn, m,
      `JPMCH ke *${channels.length}* channel\nJeda: \`${delay}ms\``,
      { title: 'JPMCH', body: 'Proses' }
    )

    let ok = 0
    let fail = 0
    const failed = []
    for (const ch of channels) {
      const jid = ch.uid
      if (!jid || !String(jid).endsWith('@newsletter')) {
        fail++
        failed.push(String(jid || '?'))
        continue
      }
      try {
        await denn.sendMessage(jid, payload)
        ok++
      } catch (e) {
        fail++
        failed.push(`${jid}`)
      }
      if (delay > 0) await sleep(delay)
    }

    let report =
      `*JPMCH Selesai*\n\nBerhasil: ${ok}\nGagal: ${fail}\nTotal: ${channels.length}\nJeda: ${delay}ms`
    if (failed.length && failed.length <= 5) {
      report += `\n\nGagal:\n` + failed.map((x) => `• ${x}`).join('\n')
    }

    return sendFakeQuoted(denn, m, report, { title: 'JPMCH', body: 'Done' })
  }
}
