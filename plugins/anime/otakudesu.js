/* * Name : Otakudesu Search
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fetch from 'node-fetch'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const BASE = `${jereBaseUrl}/api/anime/otakudesu-search`

export default {
    command: ['otakudesu'],
    category: 'anime',
    description: 'Cari anime Otakudesu',
    example: '.otakudesu elaina',

    async execute(denn, m, { args }) {
        const query = args.join(' ').trim()
        if (!query) return sendFakeQuoted(denn, m, `❌ Contoh: *.otakudesu elaina*`)

        try {
            const res = await fetch(`${BASE}?apikey=${jereApiKey}&query=${encodeURIComponent(query)}`)
            const json = await res.json()
            const results = json?.result?.items || []

            if (!results.length) return sendFakeQuoted(denn, m, `❌ Gak ketemu anime "${query}"`)

            const v = results[0]
            let caption = `🎬 *${v.title}*\n\n`
            caption += `⭐ Rating: *${v.rating || '-'}*\n`
            caption += `🔗 Link: ${v.url}\n\n`
            caption += `📋 *Hasil Lain:*\n`
            results.slice(1).forEach((x, i) => {
                caption += `${i + 2}. ${x.title}\n   ⭐ ${x.rating || '-'}\n`
            })

            await denn.sendMessage(m.chat, {
                image: { url: v.poster },
                caption
            }, { quoted: m })

        } catch (e) {
            console.log('[otakudesu]', e)
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}