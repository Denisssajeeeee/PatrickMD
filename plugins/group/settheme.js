import { setGroupWallpaperFromQuoted } from '../../lib/setThemeGroup.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['settheme', 'themegrup'],
  category: 'group', 
  help: ['(reply foto)'],
  group: true,
  execute: async (denn, m, { prefix, command, args }) => {
    if (!m.isGroup) {
      return sendFakeQuoted(denn, m, 'Hanya untuk grup.', { title: 'Set Theme' })
    }

    if (!m.quoted) {
      return sendFakeQuoted(denn, m,
        `*SET WALLPAPER GRUP*\n\n` +
        `Reply *gambar* lalu ketik:\n` +
        `\`${prefix}${command}\`\n` +
        `\`${prefix}${command} Royal-Blue\` ← bubble opsional\n\n` +
        `Cara ini mengunggah wallpaper custom (bukan cuma ID tema teks).\n` +
        `Bot sebaiknya *admin* grup.`,
        { title: 'Set Theme', body: 'Reply image' }
      )
    }

    const bubble = args[0] || 'Royal-Blue'

    try {
      await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})
      const res = await setGroupWallpaperFromQuoted(denn, m, { bubble })
      await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})
      return sendFakeQuoted(denn, m,
        `*Wallpaper Grup Terkirim*\n\n` +
        `- Msg ID : \`${res.id}\`\n` +
        `- Bubble : \`${res.bubble}\`\n` +
        `- Size   : \`${res.size}\` byte\n\n` +
        `_Tutup lalu buka chat grup jika belum terlihat._`,
        { title: 'Set Theme', body: res.id }
      )
    } catch (e) {
      await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
      return sendFakeQuoted(denn, m, `Gagal set wallpaper.\n${e.message || e}`, {
        title: 'Set Theme', body: 'Error'
      })
    }
  }
}
