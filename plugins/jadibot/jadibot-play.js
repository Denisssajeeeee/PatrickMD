import axios from 'axios'
import yts from 'yt-search'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const XRINA_BASE = 'https://apiii-xrina.my.id/download/play'

function isAudioUrl(u) {
  if (typeof u !== 'string' || !u.startsWith('http')) return false
  return /\.(mp3|m4a|webm|opus|ogg|mp4|aac)(\?|$)/i.test(u) || /audio|mp3|token=/i.test(u)
}

function findAudioUrl(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 6) return null
  if (Array.isArray(obj)) {
    for (const item of obj) {
      if (isAudioUrl(item)) return item
      const f = findAudioUrl(item, depth + 1)
      if (f) return f
    }
    return null
  }
  for (const k of ['media', 'music', 'download', 'downloadUrl', 'url', 'play', 'audio', 'link']) {
    const v = obj[k]
    if (isAudioUrl(v)) return v
    if (v && typeof v === 'object') {
      const f = findAudioUrl(v, depth + 1)
      if (f) return f
    }
  }
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object') {
      const f = findAudioUrl(v, depth + 1)
      if (f) return f
    }
  }
  return null
}

async function fetchPlay(q) {
  const res = await axios.get(`${XRINA_BASE}?q=${encodeURIComponent(q)}`, {
    timeout: 35000,
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    validateStatus: () => true
  })
  if (res.status !== 200 || !res.data) throw new Error(`API HTTP ${res.status}`)
  const j = res.data
  const audioUrl = findAudioUrl(j)
  if (!audioUrl) throw new Error('URL audio tidak ditemukan')
  return {
    title: j.title || j.result?.title || j.data?.title || q,
    author: j.channel || j.author || j.result?.channel || '-',
    thumbnail: j.thumbnail || j.thumb || j.result?.thumbnail || null,
    downloadUrl: audioUrl
  }
}

async function downloadBuffer(url) {
  const res = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 120000,
    maxContentLength: 50 * 1024 * 1024,
    headers: { 'User-Agent': UA }
  })
  return Buffer.from(res.data)
}

export default {
  command: ['play'],
  category: 'jadibot',
  execute: async (sock, m, { prefix, command, text }) => {
    const q = (text || '').trim()
    if (!q) {
      return m.reply(`Format:\n*${prefix}${command} judul lagu*`)
    }

    await m.reply('⏳ Mencari & download audio...')

    try {
      let query = q
      let meta = null
      if (!/^https?:\/\//i.test(q)) {
        const search = await yts(q)
        const v = search?.videos?.[0]
        if (!v) throw new Error('Lagu tidak ditemukan')
        query = v.url
        meta = {
          title: v.title,
          author: v.author?.name || '-',
          thumbnail: v.thumbnail,
          timestamp: v.timestamp
        }
      }

      const audioData = await fetchPlay(query)
      const title = meta?.title || audioData.title
      const author = meta?.author || audioData.author
      const thumb = meta?.thumbnail || audioData.thumbnail

      const caption =
        `*Play*\n` +
        `Judul: ${title}\n` +
        `Channel: ${author}\n` +
        (meta?.timestamp ? `Durasi: ${meta.timestamp}\n` : '')

      if (thumb) {
        try {
          const img = await downloadBuffer(thumb)
          await sock.sendMessage(m.chat, { image: img, caption }, { quoted: m })
        } catch (_) {
          await m.reply(caption)
        }
      } else {
        await m.reply(caption)
      }

      const audio = await downloadBuffer(audioData.downloadUrl)
      await sock.sendMessage(
        m.chat,
        {
          audio,
          mimetype: 'audio/mpeg',
          fileName: `${String(title).slice(0, 40)}.mp3`
        },
        { quoted: m }
      )
    } catch (e) {
      await m.reply(`Gagal play: ${e.message || e}`)
    }
  }
}
