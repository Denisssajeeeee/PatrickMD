/* * Name : Request Feature
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { downloadMediaMessage } from '@rexxhayanasi/elaina-baileys'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['request', 'req', 'saran'],
  category: 'main',
  execute: async (denn, m, { text, prefix, command }) => {
    if (!global.owner) {
      return sendFakeQuoted(denn, m, '❌ Nomor Owner belum diatur di `settings.js`.', {
        title: 'Request Fitur', body: 'Owner tidak ditemukan'
      })
    }

    const ownerJid = `${String(global.owner).replace(/[^0-9]/g, '')}@s.whatsapp.net`
    const q = m.quoted ? m.quoted : null
    const qType = q?.mtype || null
    const isMedia = q && ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'].includes(qType)

    if (!text && !q) {
      return sendFakeQuoted(denn, m,
        `📬 *REQUEST FITUR*\n\nKirim saran / request fitur baru ke Owner.\n\n📌 *Cara pakai:*\n1. \`${prefix}${command} <pesan>\`\n2. Reply pesan (teks/gambar/video/audio) dengan \`${prefix}${command}\`\n\n📝 *Contoh:*\n\`${prefix}${command} tambahin fitur stalker twitter\``,
        { title: 'Request Fitur', body: 'Bantuan' }
      )
    }

    const senderName = m.pushName || 'User'
    const senderNum = m.sender.split('@')[0]
    const isGroup = m.isGroup
    const groupName = isGroup ? (await denn.groupMetadata(m.chat).catch(() => null))?.subject || 'Grup' : null

    let header = `📬 *REQUEST / SARAN BARU*\n\n`
    header += `👤 *Dari:* ${senderName}\n`
    header += `📱 *Nomor:* wa.me/${senderNum}\n`
    header += `🆔 *JID:* \`${m.sender}\`\n`
    header += isGroup ? `👥 *Grup:* ${groupName}\n` : `💬 *Chat:* Private\n`
    header += `⏰ *Waktu:* ${new Date().toLocaleString('id-ID')}\n`
    header += `\n────────────────\n\n`

    try {
      if (isMedia) {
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
          throw new Error('Gagal mengunduh media dari pesan yang di-reply.')
        }

        const caption = text || q.msg?.caption || '-'
        const fileName = q.msg?.fileName || `request_${Date.now()}`
        const mime = (q.msg || q).mimetype || 'application/octet-stream'

        const bodyText = header + `💬 *Pesan:* ${caption}`

        let payload = {}
        if (qType === 'imageMessage') payload = { image: buffer, caption: bodyText }
        else if (qType === 'videoMessage') payload = { video: buffer, caption: bodyText, mimetype: mime }
        else if (qType === 'audioMessage') payload = { audio: buffer, mimetype: mime, ptt: q.msg?.ptt || false }
        else if (qType === 'stickerMessage') payload = { sticker: buffer }
        else payload = { document: buffer, mimetype: mime, fileName, caption: bodyText }

        try {
          await denn.sendMessage(ownerJid, payload)
        } catch (_) {
          await denn.sendMessage(ownerJid, {
            document: buffer,
            mimetype: mime,
            fileName,
            caption: bodyText
          })
        }

        if (qType === 'stickerMessage') {
          await denn.sendMessage(ownerJid, { text: header + `💬 *Pesan:* ${text || '(stiker tanpa teks)'}` })
        }

      } else {
        const bodyText = header + `💬 *Pesan:*\n${text}`
        await denn.sendMessage(ownerJid, { text: bodyText })
      }

      await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})

      return sendFakeQuoted(denn, m,
        `✅ *Request berhasil dikirim ke Owner!*\n\n` +
        `📝 *Pesan:* ${text ? text.slice(0, 100) : '(media)'}\n\n` +
        `_Owner akan meninjau permintaanmu. Mohon bersabar ya._`,
        { title: 'Request Fitur', body: 'Terkirim ke Owner' }
      )

    } catch (err) {
      await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
      return sendFakeQuoted(denn, m,
        `❌ Gagal mengirim request\n\n_${err.message}_`,
        { title: 'Request Fitur', body: 'Gagal' }
      )
    }
  }
}