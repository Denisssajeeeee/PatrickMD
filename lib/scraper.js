import axios from 'axios'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { exec } from 'child_process'
import { promisify } from 'util'
import { OmDownloader, omdownToAio, scrapeOmdown } from './omdown.js'

const T_API = 15000
const run = promisify(exec)

const YOUTUBE_ID_REGEX =
  /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/

function extractVideoId(url) {
  return String(url || '').match(YOUTUBE_ID_REGEX)?.[1] || null
}

async function fallbackToMp3Buffer(url) {
  const tempDir = path.join(process.cwd(), 'database', 'tmp')
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true })
  const id = crypto.randomBytes(6).toString('hex')
  const inputPath = path.join(tempDir, `ytfb_${id}.bin`)
  const outputPath = path.join(tempDir, `ytfb_${id}.mp3`)
  try {
    const { data } = await axios.get(url, { responseType: 'arraybuffer', timeout: 60000 })
    const buffer = Buffer.from(data)
    if (!buffer.length) throw new Error('Audio fallback kosong')
    fs.writeFileSync(inputPath, buffer)
    await run(
      `ffmpeg -y -i "${inputPath}" -vn -map_metadata -1 -ac 2 -ar 44100 -c:a libmp3lame -b:a 192k "${outputPath}"`,
      { timeout: 120000 }
    )
    const mp3Buffer = fs.readFileSync(outputPath)
    if (!mp3Buffer.length) throw new Error('Konversi fallback ke MP3 gagal')
    return mp3Buffer
  } finally {
    try { if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath) } catch {}
    try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath) } catch {}
  }
}

async function ytdl(url, format = 'mp3') {
  try {
    const videoId = extractVideoId(url)
    if (!videoId) return { status: false, mess: 'Format URL tidak dikenali.' }
    const normalizedFormat = String(format || 'mp3').toLowerCase() === 'mp4' ? 'mp4' : 'mp3'
    const client = axios.create({
      timeout: 60000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 16; NX729J) AppleWebKit/537.36',
        Referer: 'https://id.ytmp3.mobi/'
      }
    })
    const { data: init } = await client.get('https://d.ymcdn.org/api/v1/init', {
      params: { p: 'y', 23: '1llum1n471', _: Math.random() }
    })
    if (!init?.convertURL) return { status: false, mess: 'Gagal init server.' }
    const { data: convert } = await client.get(init.convertURL, {
      params: { v: videoId, f: normalizedFormat, _: Math.random() }
    })
    if (!convert?.progressURL || !convert?.downloadURL) return { status: false, mess: 'Gagal data konversi.' }
    let progress = 0
    let attempts = 0
    while (progress < 3 && attempts < 20) {
      const { data } = await client.get(convert.progressURL)
      if ((data?.error || 0) > 0) return { status: false, mess: `Error server: ${data.error}` }
      progress = Number(data?.progress || 0)
      if (progress < 3) {
        attempts++
        await new Promise((r) => setTimeout(r, 250))
      }
    }
    return { status: true, title: convert.title || 'YouTube', dl: convert.downloadURL }
  } catch (e) {
    return { status: false, mess: e.message }
  }
}

class Youtube {
  async download(url, format = 'audio') {
    const outputFormat = ['video', 'mp4'].includes(String(format || 'audio').toLowerCase()) ? 'mp4' : 'mp3'
    const result = await ytdl(url, outputFormat)
    if (!result?.status || !result?.dl) throw new Error(result?.mess || 'Gagal unduh YouTube')
    return { results: { title: result.title, download: result.dl, format: outputFormat } }
  }
}

async function instagramDownloader(url) {
  const endpoint = 'https://api.azbry.com/api/download/instagramv2'
  const response = await axios.get(endpoint, {
    params: { url },
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
  })
  const data = response.data
  if (!data || !data.status || !Array.isArray(data.links) || data.links.length === 0) {
    throw new Error('Gagal mengambil media dari API Instagram')
  }
  const media = data.links.map((item) => {
    const isVideo = String(item.type).toLowerCase().includes('video') || String(item.url).includes('.mp4')
    return { type: isVideo ? 'video' : 'image', url: item.url }
  })
  return { status: true, title: data.links[0]?.text || 'Instagram', media }
}

async function scrapePinterest(pinUrl) {
  try {
    const mainPage = await axios.get('https://ilovepin.net/id', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    })
    const cookieString = mainPage.headers['set-cookie'] ? mainPage.headers['set-cookie'].join('; ') : ''
    const dataBody = new URLSearchParams({ url: pinUrl }).toString()
    const { data } = await axios.post('https://ilovepin.net/proxy.php', dataBody, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
        Origin: 'https://ilovepin.net',
        Referer: 'https://ilovepin.net/id',
        Cookie: cookieString
      }
    })
    if (!data.api || data.api.status !== 'OK') return null
    const items = data.api.mediaItems || []
    const media = []
    items.filter(i => i.type === 'Video').forEach(v => media.push({ type: 'video', url: v.mediaUrl }))
    items.filter(i => i.type === 'Image').forEach(v => media.push({ type: 'image', url: v.mediaUrl }))
    return { title: data.api.title || 'Pinterest', media }
  } catch (e) {
    return null
  }
}

const PLATFORM_DETECT = [
  { key: 'instagram', patterns: ['instagram.com'] },
  { key: 'youtube', patterns: ['youtube.com', 'youtu.be'] },
  { key: 'tiktok', patterns: ['tiktok.com', 'vt.tiktok.com'] },
  { key: 'facebook', patterns: ['facebook.com', 'fb.watch', 'fb.com'] },
  { key: 'pinterest', patterns: ['pinterest.com', 'pin.it'] },
  { key: 'capcut', patterns: ['capcut.com'] },
  { key: 'twitter', patterns: ['twitter.com', 'x.com'] },
  { key: 'threads', patterns: ['threads.net'] },
  { key: 'reddit', patterns: ['reddit.com'] }
]

function detectPlatform(url) {
  const lower = (url || '').toLowerCase()
  for (const p of PLATFORM_DETECT) {
    if (p.patterns.some((pat) => lower.includes(pat))) return p.key
  }
  return null
}

async function handleInstagram(url) {
  const result = await instagramDownloader(url)
  return { platform: 'instagram', title: result.title, media: result.media }
}

async function handleYoutube(url) {
  const yt = new Youtube()
  const v = await yt.download(url, 'mp4')
  const a = await yt.download(url, 'mp3')
  const media = []
  if (v.results.download) media.push({ type: 'video', url: v.results.download })
  if (a.results.download) media.push({ type: 'audio', url: a.results.download })
  return { platform: 'youtube', title: v.results.title, media }
}

async function handleTiktok(url) {
  const domain = 'https://www.tikwm.com/api/'
  const res = (await axios.post(domain, {}, { params: { url, hd: 1 } })).data.data
  const media = []
  if (res?.duration === 0) {
    (res.images || []).forEach((v) => media.push({ type: 'image', url: v }))
  } else {
    if (res?.hdplay) media.push({ type: 'video', url: 'https://www.tikwm.com' + res.hdplay })
    if (res?.play) media.push({ type: 'video', url: 'https://www.tikwm.com' + res.play })
  }
  return { platform: 'tiktok', title: res?.title || 'TikTok', media }
}

async function handlePinterest(url) {
  const result = await scrapePinterest(url)
  if (!result?.media?.length) throw new Error('No media found')
  return { platform: 'pinterest', title: result.title, media: result.media }
}

async function handleSavefbs(url) {
  const BASE_URL = 'https://savefbs.com/api/v1/aio'
  const SAVEFBS_HEADERS = {
    accept: '*/*', 'content-type': 'application/json',
    referer: 'https://savefbs.com/all-in-one-video-downloader/',
    'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36'
  }
  const infoRes = await axios.post(`${BASE_URL}/html`, { vid: url, prefix: 'savefbs.com' }, { headers: SAVEFBS_HEADERS, timeout: T_API })
  const html = typeof infoRes.data === 'string' ? infoRes.data : JSON.stringify(infoRes.data)
  const titleMatch = html.match(/<h3[^>]*class="[^"]*text-sm[^"]*"[^>]*>(.*?)<\/h3>/i)
  const title = titleMatch ? titleMatch[1].trim() : 'Downloaded'
  const tokenMatch = html.match(/data-loader-id="([^"]+)"/i)
  if (!tokenMatch) throw new Error('Savefbs token not found')
  const token = tokenMatch[1]
  const formats = []
  const formatRegex = /onclick="[^']*'([^']+)'[^']*"/ig
  let match
  while ((match = formatRegex.exec(html)) !== null) formats.push(match[1])
  if (!formats.length) throw new Error('Savefbs formats not found')
  const VIDEO_PRIORITY = ['1080', '720', '480', '360']
  const AUDIO_FORMATS = ['mp3', 'wav']
  const format = VIDEO_PRIORITY.find((f) => formats.includes(f)) || formats.find((f) => !AUDIO_FORMATS.includes(f)) || formats[0]
  const dlRes = await axios.post(`${BASE_URL}/download`, { token, format }, { headers: SAVEFBS_HEADERS, timeout: T_API })
  const downloadUrl = dlRes.data?.url || dlRes.data?.download || dlRes.data?.data?.url
  if (!downloadUrl) throw new Error('Savefbs no download URL')
  const isAudio = AUDIO_FORMATS.includes(format)
  return {
    platform: 'savefbs',
    title,
    media: [{ type: isAudio ? 'audio' : 'video', url: downloadUrl }]
  }
}

const PLATFORM_HANDLERS = {
  instagram: handleInstagram,
  youtube: handleYoutube,
  tiktok: handleTiktok,
  pinterest: handlePinterest,
  facebook: handleSavefbs,
  capcut: handleSavefbs,
  twitter: handleSavefbs,
  threads: handleSavefbs,
  reddit: handleSavefbs
}

async function aiodl(url) {
  const platform = detectPlatform(url)
  if (!platform) throw new Error('Platform tidak dikenali')
  const handler = PLATFORM_HANDLERS[platform]
  if (!handler) throw new Error(`Handler untuk ${platform} tidak tersedia`)
  try {
    return await handler(url)
  } catch (err) {
    if (!['twitter', 'threads', 'reddit', 'facebook', 'capcut'].includes(platform)) {
      try { return await handleSavefbs(url) } catch {}
    }
    throw err
  }
}

// ═══════════════════════════════════════════════════════════
//  OMDOWN (dipindah dari scrape-omdown.js)
// ═══════════════════════════════════════════════════════════

const OMDOWN_BASE = 'https://www.omdown.site'
const OMDOWN_LOCALE = 'id'
const OMDOWN_ACTION_FALLBACK = '70516a7ceba440173e417c61be9db79a38ee7b121d'
const OMDOWN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const OMDOWN_TIMEOUT = 30000

let omdownActionId = OMDOWN_ACTION_FALLBACK

function omdownFail(message, status = 500) {
  const error = new Error(message)
  error.status = status
  return error
}

function omdownStatusFromMessage(message = '') {
  if (/batas permintaan|rate.?limit|too many|terlalu banyak|coba lagi dalam/i.test(message)) return 429
  if (/akses ditolak|access forbidden|forbidden|origin tidak valid/i.test(message)) return 403
  if (/tidak ditemukan|tidak ada|dihapus|not found|404/i.test(message)) return 404
  if (/tidak didukung|tidak valid|format tautan|wajib diisi|belum berupa|invalid|unsupported/i.test(message)) return 400
  if (/timeout|terlalu lama|timed out/i.test(message)) return 504
  return 500
}

async function omdownRequest(url, options = {}, timeout = OMDOWN_TIMEOUT) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(timeout) })
}

function omdownReadCookies(response) {
  const list = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : [])
  const jar = new Map()
  for (const item of list) {
    const pair = item.split(';')[0]
    const index = pair.indexOf('=')
    if (index > 0) jar.set(pair.slice(0, index), pair.slice(index + 1))
  }
  return [...jar].map(([key, value]) => `${key}=${value}`).join('; ')
}

async function omdownDiscoverAction() {
  const page = await omdownRequest(`${OMDOWN_BASE}/${OMDOWN_LOCALE}`, {
    headers: { 'User-Agent': OMDOWN_UA, Accept: 'text/html,application/xhtml+xml' }
  })
  if (!page.ok) throw omdownFail(`Gagal membuka halaman omdown (HTTP ${page.status}).`, page.status)
  const html = await page.text()
  const chunks = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[A-Za-z0-9_.-]+\.js/g)].map((m) => m[0]))]
  const results = await Promise.all(chunks.map(async (chunk) => {
    try {
      const response = await omdownRequest(OMDOWN_BASE + chunk, { headers: { 'User-Agent': OMDOWN_UA } })
      return response.ok ? await response.text() : ''
    } catch {
      return ''
    }
  }))
  for (const script of results) {
    const match = script.match(/createServerReference\)\("([0-9a-f]{42})"[^)]*resolveMediaAction/)
    if (match) {
      omdownActionId = match[1]
      return omdownActionId
    }
  }
  return null
}

function omdownParseFlight(body) {
  const rows = {}
  let position = 0
  while (position < body.length) {
    if (body[position] === ':') {
      const lineEnd = body.indexOf('\n', position)
      position = lineEnd === -1 ? body.length : lineEnd + 1
      continue
    }
    const row = /^([0-9a-f]+):/.exec(body.slice(position))
    if (!row) break
    const id = row[1]
    const tag = body[position + row[0].length]
    if (tag === 'T') {
      const comma = body.indexOf(',', position + row[0].length)
      const length = parseInt(body.slice(position + row[0].length + 1, comma), 16)
      rows[id] = body.slice(comma + 1, comma + 1 + length)
      position = comma + 1 + length
    } else {
      const lineEnd = body.indexOf('\n', position)
      const end = lineEnd === -1 ? body.length : lineEnd
      rows[id] = body.slice(position + row[0].length, end)
      position = end + 1
    }
  }
  const resultId = Object.keys(rows).find((id) => rows[id].startsWith('{"success"'))
  if (!resultId) return null
  const raw = JSON.parse(rows[resultId])
  const resolve = (value) => {
    if (typeof value === 'string') {
      if (value === '$undefined' || value === '$null') return null
      if (/^\$[0-9a-f]+$/.test(value)) return rows[value.slice(1)] ?? value
      return value
    }
    if (Array.isArray(value)) return value.map(resolve)
    if (value && typeof value === 'object') {
      for (const key of Object.keys(value)) value[key] = resolve(value[key])
      return value
    }
    return value
  }
  return resolve(raw)
}

function omdownAbsoluteUrl(value) {
  if (typeof value !== 'string' || !value) return value
  if (value.startsWith('/')) return OMDOWN_BASE + value
  return value
}

function omdownNormalizeUrls(value) {
  if (Array.isArray(value)) return value.map(omdownNormalizeUrls)
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === 'string' && (key === 'url' || key === 'authorAvatar' || /Url$/.test(key))) {
        value[key] = omdownAbsoluteUrl(child)
      } else {
        value[key] = omdownNormalizeUrls(child)
      }
    }
  }
  return value
}

function omdownExpandArchives(data) {
  const formats = Array.isArray(data.formats) ? data.formats : []
  data.formats = formats
  const slides = Array.isArray(data.slides) ? data.slides : []
  data.slides = slides
  for (const format of formats) {
    format.direct = Boolean(format.downloadUrl && /^https?:\/\//i.test(format.downloadUrl))
  }
  for (const format of formats) {
    if (format.id === 'all-slides' || format.downloadUrl === 'all-slides') {
      format.archive = 'slides'
      format.downloadUrl = null
      format.files = slides
        .map((slide, index) => ({
          url: slide.url || slide.previewUrl || slide.thumbnailUrl,
          type: slide.type || 'image',
          index: slide.index ?? index
        }))
        .filter((file) => file.url)
    } else if (format.id === 'all-playlist' || format.downloadUrl === 'all-playlist') {
      format.archive = 'playlist'
      format.downloadUrl = null
      format.files = formats
        .filter((item) => item !== format && item.kind === 'audio' && /^https?:\/\//i.test(item.downloadUrl || ''))
        .map((item) => ({ url: item.downloadUrl, id: item.id, label: item.label }))
    }
  }
  return data
}

export async function resolveOmdown(input = '') {
  let url = String(input).trim()
  const found = url.match(/https?:\/\/[^\s]+/i)
  if (found) url = found[0]
  else if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`

  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw omdownFail('URL tidak valid.', 400)
  }
  if (!/^https?:$/.test(parsed.protocol)) throw omdownFail('URL harus http/https.', 400)

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await omdownRequest(`${OMDOWN_BASE}/${OMDOWN_LOCALE}`, {
      method: 'POST',
      headers: {
        'User-Agent': OMDOWN_UA,
        'Content-Type': 'text/plain;charset=UTF-8',
        Accept: 'text/x-component',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        'Next-Action': omdownActionId,
        Origin: OMDOWN_BASE,
        Referer: `${OMDOWN_BASE}/${OMDOWN_LOCALE}`
      },
      body: JSON.stringify([url, '', OMDOWN_LOCALE])
    })
    const body = await response.text()
    const actionMissing = response.headers.get('x-nextjs-action-not-found') === '1' || /Server action not found/i.test(body)
    if (actionMissing && attempt === 0) {
      const discovered = await omdownDiscoverAction()
      if (discovered) continue
      throw omdownFail('Server action omdown tidak ditemukan.', 500)
    }
    if (response.status >= 400 && !body.includes('"success"')) {
      throw omdownFail(`Omdown HTTP ${response.status}.`, response.status)
    }
    const flight = omdownParseFlight(body)
    if (!flight) throw omdownFail('Respons omdown tidak dapat dibaca.', 500)
    if (!flight.success) throw omdownFail(flight.error || 'Gagal mengambil media.', omdownStatusFromMessage(flight.error))
    if (!flight.data || (!Array.isArray(flight.data.formats) && !Array.isArray(flight.data.slides))) {
      throw omdownFail('Media tidak ditemukan.', 404)
    }
    const data = omdownExpandArchives(omdownNormalizeUrls(flight.data))
    if (data.formats.length === 0 && data.slides.length === 0) {
      throw omdownFail('Tidak ada format unduhan.', 404)
    }
    return { data, cookie: omdownReadCookies(response) }
  }
  throw omdownFail('Gagal memanggil omdown.', 500)
}

function omdownToAioShape(data, cookie) {
  const videos = []
  const audios = []
  const images = []
  const formats = Array.isArray(data.formats) ? data.formats : []
  const slides = Array.isArray(data.slides) ? data.slides : []

  for (const f of formats) {
    if (!f?.downloadUrl || !/^https?:\/\//i.test(f.downloadUrl)) continue
    const kind = String(f.kind || f.type || '').toLowerCase()
    const label = String(f.label || f.id || '').toLowerCase()
    if (kind === 'audio' || label.includes('mp3') || label.includes('audio')) {
      audios.push({ url: f.downloadUrl, label: f.label || f.id })
    } else if (kind === 'image' || label.includes('image') || label.includes('jpg') || label.includes('png')) {
      images.push({ url: f.downloadUrl, label: f.label || f.id })
    } else {
      videos.push({ url: f.downloadUrl, label: f.label || f.id, quality: f.quality || f.label })
    }
  }
  for (const s of slides) {
    const u = s.url || s.previewUrl || s.thumbnailUrl
    if (u) images.push({ url: u })
  }

  return {
    title: data.title || 'Media',
    author: { name: data.authorName || data.author || data.platform || 'Unknown' },
    platform: data.platform || null,
    videos,
    audios,
    images,
    session: cookie ? { cookie, userAgent: OMDOWN_UA } : null,
    raw: data
  }
}

/**
 * Unified scrape untuk plugin AIO.
 * Prioritas: omdown → aiodl lokal.
 * Return shape: { title, author, videos[], audios[], images[] }
 */
/**
 * Unified scrape untuk plugin AIO / downloader.
 * Prioritas: omdown (lib/omdown.js) → aiodl lokal.
 * Shape: { title, author, videos[], audios[], images[], session }
 */
export async function scrape(input = '') {
  const url = String(input).trim()
  if (!url) throw new Error('URL kosong')

  let lastErr = null

  try {
    const dl = new OmDownloader()
    const info = await dl.resolve(url)
    const shaped = omdownToAio(info)
    if (shaped.videos.length || shaped.audios.length || shaped.images.length) {
      return shaped
    }
  } catch (e) {
    lastErr = e
  }

  try {
    const local = await aiodl(url)
    const videos = []
    const audios = []
    const images = []
    for (const item of local.media || []) {
      if (item.type === 'video') videos.push({ url: item.url })
      else if (item.type === 'audio') audios.push({ url: item.url })
      else if (item.type === 'image') images.push({ url: item.url })
    }
    if (!videos.length && !audios.length && !images.length) {
      throw new Error('Tidak ada media')
    }
    return {
      title: local.title || 'Media',
      author: { name: local.platform || 'Unknown' },
      platform: local.platform,
      videos,
      audios,
      images,
      session: null,
      raw: local
    }
  } catch (e) {
    throw lastErr || e
  }
}


export {
  ytdl,
  Youtube,
  fallbackToMp3Buffer,
  instagramDownloader,
  scrapePinterest,
  aiodl,
  detectPlatform,
  handleSavefbs
}
