import axios from 'axios'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const HOSTS = ['https://www.tikwm.com/api/', 'https://tikwm.com/api/']

function isTikTokUrl(u) {
  return /tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com/i.test(String(u || ''))
}

async function fetchTikwm(url) {
  let lastErr
  for (const host of HOSTS) {
    try {
      const res = await axios.get(host, {
        params: { url, hd: 1 },
        timeout: 25000,
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        validateStatus: () => true
      })
      if (res.status !== 200 || !res.data) {
        lastErr = new Error(`HTTP ${res.status}`)
        continue
      }
      if (Number(res.data.code || 0) !== 0) throw new Error(res.data.msg || 'tikwm error')
      const d = res.data.data
      if (!d) throw new Error('Data kosong')
      return d
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr || new Error('TikTok API gagal')
}

async function downloadBuffer(url) {
  const res = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 120000,
    maxContentLength: 80 * 1024 * 1024,
    headers: { 'User-Agent': UA }
  })
  return Buffer.from(res.data)
}

export default {
  command: ['tiktokdl'],
  category: 'jadibot',
  execute: async (sock, m, { prefix, command, text, args }) => {
    const url = (text || args?.[0] || '').trim()
    if (!url || !isTikTokUrl(url)) {
      return m.reply(`Format:\n*${prefix}${command} <url tiktok>*`)
    }

    await m.reply('⏳ Download TikTok...')

    try {
      const d = await fetchTikwm(url)
      const videoUrl = d.hdplay || d.play || d.wmplay
      const title = d.title || 'TikTok'
      const author = d.author?.nickname || d.author?.unique_id || '-'
      const caption =
        `*TikTok*\n` +
        `Judul: ${title}\n` +
        `Author: ${author}\n` +
        `Views: ${d.play_count ?? '-'}`

      if (videoUrl) {
        const buf = await downloadBuffer(videoUrl)
        await sock.sendMessage(
          m.chat,
          { video: buf, caption, mimetype: 'video/mp4' },
          { quoted: m }
        )
      } else if (Array.isArray(d.images) && d.images.length) {
        for (let i = 0; i < Math.min(d.images.length, 8); i++) {
          const imgBuf = await downloadBuffer(d.images[i])
          await sock.sendMessage(
            m.chat,
            { image: imgBuf, caption: i === 0 ? caption : undefined },
            { quoted: i === 0 ? m : undefined }
          )
        }
      } else {
        return m.reply('Media TikTok tidak ditemukan.')
      }

      if (d.music) {
        try {
          const audio = await downloadBuffer(d.music)
          await sock.sendMessage(
            m.chat,
            { audio, mimetype: 'audio/mpeg', fileName: 'tiktok.mp3' },
            { quoted: m }
          )
        } catch (_) {}
      }
    } catch (e) {
      await m.reply(`Gagal TikTok: ${e.message || e}`)
    }
  }
}
