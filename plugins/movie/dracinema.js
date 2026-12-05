/* * Name : drama cinema
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/


import fetch from 'node-fetch'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
const BASE = `${jereBaseUrl}/api/movie/dracinema`
export default {
    command: ['dracin', 'dracinema', 'dcinema'],
    category: 'movie',
    description: 'Cari drama Dracinema',
    example: '.dracin istri dadakan',

    async execute(denn, m, { args }) {
        const query = args.join(' ').trim()
        const chat = m.chat

        if (!query) {
            return sendFakeQuoted(denn, m, `❌ Contoh: *.dracin istri dadakan*\n*.dracin mafia*`)
        }

        try {
            await denn.sendMessage(chat, { react: { text: '🔎', key: m.key } })
            await sendFakeQuoted(denn, m, `🔎 Mencari *${query}*...`)
            let json = null
            try {
                const r = await fetch(`${BASE}?apikey=${jereApiKey}&action=search&query=${encodeURIComponent(query)}`)
                json = await r.json()
            } catch {}
            if (!json?.result?.dramas?.length) {
                const r2 = await fetch(`${BASE}?apikey=${jereApiKey}&action=home`)
                json = await r2.json()
                const all = json?.result?.dramas || []
                json.result.dramas = all.filter(v => v.title.toLowerCase().includes(query.toLowerCase()))
            }

            const results = (json?.result?.dramas || []).slice(0, 5)
            if (!results.length) {
                return sendFakeQuoted(denn, m, `❌ Gak ketemu "${query}"\nCoba kata kunci lain.`)
            }

            await sendFakeQuoted(denn, m, `✅ Ketemu *${results.length}* hasil untuk *${query}*:`)

            for (let i = 0; i < results.length; i++) {
                const v = results[i]

                let caption = `🎬 *${v.title}*\n\n`
                caption += `🆔 ID: \`${v.id}\`\n`
                caption += `🏷️ Slug: \`${v.slug}\`\n`
                caption += `🔗 Link: https://dracinema.com${v.url}\n`
                caption += `📂 URL API: \`${v.url}\``

                try {
                    await denn.sendMessage(chat, {
                        image: { url: v.cover },
                        caption,
                        contextInfo: {
                            quotedMessage: { conversation: v.title },
                            participant: m.sender,
                            quotedStanzaID: m.key?.id
                        }
                    }, { quoted: m })
                } catch {
                    await sendFakeQuoted(denn, m, caption)
                }
            
                await new Promise(r => setTimeout(r, 500))
            }

        } catch (e) {
            console.log('[dracin]', e)
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}