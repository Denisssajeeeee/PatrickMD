/**
 * Group chat wallpaper / theme (protocol 34 + skmsg mediatype chat_theme)
 * Method: encrypt image → upload mms/chat-wallpaper-image → skmsg group
 */

import crypto from 'node:crypto'
import { proto, downloadContentFromMessage } from '@rexxhayanasi/elaina-baileys'

function expandWallpaperKeys(mediaKey) {
  const expanded = Buffer.from(
    crypto.hkdfSync(
      'sha256',
      mediaKey,
      Buffer.alloc(32),
      Buffer.from('WhatsApp Chat Wallpaper Keys'),
      112
    )
  )
  return {
    iv: expanded.subarray(0, 16),
    cipherKey: expanded.subarray(16, 48),
    macKey: expanded.subarray(48, 80)
  }
}

function encryptWallpaper(imgBuf, mediaKey) {
  const { iv, cipherKey, macKey } = expandWallpaperKeys(mediaKey)
  const cipher = crypto.createCipheriv('aes-256-cbc', cipherKey, iv)
  const enc = Buffer.concat([cipher.update(imgBuf), cipher.final()])
  const mac = crypto
    .createHmac('sha256', macKey)
    .update(Buffer.concat([iv, enc]))
    .digest()
    .subarray(0, 10)
  const encFile = Buffer.concat([enc, mac])
  return {
    encFile,
    fileSha256: crypto.createHash('sha256').update(imgBuf).digest(),
    fileEncSha256: crypto.createHash('sha256').update(encFile).digest()
  }
}

async function downloadQuotedImage(quoted) {
  const msg =
    quoted?.msg ||
    quoted?.message?.imageMessage ||
    quoted?.imageMessage ||
    quoted
  if (!msg) throw new Error('Tidak ada image message')
  const stream = await downloadContentFromMessage(msg, 'image')
  const chunks = []
  for await (const c of stream) chunks.push(c)
  const buf = Buffer.concat(chunks)
  if (!buf.length) throw new Error('Gambar kosong')
  return buf
}

async function uploadChatWallpaper(sock, encFile, fileEncSha256) {
  if (typeof sock.refreshMediaConn !== 'function') {
    throw new Error('refreshMediaConn tidak tersedia di socket')
  }
  const mediaConn = await sock.refreshMediaConn(false)
  const hosts = mediaConn?.hosts || []
  if (!hosts.length) throw new Error('Media connection hosts kosong')

  const host = hosts[0].hostname || hosts[0]
  const token = fileEncSha256.toString('base64url')
  const auth = mediaConn.auth
  const uploadUrl =
    `https://${host}/mms/chat-wallpaper-image/${encodeURIComponent(token)}` +
    `?auth=${encodeURIComponent(auth)}&token=${encodeURIComponent(token)}`

  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      Origin: 'https://web.whatsapp.com'
    },
    body: encFile
  })

  const text = await uploadRes.text()
  let uploadJson
  try {
    uploadJson = JSON.parse(text)
  } catch {
    throw new Error(`Upload gagal HTTP ${uploadRes.status}: ${text.slice(0, 120)}`)
  }
  if (!uploadRes.ok) {
    throw new Error(`Upload gagal HTTP ${uploadRes.status}: ${JSON.stringify(uploadJson).slice(0, 160)}`)
  }

  const directPath = uploadJson.direct_path || uploadJson.directPath
  if (!directPath) throw new Error('direct_path tidak ada di respons upload')
  return directPath
}

function resolveSenderId(sock, meta) {
  const me = sock.authState?.creds?.me || sock.user || {}
  const modo = meta?.addressingMode || 'lid'
  if (modo === 'lid' && me.lid) return me.lid
  return me.id
}

/**
 * Set wallpaper grup dari buffer gambar (JPEG/PNG).
 * @param {object} sock
 * @param {string} groupJid
 * @param {Buffer} imgBuf
 * @param {{ bubble?: string, dimLevel?: number }} [opts]
 */
export async function setGroupWallpaperFromBuffer(sock, groupJid, imgBuf, opts = {}) {
  if (!sock?.sendNode) throw new Error('sendNode tidak tersedia')
  if (!groupJid?.endsWith('@g.us')) throw new Error('Hanya untuk grup')
  if (!Buffer.isBuffer(imgBuf) || imgBuf.length < 100) {
    throw new Error('Buffer gambar tidak valid')
  }

  let meta
  try {
    meta = await sock.groupMetadata(groupJid)
  } catch {
    meta = { addressingMode: 'lid' }
  }

  const senderId = resolveSenderId(sock, meta)
  const modo = meta.addressingMode || 'lid'

  const mediaKey = crypto.randomBytes(32)
  const { encFile, fileSha256, fileEncSha256 } = encryptWallpaper(imgBuf, mediaKey)
  const directPath = await uploadChatWallpaper(sock, encFile, fileEncSha256)

  const bubble = opts.bubble || 'Royal-Blue'
  const dimLevel = Number.isFinite(opts.dimLevel) ? opts.dimLevel : 0

  const themeMsg = {
    protocolMessage: {
      type: 34,
      chatThemeSetting: {
        settingTimestampMs: Date.now(),
        colorSchemeId: bubble,
        customImage: {
          directPath,
          mediaKey,
          fileEncSha256,
          fileSha256,
          dimLevel
        }
      }
    }
  }

  // Encode protobuf Message
  const raw = Buffer.from(proto.Message.encode(themeMsg).finish())
  const padLen = (crypto.randomBytes(1)[0] & 0x0f) + 1
  const padded = Buffer.concat([raw, Buffer.alloc(padLen, padLen)])

  if (!sock.signalRepository?.encryptGroupMessage) {
    throw new Error('signalRepository.encryptGroupMessage tidak tersedia')
  }

  const { ciphertext } = await sock.signalRepository.encryptGroupMessage({
    group: groupJid,
    data: padded,
    meId: senderId
  })

  const id = '3EB0' + crypto.randomBytes(9).toString('hex').toUpperCase()

  await sock.sendNode({
    tag: 'message',
    attrs: {
      id,
      to: groupJid,
      type: 'media',
      addressing_mode: modo
    },
    content: [
      {
        tag: 'enc',
        attrs: {
          v: '2',
          type: 'skmsg',
          mediatype: 'chat_theme'
        },
        content: ciphertext
      }
    ]
  })

  return {
    id,
    directPath,
    bubble,
    size: imgBuf.length
  }
}

/**
 * Reply gambar + set wallpaper.
 */
export async function setGroupWallpaperFromQuoted(sock, m, opts = {}) {
  const quoted = m.quoted
  if (!quoted) throw new Error('Reply gambar yang mau dijadikan wallpaper')

  const isImage =
    quoted.mtype === 'imageMessage' ||
    quoted.msg?.mimetype?.startsWith?.('image/') ||
    quoted.message?.imageMessage

  if (!isImage && !(quoted.msg && quoted.mimetype?.startsWith?.('image/'))) {
    // tetap coba download
  }

  const imgBuf = await downloadQuotedImage(quoted)
  return setGroupWallpaperFromBuffer(sock, m.chat, imgBuf, opts)
}

/** Bubble-only / stock theme (tanpa upload) — sering diabaikan WA; tetap disediakan */
export async function setThemeGroup(sock, jid, opts = {}) {
  if (opts.clear) {
    // clear lewat skmsg kosong-clear flag sulit tanpa native; throw jelas
    throw new Error('Clear theme: gunakan wallpaper default dari setelan WA manual, atau kirim gambar solid.')
  }
  throw new Error(
    'Theme ID teks saja sering tidak diterapkan WA. ' +
      'Pakai .settheme dengan *reply gambar* (custom wallpaper).'
  )
}

export function bindSetThemeGroup(sock) {
  if (!sock) return sock
  sock.setGroupWallpaper = (jid, buf, opts) => setGroupWallpaperFromBuffer(sock, jid, buf, opts)
  return sock
}

export default {
  setGroupWallpaperFromBuffer,
  setGroupWallpaperFromQuoted,
  setThemeGroup,
  bindSetThemeGroup
}
