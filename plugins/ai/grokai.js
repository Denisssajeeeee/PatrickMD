/* * Name : Grok Ai
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fetch from 'node-fetch'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const BASE = `${jereBaseUrl}/api/ai/grokai`

export default {
    command: ['grokai','grook', 'grok'],
    category: 'ai',
  premium: true,
    description: 'Chat dengan Grok AI',
    example: '.grokai halo grook',

    async execute(denn, m, { args }) {
        const text = args.join(' ').trim()
        if (!text) return sendFakeQuoted(denn, m, `❌ Contoh: *.grokai halo grook*\n*.grokai jelasin tentang black hole*`)

        try {
            await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } })

            const res = await fetch(`${BASE}?apikey=${jereApiKey}&text=${encodeURIComponent(text)}`)
            const json = await res.json()
            const result = json?.result

            if (!result) return sendFakeQuoted(denn, m, `❌ Grok gak ngasih jawaban, coba lagi.`)

            await sendFakeQuoted(denn, m, result)
            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } })

        } catch (e) {
            console.log('[grokai]', e)
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}