/* * Name : Info Group
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fs from 'fs'
import path from 'path'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
    command: ['infogc', 'grupinfo'],
    category: 'group',
    description: 'Cek info & aturan grup',
    example: '.infogc',

    async execute(denn, m) {
        if (!m.isGroup) return sendFakeQuoted(denn, m, `❌ Fitur ini cuma bisa di dalam grup!`)

        try {
            const metadata = await denn.groupMetadata(m.chat)
            const participants = metadata.participants || []
            const admins = participants.filter(p => p.admin === 'admin' || p.admin === 'superadmin')
            const owner = metadata.owner || '-'

            const chatDb = global.db?.chats?.[m.chat] || {}

            let badwordDb = { chats: {}, warns: {} }
            try {
                const badwordPath = path.join(process.cwd(), 'database', 'antibadword.json')
                if (fs.existsSync(badwordPath)) {
                    badwordDb = JSON.parse(fs.readFileSync(badwordPath, 'utf8'))
                }
            } catch (_) {}

            const badwordSetting = badwordDb.chats?.[m.chat] || { enabled: false, mode: 'warn', customWords: [] }
            const totalWarnBadword = Object.keys(badwordDb.warns?.[m.chat] || {}).length

            const onOff = (v) => v ? '✅ ON' : '❌ OFF'

            let text = `📋 *INFO GRUP*\n\n`
            text += `🏷️ Nama: *${metadata.subject}*\n`
            text += `🆔 ID: \`${m.chat}\`\n`
            text += `👥 Member: *${participants.length}*\n`
            text += `👑 Admin: *${admins.length}*\n`
            text += `👤 Owner: @${owner !== '-' ? owner.split('@')[0] : '-'}\n`
            text += `📅 Dibuat: ${metadata.creation ? new Date(metadata.creation * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}\n`
            if (metadata.desc) text += `📝 Deskripsi: ${metadata.desc}\n`
            text += `\n`

            text += `🛡️ *KEAMANAN GRUP*\n\n`
            text += `🔗 Anti Link: ${onOff(chatDb.antilink)}\n`
            text += `📢 Anti Tag SW: ${onOff(chatDb.antitagsw)}\n`
            text += `👁️ Anti SW (Hapus): ${onOff(chatDb.antiswgc)}\n`
            text += `👢 Anti SW V2 (Kick): ${onOff(chatDb.antiswgc2)}\n`
            text += `🤬 Anti Badword: ${onOff(badwordSetting.enabled)}`
            if (badwordSetting.enabled) {
                text += ` _(Mode: ${badwordSetting.mode.toUpperCase()}, ${totalWarnBadword} user warn, ${badwordSetting.customWords?.length || 0} kata custom)_\n`
            } else {
                text += `\n`
            }
            text += `\n`

            text += `🤝 *FITUR INTERAKSI*\n\n`
            text += `👋 Welcome: ${onOff(chatDb.welcome)}`
            if (chatDb.welcome && chatDb.welcomeText) text += ` _(Teks Custom)_`
            text += `\n`
            text += `👋 Goodbye: ${onOff(chatDb.goodbye)}`
            if (chatDb.goodbye && chatDb.goodbyeText) text += ` _(Teks Custom)_`
            text += `\n\n`

            text += `⚙️ *PENGATURAN WHATSAPP*\n\n`
            text += `🔇 Tutup Grup (Mute): ${onOff(metadata.announce)}\n`
            text += `🔒 Kunci Info (Restrict): ${onOff(metadata.restrict)}\n`

            await denn.sendMessage(m.chat, {
                text,
                mentions: [owner, ...admins.map(a => a.id)]
            }, { quoted: m })

        } catch (e) {
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}