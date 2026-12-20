import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { downloadContentFromMessage } from '@rexxhayanasi/elaina-baileys'

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', args)
    let err = ''
    ff.stderr.on('data', (d) => { err += d.toString() })
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error('FFmpeg gagal'))))
    ff.on('error', reject)
  })
}

async function streamToBuffer(stream) {
  const chunks = []
  for await (const c of stream) chunks.push(c)
  return Buffer.concat(chunks)
}

export default {
  command: ['sticker'],
  category: 'jadibot',
  execute: async (sock, m, { prefix, command }) => {
    const src = m.quoted || m
    const msg = src.msg || src.message || src
    const mtype = src.mtype || ''
    let mime = msg?.mimetype || ''
    if (!mime) {
      if (mtype === 'imageMessage' || msg?.imageMessage) mime = 'image/jpeg'
      else if (mtype === 'videoMessage' || msg?.videoMessage) mime = 'video/mp4'
    }

    if (!/image|video/.test(mime)) {
      return m.reply(`Kirim/reply gambar atau video dengan caption *${prefix}${command}*`)
    }

    const isVideo = /video/.test(mime)
    if (isVideo && (msg?.seconds || 0) > 10) {
      return m.reply('Durasi video maksimal 10 detik.')
    }

    await m.reply('⏳ Membuat stiker...')

    const tmp = path.join(process.cwd(), 'temp')
    if (!fs.existsSync(tmp)) fs.mkdirSync(tmp, { recursive: true })
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const input = path.join(tmp, `${id}.src`)
    const output = path.join(tmp, `${id}.webp`)

    try {
      const mediaNode =
        msg.imageMessage ||
        msg.videoMessage ||
        (mtype === 'imageMessage' || mtype === 'videoMessage' ? msg : null)
      if (!mediaNode) return m.reply('Media tidak ditemukan.')

      const kind = isVideo ? 'video' : 'image'
      const stream = await downloadContentFromMessage(mediaNode, kind)
      const buf = await streamToBuffer(stream)
      fs.writeFileSync(input, buf)

      const args = ['-y', '-i', input]
      if (isVideo) {
        args.push(
          '-vcodec', 'libwebp',
          '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,fps=15,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000',
          '-loop', '0', '-ss', '00:00:00.0', '-t', '00:00:10.0',
          '-an', '-vsync', '0', '-s', '512:512', output
        )
      } else {
        args.push(
          '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000',
          '-vcodec', 'libwebp', '-lossless', '0', '-qscale', '75',
          '-an', '-vsync', '0', '-s', '512:512', output
        )
      }

      await runFfmpeg(args)
      const webp = fs.readFileSync(output)
      if (!webp || webp.length < 200) throw new Error('Hasil stiker kosong')

      await sock.sendMessage(m.chat, { sticker: webp }, { quoted: m })
    } catch (e) {
      await m.reply(`Gagal buat stiker: ${e.message || e}`)
    } finally {
      try { fs.unlinkSync(input) } catch (_) {}
      try { fs.unlinkSync(output) } catch (_) {}
    }
  }
}
