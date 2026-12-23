/* * Name : VideoCall
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import fs from 'fs'
import path from 'path'
import axios from 'axios'
import yts from 'yt-search'
import { spawn } from 'child_process'
import { downloadMediaMessage } from '@rexxhayanasi/elaina-baileys'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
import { playCallVideo, isPlayCallBusy } from '../../lib/voipManager.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const XRINA_YTMP4 = 'https://apiii-xrina.my.id/download/ytmp4'
const TIKWM_HOSTS = ['https://www.tikwm.com/api/', 'https://tikwm.com/api/']
const TMP = path.join(process.cwd(), 'temp', 'videocall')

function ensureTmp() {
  if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true })
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', args)
    let stderr = ''
    ff.stderr.on('data', (d) => { stderr = (stderr + d).slice(-2000) })
    ff.on('error', reject)
    ff.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exit ${code}: ${stderr.trim()}`))
    })
  })
}

async function downloadToFile(url, dest) {
  const res = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 120000,
    maxContentLength: 80 * 1024 * 1024,
    headers: { 'User-Agent': UA }
  })
  fs.writeFileSync(dest, Buffer.from(res.data))
  return dest
}

async function muxVideoAudio(videoPath, audioPath, outPath) {
  await runFfmpeg([
    '-y',
    '-i', videoPath,
    '-i', audioPath,
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-shortest',
    '-movflags', '+faststart',
    outPath
  ])
  return outPath
}

function pickBestVideo(formats) {
  const videos = formats.filter((f) => f && f.url && String(f.kind || '').toLowerCase() !== 'audio-only')
  if (!videos.length) return null
  const mp4 = videos.filter((f) => /mp4/i.test(f.label || ''))
  const pool = mp4.length ? mp4 : videos
  return pool.reduce((a, b) => {
    const ra = parseInt((a.label || '').match(/(\d+)p/)?.[1] || 0, 10)
    const rb = parseInt((b.label || '').match(/(\d+)p/)?.[1] || 0, 10)
    return rb > ra ? b : a
  })
}

function pickBestAudio(formats) {
  const audios = formats.filter((f) => f && f.url && String(f.kind || '').toLowerCase() === 'audio-only')
  if (!audios.length) return null
  return audios.reduce((a, b) => {
    const ba = parseInt((a.label || '').match(/(\d+)\s*kbps/)?.[1] || 0, 10)
    const bb = parseInt((b.label || '').match(/(\d+)\s*kbps/)?.[1] || 0, 10)
    return bb > ba ? b : a
  })
}

async function fetchYtmp4(url) {
  const res = await axios.get(XRINA_YTMP4, {
    params: { url },
    timeout: 40000,
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    validateStatus: () => true
  })
  if (res.status !== 200 || !res.data) throw new Error(`API ytmp4 HTTP ${res.status}`)
  const j = res.data
  if (j.status === false || j.success === false) throw new Error(j.message || 'API error')
  const d = j.data || j.result || j
  if (!Array.isArray(d.formats) || !d.formats.length) throw new Error('Format video tidak tersedia')
  return d
}

async function prepareYouTube(queryOrUrl) {
  let targetUrl = queryOrUrl
  if (!/^https?:\/\//i.test(queryOrUrl)) {
    const r = await yts(queryOrUrl)
    const v = r?.videos?.[0]
    if (!v) throw new Error('Lagu tidak ditemukan di YouTube')
    targetUrl = v.url
  }

  const data = await fetchYtmp4(targetUrl)
  const videoFmt = pickBestVideo(data.formats)
  const audioFmt = pickBestAudio(data.formats)
  if (!videoFmt) throw new Error('Format video tidak ditemukan')

  const videoPath = path.join(TMP, `vc_video_${Date.now()}.mp4`)
  const audioPath = path.join(TMP, `vc_audio_${Date.now()}.webm`)
  const outPath = path.join(TMP, `vc_final_${Date.now()}.mp4`)

  await downloadToFile(videoFmt.url, videoPath)

  if (audioFmt) {
    await downloadToFile(audioFmt.url, audioPath)
    await muxVideoAudio(videoPath, audioPath, outPath)
    try { fs.unlinkSync(videoPath) } catch (_) {}
    try { fs.unlinkSync(audioPath) } catch (_) {}
    return outPath
  }

  return videoPath
}

async function fetchTikWM(url) {
  let lastErr = null
  for (const host of TIKWM_HOSTS) {
    try {
      const res = await axios.get(host, {
        params: { url, hd: 1 },
        timeout: 20000,
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        validateStatus: () => true
      })
      if (res.status !== 200 || !res.data) throw new Error(`HTTP ${res.status}`)
      const j = res.data
      if (Number(j.code || 0) !== 0) throw new Error(j.msg || 'tikwm error')
      const d = j.data
      if (!d) throw new Error('tikwm no data')
      const videoUrl = d.hdplay || d.play || d.wmplay
      if (!videoUrl) throw new Error('URL video TikTok tidak ditemukan')
      return videoUrl
    } catch (e) { lastErr = e }
  }
  throw lastErr || new Error('Gagal mengambil video TikTok')
}

async function prepareTikTok(url) {
  const videoUrl = await fetchTikWM(url)
  const outPath = path.join(TMP, `vc_tiktok_${Date.now()}.mp4`)
  await downloadToFile(videoUrl, outPath)
  return outPath
}

async function prepareWhatsAppVideo(denn, m) {
  const source = m.quoted && m.quoted.mtype === 'videoMessage' ? m.quoted : (m.mtype === 'videoMessage' ? m : null)
  if (!source) return null

  const buffer = await downloadMediaMessage(
    source, 'buffer', {},
    {
      logger: { info: () => {}, error: () => {}, warn: () => {}, debug: () => {}, trace: () => {}, fatal: () => {} },
      reuploadRequest: denn.updateMediaMessage
    }
  )
  if (!buffer || buffer.length === 0) throw new Error('Gagal download video dari WhatsApp')
  const outPath = path.join(TMP, `vc_wa_${Date.now()}.mp4`)
  fs.writeFileSync(outPath, buffer)
  return outPath
}

export default {
  command: ['videocall', 'callvideo', 'vc'],
  category: 'owner',
  owner: true,
  help: ['<judul/url>'],
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, 'Khusus owner.', { title: 'VideoCall', body: 'Denied' })
    }

    const q = (text || '').trim()
    const hasVideoMedia = m.quoted?.mtype === 'videoMessage' || m.mtype === 'videoMessage'

    if (!q && !hasVideoMedia) {
      return sendFakeQuoted(denn, m,
        `*VideoCall (VoIP)*\n\n` +
        `Format:\n` +
        `• \`${prefix}${command} <judul/url>\` → YouTube search/URL\n` +
        `• \`${prefix}${command} <url_tiktok>\` → TikTok\n` +
        `• Reply video + \`${prefix}${command}\` → video WhatsApp\n` +
        `• Kirim video dengan caption \`${prefix}${command}\`\n\n` +
        ``,
        { title: 'VideoCall', body: 'Bantuan' }
      )
    }

    if (isPlayCallBusy()) {
      return sendFakeQuoted(denn, m, 'Masih ada panggilan aktif. Tunggu selesai.', {
        title: 'VideoCall'
      })
    }

    ensureTmp()
    let videoPath = null

    try {
      await sendFakeQuoted(denn, m, 'Menyiapkan video...', {
        title: 'VideoCall', body: 'Preparing'
      })

      if (hasVideoMedia) {
        videoPath = await prepareWhatsAppVideo(denn, m)
      } else if (/tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com/i.test(q)) {
        videoPath = await prepareTikTok(q)
      } else {
        videoPath = await prepareYouTube(q)
      }

      const isGroup = Boolean(m.isGroup)
      const target = isGroup ? m.chat : m.sender

      await sendFakeQuoted(denn, m,
        isGroup
          ? 'Memulai *group video call* & memutar video...'
          : 'Menelpon kamu (video) & memutar video...',
        { title: 'VideoCall', body: 'Calling' }
      )

      await playCallVideo(denn, {
        target,
        isGroup,
        videoPath,
        timeoutMs: 90000
      })

      await sendFakeQuoted(denn, m, 'VideoCall selesai.', {
        title: 'VideoCall', body: 'Done'
      })
    } catch (e) {
      const msg = String(e?.message || e)
      let hint = ''
      if (/node-datachannel|Cannot find module/i.test(msg)) {
        hint = '\n\nInstall: `npm i node-datachannel`'
      } else if (/Active|timeout|Timeout|entersState/i.test(msg)) {
        hint = '\n\nPanggilan tidak diangkat / timeout.'
      } else if (/ffmpeg|FFmpeg/i.test(msg)) {
        hint = '\n\nPastikan ffmpeg terpasang.'
      }
      await sendFakeQuoted(denn, m, `Gagal videocall:\n${msg}${hint}`, {
        title: 'VideoCall', body: 'Error'
      })
    } finally {
      if (videoPath && fs.existsSync(videoPath)) {
        try { fs.unlinkSync(videoPath) } catch (_) {}
      }
    }
  }
}