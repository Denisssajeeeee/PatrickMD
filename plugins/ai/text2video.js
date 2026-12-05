/* * Name : Text Jadi Video Ai
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fetch from 'node-fetch'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const BASE = `${jereBaseUrl}/api/ai/txt2video`

export default {
    command: ['txt2video', 'text2video', 'prompttovideo'],
    category: 'ai',
    description: 'Text to Video AI',
    example: '.txt2video 3d | seseorang berjalan ke arah kamera',

    async execute(denn, m, { args }) {
        // Format wajib: .txt2video <model> | <prompt>
        const full = args.join(' ').trim()

        if (!full.includes('|')) {
            return sendFakeQuoted(denn, m,
`❌ Format salah!

✅ Yang bener:
*.txt2video 3d | seseorang berjalan ke arah kamera*

📌 Model wajib diisi, Prompt wajib diisi
Dipisah pakai tanda |`)
        }

        const [modelRaw, ...promptParts] = full.split('|')
        const model = modelRaw.trim()
        const prompt = promptParts.join('|').trim()

        if (!model) return sendFakeQuoted(denn, m, `❌ Model belum diisi!\nContoh: *.txt2video 3d | seseorang berjalan ke arah kamera*`)
        if (!prompt) return sendFakeQuoted(denn, m, `❌ Prompt belum diisi!\nContoh: *.txt2video 3d | seseorang berjalan ke arah kamera*`)

        try {
            await sendFakeQuoted(denn, m, `⏳ Lagi bikin video...\n\n🎨 Model: *${model}*\n📝 Prompt: *${prompt}*\nTunggu bentar ya...`)

            const res = await fetch(`${BASE}?apikey=${jereApiKey}&prompt=${encodeURIComponent(prompt)}&model=${encodeURIComponent(model)}`)
            const json = await res.json()
            const v = json?.result

            if (!v?.video_url) return sendFakeQuoted(denn, m, `❌ Gagal bikin video, coba prompt / model lain.`)

            const meta = v.metadata || {}
            let caption = `✅ *Text to Video Berhasil!*\n\n`
            caption += `📝 Prompt: *${v.prompt || prompt}*\n`
            caption += `🎨 Model: *${v.model || model}*\n`
            if (meta.fps) caption += `🎞️ FPS: *${meta.fps}*\n`
            if (meta.num_frames) caption += `🖼️ Frames: *${meta.num_frames}*\n`
            if (meta.inference_steps) caption += `⚙️ Steps: *${meta.inference_steps}*\n`
            caption += `\n🔗 *Link Video:*\n${v.video_url}`

            await denn.sendMessage(m.chat, {
                video: { url: v.video_url },
                caption,
                mimetype: 'video/mp4'
            }, { quoted: m })

        } catch (e) {
            console.log('[txt2video]', e)
            await sendFakeQuoted(denn, m, `❌ Error: ${e.message}`)
        }
    }
}