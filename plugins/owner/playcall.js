import fs from 'fs'
import path from 'path'
import axios from 'axios'
import yts from 'yt-search'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
import { playCallAudio, isPlayCallBusy } from '../../lib/voipManager.js'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const XRINA = 'https://apiii-xrina.my.id/download/play'
const TMP = path.join(process.cwd(), 'temp', 'playcall')

function ensureTmp() {
  if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true })
}

function isAudioUrl(u) {
  if (typeof u !== 'string' || !u.startsWith('http')) return false
  return /\.(mp3|m4a|webm|opus|ogg|aac)(\?|$)/i.test(u) || /audio|mp3|token=/i.test(u)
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

async function searchTrack(q) {
  if (/^https?:\/\//i.test(q) && /youtube|youtu\.be/i.test(q)) {
    return { title: q, url: q, author: '-', thumbnail: null, timestamp: '-' }
  }
  const r = await yts(q)
  const v = r?.videos?.[0]
  if (!v) throw new Error('Lagu tidak ditemukan')
  return {
    title: v.title,
    url: v.url,
    author: v.author?.name || '-',
    thumbnail: v.thumbnail,
    timestamp: v.timestamp || '-'
  }
}

async function resolveAudioUrl(queryOrUrl) {
  const res = await axios.get(`${XRINA}?q=${encodeURIComponent(queryOrUrl)}`, {
    timeout: 40000,
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    validateStatus: () => true
  })
  if (res.status !== 200 || !res.data) throw new Error(`API audio HTTP ${res.status}`)
  const audioUrl = findAudioUrl(res.data)
  if (!audioUrl) throw new Error('URL audio tidak ditemukan dari API')
  return audioUrl
}

async function downloadFile(url, dest) {
  const res = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 120000,
    maxContentLength: 40 * 1024 * 1024,
    headers: { 'User-Agent': UA }
  })
  fs.writeFileSync(dest, Buffer.from(res.data))
  return dest
}

export default {
  command: ['playcall', 'callplay', 'pc'],
  category: 'owner',
  help: ['<judul lagu>'],
  owner: true,
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, 'Khusus owner.', { title: 'PlayCall', body: 'Denied' })
    }

    const q = (text || '').trim()
    if (!q) {
      return sendFakeQuoted(
        denn,
        m,
        `*PlayCall (VoIP)*\n\n` +
          `Format:\n\`${prefix}${command} <judul lagu>\`\n\n` +
          `• Chat pribadi → telepon user (kamu)\n` +
          `• Di grup → group call ke semua member\n\n` +
          `Butuh: ffmpeg + node-datachannel\n` +
          ``,
        { title: 'PlayCall', body: 'Bantuan' }
      )
    }

    if (isPlayCallBusy()) {
      return sendFakeQuoted(denn, m, 'Masih ada playcall berjalan. Tunggu selesai.', {
        title: 'PlayCall'
      })
    }

    ensureTmp()
    const filePath = path.join(TMP, `pc_${Date.now()}.m4a`)

    try {
      await sendFakeQuoted(denn, m, `Mencari lagu...\nQuery: *${q}*`, {
        title: 'PlayCall',
        body: 'Search'
      })

      const track = await searchTrack(q)
      await sendFakeQuoted(
        denn,
        m,
        `Ditemukan:\n*${track.title}*\n${track.author} · ${track.timestamp}\n\nMengunduh audio...`,
        { title: 'PlayCall', body: track.title }
      )

      const audioUrl = await resolveAudioUrl(track.url)
      await downloadFile(audioUrl, filePath)

      const isGroup = Boolean(m.isGroup)
      const target = isGroup ? m.chat : m.sender

      await sendFakeQuoted(
        denn,
        m,
        isGroup
          ? `Memulai *group call* & memutar lagu...\nAngkat telepon di HP.`
          : `Menelpon kamu & memutar lagu...\nAngkat telepon di HP.`,
        { title: 'PlayCall', body: 'Calling' }
      )

      await playCallAudio(denn, {
        target,
        isGroup,
        audioPath: filePath,
        timeoutMs: 50000
      })

      await sendFakeQuoted(denn, m, `Playcall selesai.\n*${track.title}*`, {
        title: 'PlayCall',
        body: 'Done'
      })
    } catch (e) {
      const msg = String(e?.message || e)
      let hint = ''
      if (/node-datachannel|Cannot find module/i.test(msg)) {
        hint = '\n\nInstall: `npm i node-datachannel`'
      } else if (/Active|timeout|Timeout|entersState/i.test(msg)) {
        hint = '\n\nPanggilan tidak diangkat / timeout 50s.'
      } else if (/ffmpeg|FFmpeg/i.test(msg)) {
        hint = '\n\nPastikan ffmpeg terpasang di server.'
      }
      await sendFakeQuoted(denn, m, `Gagal playcall:\n${msg}${hint}`, {
        title: 'PlayCall',
        body: 'Error'
      })
    } finally {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
      } catch (_) {}
    }
  }
}
