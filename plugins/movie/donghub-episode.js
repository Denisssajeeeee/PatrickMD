/* * Name : Donghua Episode
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fetch from 'node-fetch'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const BASE = `${jereBaseUrl}/api/donghua/donghub-episode`

export default {
    command: ['donghubepisode','donghubeps','dongeps'],
    category: 'movie',
    description: 'Nonton episode donghua Donghub',
    example: '.donghuaepisode soul-land-2-episode-100-subtitle-indonesia',

    async execute(denn, m, { args }) {
        const slug = args.join(' ').trim().toLowerCase().replace(/\s+/g, '-')
        if (!slug) return sendFakeQuoted(denn, m, `❌ Contoh: *.donghuaepisode soul-land-2-episode-100-subtitle-indonesia*\n\nSlug episode dapet dari *.donghuadetail soul-land* / hasil search.`)

        try {
            const res = await fetch(`${BASE}?apikey=${jereApiKey}&slug=${encodeURIComponent(slug)}`)
            const json = await res.json()
            const v = json?.result

            if (!v?.title) return sendFakeQuoted(denn, m, `❌ Gak ketemu episode dengan slug "${slug}"`)

            let caption = `🎬 *${v.title}*\n\n`
            if (v.series?.name) {
                caption += `📺 Series: *${v.series.name}*\n`
                caption += `🆔 Series Slug: \`${v.series.slug}\`\n\n`
            }

            if (v.mirrors?.length) {
                caption += `▶️ *Link Nonton:*\n`
                v.mirrors.forEach((mir, i) => {
                    caption += `${i + 1}. *${mir.name}*\n   ${mir.streamUrl}\n`
                })
                caption += `\n`
            }

            if (v.prev) caption += `⏮️ Prev: \`.donghuaepisode ${v.prev}\`\n`
            if (v.next) caption += `⏭️ Next: \`.donghuaepisode ${v.next}\`\n`
            caption += `\n`

            if (v.relatedEpisodes?.length) {
                caption += `📋 *Episode Terkait:*\n`
                v.relatedEpisodes.slice(0, 5).forEach((ep, i) => {
                    caption += `${i + 1}. ${ep.title}\n   🆔 \`${ep.slug}\`\n`
                })
            }

            await sendFakeQuoted(denn, m, caption)

        } catch (e) {
            console.log('[donghuaepisode]', e)
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}