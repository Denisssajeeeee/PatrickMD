/* * Name : To MP3
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { downloadMediaMessage } from '@rexxhayanasi/elaina-baileys'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const TMP_DIR = path.join(process.cwd(), 'temp')
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true })

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', args)
    let stderr = ''
    ff.stderr.on('data', d => stderr += d.toString())
    ff.on('error', reject)
    ff.on('close', code => {
      if (code === 0) resolve(stderr)
      else reject(new Error('FFmpeg gagal: ' + stderr.split('\n').filter(l => l.trim()).slice(-2).join(' | ')))
    })
  })
}

function detectExtension(mtype, mimetype) {
  const mt = (mimetype || '').toLowerCase()
  if (mtype === 'videoMessage') return 'mp4'
  if (mtype === 'audioMessage') {
    if (mt.includes('ogg')) return 'ogg'
    if (mt.includes('mpeg') || mt.includes('mp3')) return 'mp3'
    if (mt.includes('mp4') || mt.includes('m4a')) return 'm4a'
    if (mt.includes('wav')) return 'wav'
    if (mt.includes('opus')) return 'opus'
    if (mt.includes('aac')) return 'aac'
    return 'mp3'
  }
  if (mtype === 'documentMessage') {
    if (mt.includes('mp4')) return 'mp4'
    if (mt.includes('mpeg')) return 'mp3'
    if (mt.includes('m4a')) return 'm4a'
    if (mt.includes('wav')) return 'wav'
    if (mt.includes('webm')) return 'webm'
    if (mt.includes('mkv')) return 'mkv'
    return 'bin'
  }
  return 'bin'
}

const MEDIA_TYPES = ['videoMessage', 'audioMessage', 'documentMessage']

export default {
  command: ['tomp3', 'toaudio', 'toaudio', 'tomusic'],
  category: 'convert',
  execute: async (denn, m, { prefix, command }) => {
    const q = m.quoted ? m.quoted : m
    const mtype = q.mtype || m.mtype
    const mimetype = (q.msg || q).mimetype || ''

    if (!MEDIA_TYPES.includes(mtype)) {
      return sendFakeQuoted(denn, m,
        `🎵 *TO MP3 (AUDIO CONVERTER)*\n\nKonversi video / voice note / audio / dokumen menjadi MP3.\n\n📌 *Cara pakai:*\n1. Reply media dengan \`${prefix}${command}\`\n2. Atau kirim video dengan caption \`${prefix}${command}\`\n\n📝 *Support:*\n• Video MP4/MKV/WebM\n• Voice Note (OGG/Opus)\n• Audio (MP3/M4A/WAV/AAC)\n• Dokumen audio\n\n⚠️ _Jika video tidak memiliki track audio, konversi akan gagal._`,
        { title: 'To MP3', body: 'Konversi ke audio MP3' }
      )
    }

    await sendFakeQuoted(denn, m, '⏳ Mengonversi ke audio MP3...', {
      title: 'To MP3', body: 'Sedang memproses'
    })

    const ext = detectExtension(mtype, mimetype)
    const tmpIn = path.join(TMP_DIR, `tomp3_in_${Date.now()}.${ext}`)
    const tmpOut = path.join(TMP_DIR, `tomp3_out_${Date.now()}.mp3`)

    try {
      const buffer = await downloadMediaMessage(
        q, 'buffer', {},
        {
          logger: { info: () => {}, error: () => {}, warn: () => {}, debug: () => {}, trace: () => {}, fatal: () => {} },
          reuploadRequest: denn.updateMediaMessage
        }
      )
      if (!buffer || buffer.length === 0) {
        throw new Error('Gagal mengunduh media dari pesan.')
      }

      fs.writeFileSync(tmpIn, buffer)

      await runFfmpeg([
        '-y',
        '-i', tmpIn,
        '-vn',
        '-acodec', 'libmp3lame',
        '-b:a', '192k',
        '-ar', '44100',
        '-ac', '2',
        tmpOut
      ])

      if (!fs.existsSync(tmpOut)) {
        throw new Error('File MP3 hasil konversi tidak ditemukan.')
      }

      const outBuffer = fs.readFileSync(tmpOut)
      if (outBuffer.length < 100) {
        throw new Error('File audio hasil konversi kosong.')
      }

      const seconds = q.msg?.seconds || 0

      await denn.sendMessage(m.chat, {
        audio: outBuffer,
        mimetype: 'audio/mpeg',
        ptt: false,
        ...(seconds > 0 ? { seconds } : {}),
        fileName: `convert_${Date.now()}.mp3`
      }, { quoted: m })

      await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})

    } catch (err) {
      await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
      await sendFakeQuoted(denn, m,
        '❌ Gagal konversi ke MP3\n\n_' + err.message + '_\n\n_Tip: Pastikan media memiliki track audio (bukan video bisu)._',
        { title: 'To MP3', body: 'Error' }
      )
    } finally {
      if (fs.existsSync(tmpIn)) try { fs.unlinkSync(tmpIn) } catch (_) {}
      if (fs.existsSync(tmpOut)) try { fs.unlinkSync(tmpOut) } catch (_) {}
    }
  }
}