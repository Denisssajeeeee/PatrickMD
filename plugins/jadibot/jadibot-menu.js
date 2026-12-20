export default {
  command: ['menu', 'help'],
  category: 'jadibot',
  execute: async (denn, m, { prefix }) => {
    const body = m.message?.conversation || m.message?.extendedTextMessage?.text || ''
    const p = body.match(/^[^a-zA-Z0-9\s]/)?.[0] || prefix || '.'

    const text =
     `*User:* ${m.pushName || 'User'} ` +
     `*Botname:* Jadibot PatrickMD` +   
     `*Prefix:* .` +
     `___________________\n\n` + 
      `*[ Jadibot Menu ]*\n\n` +
      `*Utama*\n` +
      `- ${p}ping\n` +
      `- ${p}speed\n` +
      `- ${p}server\n` +
      `- ${p}owner\n` +
      `- ${p}menu\n\n` +
      `*Media*\n` +
      `- ${p}sticker (reply foto/video)\n` +
      `- ${p}tiktok <url>\n` +
      `- ${p}play <judul>\n\n` +
      `_Status: Jadibot Aktif_\n` +
      `_Jadibot By PatrickMD_`

    return m.reply(text)
  }
}
