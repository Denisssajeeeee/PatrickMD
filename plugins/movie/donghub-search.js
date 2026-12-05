/* * Name : Donghua Search
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fetch from 'node-fetch'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const BASE = `${jereBaseUrl}/api/donghua/donghub-search`

export default {
    command: ['donghubsearch'],
    category: 'movie',
    description: 'Cari donghua Donghub',
    example: '.donghua romance',

    async execute(denn, m, { args }) {
        const query = args.join(' ').trim()
        if (!query) return sendFakeQuoted(denn, m, `❌ Contoh: *.donghua romance*`)

        try {
            const res = await fetch(`${BASE}?apikey=${jereApiKey}&query=${encodeURIComponent(query)}`)
            const json = await res.json()
            const results = json?.result?.results || []

            if (!results.length) return sendFakeQuoted(denn, m, `❌ Gak ketemu donghua "${query}"`)

            const v = results[0]
            let caption = `🎬 *${v.title}*\n\n`
            caption += `🏷️ Type: *${v.type || '-'}*\n`
            caption += `📺 Status: *${v.status || '-'}*\n`
            caption += `🎞️ Episode: *${v.episode || '-'}*\n`
            caption += `💬 Sub: *${v.subStatus || '-'}*\n`
            caption += `🔗 Link: ${v.link}\n`
            caption += `🆔 Slug: \`${v.slug}\`\n\n`
            caption += `📋 *Hasil Lain:*\n`
            results.slice(1).forEach((x, i) => {
                caption += `${i + 2}. ${x.title}\n   📺 ${x.status || '-'} • ${x.episode || '-'}\n`
            })

            // Cover di API ini kadang kosong, jadi cek dulu
            if (v.cover) {
                await denn.sendMessage(m.chat, {
                    image: { url: v.cover },
                    caption
                }, { quoted: m })
            } else {
                await sendFakeQuoted(denn, m, caption)
            }

        } catch (e) {
            console.log('[donghua]', e)
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}