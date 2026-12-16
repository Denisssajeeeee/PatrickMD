import fs from 'fs'
import path from 'path'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
const DB_PATH = path.join(process.cwd(), 'database', 'channel.json')

function loadDB() {
  try {
    if (!fs.existsSync(DB_PATH)) return { channels: [] }
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
  } catch {
    return { channels: [] }
  }
}

function normalizeUid(uid) {
  if (!uid) return null
  uid = String(uid).trim()
  if (!uid.includes('@')) uid = `${uid}@newsletter`
  if (!uid.endsWith('@newsletter')) return null
  return uid
}

export default {
  command: ['uploadtestimoni', 'uptesti'],
  category: 'store',
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, '❌ Fitur ini khusus Owner!', {
        title: 'Akses Ditolak', body: 'Owner Only'
      })
    }

    let downloadMediaMessage
    try {
      const baileys = await import('@rexxhayanasi/elaina-baileys')
      downloadMediaMessage = baileys.downloadMediaMessage
    } catch (e) {
      return m.reply('❌ Gagal memuat library Baileys: ' + e.message)
    }

    const q = m.quoted ? m.quoted : m
    const mime = (q.msg || q).mimetype || ''
    const mtype = q.mtype || m.mtype
    const isMedia = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'].includes(mtype)

    const args = (text || '').trim().split(/\s+/)
    let uid = null
    let captionText = ''

    if (args[0] && /@newsletter|^\d{15,}$/i.test(args[0])) {
      uid = normalizeUid(args[0])
      captionText = args.slice(1).join(' ')
    } else {
      captionText = text || ''
    }

    if (!uid) {
      const db = loadDB()
      if (db.channels.length === 0) {
        return sendFakeQuoted(denn, m,
          `❌ Belum ada channel di database.\n\nTambahkan dulu dengan:\n\`${prefix}addch <uid_channel>\``,
          { title: 'Upload Channel', body: 'Database Kosong' }
        )
      }
      if (db.channels.length === 1) {
        uid = db.channels[0].uid
      } else {
        let caption = `📋 *PILIH CHANNEL*\n\nSertakan UID di command:\n\n`
        db.channels.forEach((ch, i) => {
          caption += `${i + 1}. \`${ch.uid}\`\n`
        })
        caption += `\n📝 *Contoh:*\n\`${prefix}${command} ${db.channels[0].uid} <teks>\`\n\`${prefix}${command} ${db.channels[0].uid}\` (reply media)`
        return sendFakeQuoted(denn, m, caption, {
          title: 'Upload Testimoni', body: 'Pilih Channel'
        })
      }
    }

    const db = loadDB()
    if (!db.channels.find(c => c.uid === uid)) {
      return sendFakeQuoted(denn, m, `❌ Channel \`${uid}\` tidak ada di database.\n\nTambahkan dulu dengan \`${prefix}addch ${uid}\``, {
        title: 'Upload Testimoni', body: 'Tidak Ditemukan'
      })
    }

    if (!captionText && !isMedia) {
      return sendFakeQuoted(denn, m,
        `📤 *UPLOAD CHANNEL*\n\n📌 *Format:*\n• \`${prefix}${command} <uid> <teks>\`\n• \`${prefix}${command} <uid>\` (reply media)\n• Kirim media dengan caption \`${prefix}${command} <uid>\`\n\n_Target: \`${uid}\`_`,
        { title: 'Upload Testimoni', body: 'Bantuan' }
      )
    }

    await sendFakeQuoted(denn, m, `⏳ Mengirim ke channel \`${uid}\`...`, {
      title: 'Upload Channel', body: 'Memproses'
    })

    try {
      if (!isMedia) {
        await denn.sendMessage(uid, { text: captionText })
        await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } })
        return sendFakeQuoted(denn, m, `✅ Teks berhasil dikirim ke \`${uid}\``, {
          title: 'Upload Testimoni', body: 'Sukses'
        })
      }

      const buffer = await downloadMediaMessage(
        q,
        'buffer',
        {},
        {
          logger: { info: () => {}, error: () => {}, warn: () => {}, debug: () => {}, trace: () => {}, fatal: () => {} },
          reuploadRequest: denn.updateMediaMessage
        }
      )

      if (!buffer || buffer.length === 0) {
        throw new Error('Gagal mengunduh media atau file kosong.')
      }

      const caption = captionText || q.msg?.caption || ''
      const fileName = q.msg?.fileName || `file_${Date.now()}`

      let payload = {}
      if (mtype === 'imageMessage') {
        payload = { image: buffer, caption }
      } else if (mtype === 'videoMessage') {
        payload = { video: buffer, caption, mimetype: mime || 'video/mp4' }
      } else if (mtype === 'audioMessage') {
        payload = { audio: buffer, mimetype: mime || 'audio/mp4', ptt: q.msg?.ptt || false }
      } else if (mtype === 'documentMessage') {
        payload = { document: buffer, mimetype: mime || 'application/octet-stream', fileName, caption }
      } else if (mtype === 'stickerMessage') {
        payload = { sticker: buffer }
      }

      try {
        await denn.sendMessage(uid, payload)
      } catch (mediaErr) {
        if (mtype !== 'documentMessage') {
          await denn.sendMessage(uid, {
            document: buffer,
            mimetype: mime || 'application/octet-stream',
            fileName
          })
        } else {
          throw mediaErr
        }
      }

      await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } })
      return sendFakeQuoted(denn, m, `✅ Media berhasil dikirim ke \`${uid}\``, {
        title: 'Upload Testimoni', body: 'Sukses'
      })

    } catch (err) {
      await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } })
      return sendFakeQuoted(denn, m, '❌ Gagal:\n\n_' + err.message + '_', {
        title: 'Upload Testimoni', body: 'Error'
      })
    }
  }
}