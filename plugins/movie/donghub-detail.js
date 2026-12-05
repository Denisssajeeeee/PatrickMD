/* * Name : Donghub Detail
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fetch from 'node-fetch'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const BASE = `${jereBaseUrl}/api/donghua/donghub-detail`

export default {
    command: ['donghubdetail', 'dongdetail'],
    category: 'movie',
    description: 'Detail donghua Donghub',
    example: '.donghuadetail soul-land',

    async execute(denn, m, { args }) {
        const slug = args.join(' ').trim().toLowerCase().replace(/\s+/g, '-')
        if (!slug) return sendFakeQuoted(denn, m, `❌ Contoh: *.donghuadetail soul-land*\nDapet slug-nya dari hasil *.donghua romance*`)

        try {
            const res = await fetch(`${BASE}?apikey=${jereApiKey}&slug=${encodeURIComponent(slug)}`)
            const json = await res.json()
            const v = json?.result

            if (!v?.title) return sendFakeQuoted(denn, m, `❌ Gak ketemu donghua dengan slug "${slug}"`)

            const meta = v.metadata || {}
            const genres = (v.genres || []).map(g => g.name).join(', ') || '-'

            let caption = `🎬 *${v.title}*\n\n`
            if (v.synopsis) caption += `📖 *Sinopsis:*\n${v.synopsis}\n\n`
            caption += `📺 Status: *${meta.Status || '-'}*\n`
            caption += `🏢 Studio: *${meta.Studio || '-'}*\n`
            caption += `📡 Network: *${meta.Network || '-'}*\n`
            caption += `📅 Rilis: *${meta.Released || '-'}*\n`
            caption += `🌍 Negara: *${meta.Country || '-'}*\n`
            caption += `🏷️ Type: *${meta.Type || '-'}*\n`
            caption += `🎞️ Total Episode: *${meta.Episodes || '-'}*\n`
            caption += `💬 Fansub: *${meta.Fansub || '-'}*\n`
            caption += `🎭 Genre: ${genres}\n\n`

            if (v.episodes?.length) {
                caption += `📋 *Daftar Episode (${v.episodes.length}):*\n`
                v.episodes.slice(0, 10).forEach((ep, i) => {
                    caption += `${i + 1}. ${ep.title || ep.name || 'Episode ' + (i + 1)}\n`
                })
                if (v.episodes.length > 10) caption += `...dan ${v.episodes.length - 10} episode lainnya\n`
                caption += `\n`
            }

            if (v.recommended?.length) {
                caption += `⭐ *Rekomendasi:*\n`
                v.recommended.slice(0, 5).forEach((r, i) => {
                    caption += `${i + 1}. ${r.title}\n   🆔 \`${r.slug}\` • ${r.status || r.episodeLabel || ''}\n`
                })
            }

            if (v.cover) {
                await denn.sendMessage(m.chat, {
                    image: { url: v.cover },
                    caption
                }, { quoted: m })
            } else {
                await sendFakeQuoted(denn, m, caption)
            }

        } catch (e) {
            console.log('[donghuadetail]', e)
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}