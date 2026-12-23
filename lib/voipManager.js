import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import * as voip from '@rexxhayanasi/elaina-baileys/voip'

const {
  createCallManager,
  createAudioPlayer,
  createAudioResource,
  createVideoPlayer,
  createVideoResource,
  VideoStreamType,
  CallStatus,
  entersState,
  StreamType
} = voip

let manager = null
let audioPlayer = null
let busy = false

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function getVoipManager(sock) {
  if (!manager) {
    manager = createCallManager(sock)
    manager.on('error', (err) => {
      try { console.error('[VoIP]', err?.message || err) } catch (_) {}
    })
  }
  return manager
}

export function getAudioPlayer() {
  if (!audioPlayer) {
    audioPlayer = createAudioPlayer({ behaviors: { noSubscriber: 'pause' } })
  }
  return audioPlayer
}

export function isPlayCallBusy() {
  return busy
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', args)
    let stderr = ''
    ff.stderr.on('data', (d) => { stderr = (stderr + d.toString()).slice(-2000) })
    ff.on('error', reject)
    ff.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exit ${code}: ${stderr.trim()}`))
    })
  })
}

function probeDimensions(file) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-of', 'csv=p=0',
      file
    ])
    let out = ''
    ff.stdout.on('data', (d) => { out += d.toString() })
    ff.on('error', reject)
    ff.on('close', (code) => {
      if (code !== 0) return reject(new Error('ffprobe gagal'))
      const [w, h] = out.trim().split(',').map(Number)
      if (!w || !h) return reject(new Error('dimensi kosong'))
      resolve({ width: w, height: h })
    })
  })
}

function waitResourceReady(resource, ms = 25000) {
  if (!resource) return Promise.reject(new Error('Resource kosong'))
  return new Promise((resolve, reject) => {
    const t0 = Date.now()
    const tick = () => {
      if (resource.error) return reject(resource.error)
      if (resource.readable === true || resource.ended === true || resource.ready === true) return resolve()
      if (resource.readable === undefined && resource.ready === undefined && Date.now() - t0 > 1200) return resolve()
      if (Date.now() - t0 > ms) return reject(new Error('Media belum siap (buffer timeout)'))
      setTimeout(tick, 100)
    }
    tick()
  })
}

function waitPlaybackEnd(player, resource, maxMs = 10 * 60 * 1000) {
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      try { player.off('stateChange', onState) } catch (_) {}
      clearInterval(iv)
      clearTimeout(to)
      resolve()
    }
    const isIdle = (s) => {
      if (s === 'idle' || s === 'Idle' || s === 0) return true
      if (s && typeof s === 'object') {
        const st = s.status ?? s.state
        return st === 'idle' || st === 'Idle' || st === 0 || String(st).toLowerCase() === 'idle'
      }
      return String(s).toLowerCase() === 'idle'
    }
    const onState = (_oldS, newS) => { if (isIdle(newS)) finish() }
    player.on('stateChange', onState)
    const iv = setInterval(() => {
      try {
        if (resource?.error) return finish()
        if (resource?.ended && (isIdle(player.state) || player.playable === 0)) return finish()
        if (player.state && isIdle(player.state)) finish()
      } catch (_) { finish() }
    }, 400)
    const to = setTimeout(finish, maxMs)
  })
}

function unsubSafe(u) {
  try {
    if (typeof u === 'function') u()
    else if (u && typeof u.unsubscribe === 'function') u.unsubscribe()
  } catch (_) {}
}

export async function playCallAudio(sock, opts) {
  const { target, isGroup = false, audioPath, timeoutMs = 60000 } = opts
  if (!target) throw new Error('Target panggilan kosong')
  if (!audioPath) throw new Error('Path audio kosong')
  if (busy) throw new Error('Sedang ada playcall aktif')

  busy = true
  const cm = getVoipManager(sock)
  const ap = getAudioPlayer()
  let call = null
  let unsub = null

  try {
    try { ap.stop() } catch (_) {}
    const resource = createAudioResource(audioPath, {
      inputType: StreamType.Arbitrary,
      inlineVolume: true
    })
    if (resource.volume) try { resource.volume.setVolume(1) } catch (_) {}

    const bufferPromise = waitResourceReady(resource, 25000).catch((e) => {
      throw new Error('Gagal decode audio: ' + (e.message || e))
    })

    call = isGroup
      ? await cm.placeGroupCall(target, { video: false })
      : await cm.place(target, { video: false })

    await entersState(call, CallStatus.Active, timeoutMs)
    await sleep(1500)
    if (call.status === CallStatus.Ended) throw new Error('Panggilan langsung berakhir')
    await bufferPromise
    if (call.status === CallStatus.Ended) throw new Error('Panggilan putus sebelum audio siap')

    unsub = call.subscribe(ap)
    await sleep(500)
    ap.play(resource)
    await sleep(800)
    if (call.status === CallStatus.Ended) throw new Error('Panggilan putus saat mulai putar')

    await waitPlaybackEnd(ap, resource)
    await sleep(500)
    try { if (call.status !== CallStatus.Ended) await call.hangup() } catch (_) {}
    return { ok: true, callId: call.id }
  } catch (e) {
    try { if (call && call.status !== CallStatus.Ended) await call.hangup() } catch (_) {}
    throw e
  } finally {
    try { unsubSafe(unsub) } catch (_) {}
    try { ap.stop() } catch (_) {}
    busy = false
  }
}

export async function playCallVideo(sock, opts) {
  const { target, isGroup = false, videoPath, timeoutMs = 60000 } = opts
  if (!target) throw new Error('Target panggilan kosong')
  if (!videoPath) throw new Error('Path video kosong')
  if (busy) throw new Error('Sedang ada playcall aktif')

  busy = true
  const cm = getVoipManager(sock)
  const ap = getAudioPlayer()
  let vp = null
  let call = null
  let unsubV = null
  let unsubA = null

  const tmpDir = path.join(process.cwd(), 'temp', 'voip')
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true })
  const base = `vc_${Date.now()}_${Math.floor(Math.random() * 9999)}`
  const cleanMp4 = path.join(tmpDir, `${base}_clean.mp4`)
  const audioPath = path.join(tmpDir, `${base}.mp3`)

  try {
    try { ap.stop() } catch (_) {}

    console.log('[VoIP] VideoCall: probe dimensions...')
    let width = 640
    let height = 360
    try {
      const d = await probeDimensions(videoPath)
      width = Math.floor(d.width / 2) * 2
      height = Math.floor(d.height / 2) * 2
      console.log('[VoIP] Source:', d.width, 'x', d.height, '→ even:', width, 'x', height)
    } catch (e) {
      console.log('[VoIP] ffprobe gagal, pakai default 640x360:', e.message)
    }

    const MAX_W = 640
    let outW = width
    let outH = height
    if (outW > MAX_W) {
      outH = Math.floor((outH * MAX_W / outW) / 2) * 2
      outW = MAX_W
    }
    if (outW % 2 !== 0) outW -= 1
    if (outH % 2 !== 0) outH -= 1
    if (outW <= 0) outW = 640
    if (outH <= 0) outH = 360
    console.log('[VoIP] Target dims:', outW, 'x', outH)

    console.log('[VoIP] Transcode clean MP4...')
    await runFfmpeg([
      '-y',
      '-i', videoPath,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-profile:v', 'baseline',
      '-level', '3.1',
      '-pix_fmt', 'yuv420p',
      '-vf', `scale=${outW}:${outH}`,
      '-r', '20',
      '-g', '20',
      '-bf', '0',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      cleanMp4
    ])

    const verify = await probeDimensions(cleanMp4).catch(() => null)
    console.log('[VoIP] Clean MP4:', verify ? `${verify.width}x${verify.height}` : 'probe gagal', fs.statSync(cleanMp4).size, 'B')

    console.log('[VoIP] Extract audio...')
    await runFfmpeg([
      '-y',
      '-i', cleanMp4,
      '-vn',
      '-c:a', 'libmp3lame',
      '-b:a', '128k',
      audioPath
    ])

    console.log('[VoIP] Place video call...')
    call = isGroup
      ? await cm.placeGroupCall(target, { video: true })
      : await cm.place(target, { video: true })

    await entersState(call, CallStatus.Active, timeoutMs)
    await sleep(1500)
    console.log('[VoIP] Call active')
    if (call.status === CallStatus.Ended) throw new Error('Panggilan langsung berakhir')

    // Try VideoPlayer creation — with explicit dims
    const vpModes = [
      () => createVideoPlayer({ behaviors: { noSubscriber: 'pause' }, width: outW, height: outH }),
      () => createVideoPlayer({ width: outW, height: outH }),
      () => createVideoPlayer({ behaviors: { noSubscriber: 'pause' } }),
      () => createVideoPlayer()
    ]
    for (let i = 0; i < vpModes.length; i++) {
      try {
        vp = vpModes[i]()
        console.log('[VoIP] VideoPlayer dibuat via mode', i)
        break
      } catch (e) {
        console.log('[VoIP] VideoPlayer mode', i, 'err:', e.message)
      }
    }
    if (!vp) throw new Error('Semua mode VideoPlayer gagal')

    // Try VideoResource creation — with explicit dims + different stream types
    const vrModes = [
      () => createVideoResource(cleanMp4, { inputType: VideoStreamType.Arbitrary, width: outW, height: outH, inlineVolume: true }),
      () => createVideoResource(cleanMp4, { width: outW, height: outH, inlineVolume: true }),
      () => createVideoResource(cleanMp4, { inputType: VideoStreamType.Arbitrary, inlineVolume: true }),
      () => createVideoResource(cleanMp4, { inlineVolume: true }),
      () => createVideoResource(cleanMp4, { inputType: VideoStreamType.H264, width: outW, height: outH, inlineVolume: true }),
      () => createVideoResource(cleanMp4, { inputType: VideoStreamType.Raw, width: outW, height: outH, inlineVolume: true })
    ]
    let videoResource = null
    let usedMode = -1
    for (let i = 0; i < vrModes.length; i++) {
      try {
        videoResource = vrModes[i]()
        usedMode = i
        console.log('[VoIP] VideoResource dibuat via mode', i)
        break
      } catch (e) {
        console.log('[VoIP] VideoResource mode', i, 'err:', e.message)
      }
    }
    if (!videoResource) throw new Error('Semua mode VideoResource gagal')

    if (videoResource.volume) try { videoResource.volume.setVolume(1) } catch (_) {}

    const audioResource = createAudioResource(audioPath, {
      inputType: StreamType.Arbitrary,
      inlineVolume: true
    })
    if (audioResource.volume) try { audioResource.volume.setVolume(1) } catch (_) {}

    try { unsubV = call.subscribe(vp); console.log('[VoIP] subscribe video OK') } catch (e) { console.log('[VoIP] sub video err:', e.message) }
    try { unsubA = call.subscribe(ap); console.log('[VoIP] subscribe audio OK') } catch (e) { console.log('[VoIP] sub audio err:', e.message) }
    await sleep(500)

    console.log('[VoIP] Play video (mode', usedMode + ')...')
    try {
      vp.play(videoResource)
    } catch (e) {
      console.log('[VoIP] vp.play err:', e.message)
      throw e
    }

    console.log('[VoIP] Play audio...')
    try { ap.play(audioResource) } catch (e) { console.log('[VoIP] ap.play err:', e.message) }

    await sleep(1000)
    if (call.status === CallStatus.Ended) throw new Error('Panggilan putus saat mulai putar')

    await waitPlaybackEnd(vp, videoResource)
    await sleep(500)
    try { if (call.status !== CallStatus.Ended) await call.hangup() } catch (_) {}

    return { ok: true, callId: call.id, mode: usedMode }
  } catch (e) {
    try { if (call && call.status !== CallStatus.Ended) await call.hangup() } catch (_) {}
    throw e
  } finally {
    try { unsubSafe(unsubV) } catch (_) {}
    try { unsubSafe(unsubA) } catch (_) {}
    try { if (vp) vp.stop() } catch (_) {}
    try { ap.stop() } catch (_) {}
    try { if (fs.existsSync(cleanMp4)) fs.unlinkSync(cleanMp4) } catch (_) {}
    try { if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath) } catch (_) {}
    busy = false
  }
}

export default {
  getVoipManager,
  getAudioPlayer,
  isPlayCallBusy,
  playCallAudio,
  playCallVideo
}