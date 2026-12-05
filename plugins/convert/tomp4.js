/* * Name : To MP4 (Sticker → Video)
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

function detectKind(mtype, mimetype) {
  if (mtype === 'stickerMessage') return 'sticker'
  if (mtype === 'imageMessage') return 'image'
  if (mtype === 'audioMessage') return 'audio'
  if (mtype === 'documentMessage' && mimetype?.includes('gif')) return 'gif'
  return 'unknown'
}

const SUPPORTED = ['stickerMessage', 'imageMessage', 'audioMessage']

export default {
  command: ['tomp4', 'tovid', 'tovideo', 'tomp4video'],
  category: 'convert',
  execute: async (denn, m, { prefix, command, text }) => {
    const q = m.quoted ? m.quoted : m
    const mtype = q.mtype || m.mtype
    const mimetype = (q.msg || q).mimetype || ''
    const kind = detectKind(mtype, mimetype)

    if (!SUPPORTED.includes(mtype) && kind !== 'gif') {
      return sendFakeQuoted(denn, m,
        `🎬 *TO MP4 (STICKER → VIDEO)*\n\nKonversi stiker / gambar / audio / gif menjadi video MP4.\n\n📌 *Cara pakai:*\nReply media dengan \`${prefix}${command} [durasi]\`\n\n📝 *Contoh:*\n\`${prefix}${command}\` → durasi default\n\`${prefix}${command} 5\` → durasi 5 detik\n\`${prefix}${command} 10\` → durasi 10 detik\n\n📦 *Support:*\n• Stiker animasi (WebP)\n• Stiker statis\n• Gambar (JPG/PNG)\n• Audio/VN (jadi video dengan visual waveform)\n• GIF\n\n⚠️ _Durasi maksimal 30 detik._`,
        { title: 'To MP4', body: 'Konversi ke video MP4' }
      )
    }

    const durationArg = (text || '').replace(/[^0-9]/g, '')
    const defaultDuration = kind === 'sticker' ? 5 : kind === 'audio' ? 10 : 3
    const duration = Math.max(1, Math.min(30, parseInt(durationArg) || defaultDuration))

    await sendFakeQuoted(denn, m, `⏳ Mengonversi ke video MP4 (${duration} detik)...`, {
      title: 'To MP4', body: 'Sedang memproses'
    })

    const extIn = kind === 'sticker' ? 'webp' : kind === 'image' ? 'jpg' : kind === 'audio' ? 'ogg' : 'gif'
    const tmpIn = path.join(TMP_DIR, `tomp4_in_${Date.now()}.${extIn}`)
    const tmpOut = path.join(TMP_DIR, `tomp4_out_${Date.now()}.mp4`)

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

      const vf = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white'

      let args

      if (kind === 'image') {
        args = [
          '-y',
          '-loop', '1',
          '-i', tmpIn,
          '-t', String(duration),
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-vf', vf,
          '-movflags', '+faststart',
          '-an',
          tmpOut
        ]
      } else if (kind === 'audio') {
        args = [
          '-y',
          '-f', 'lavfi',
          '-i', 'color=c=black:s=512x512:d=' + duration,
          '-i', tmpIn,
          '-shortest',
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '128k',
          '-vf', 'drawtext=text=\'🎵 Audio\':fontcolor=white:fontsize=48:x=(w-text_w)/2:y=(h-text_h)/2',
          '-movflags', '+faststart',
          tmpOut
        ]
      } else {
        args = [
          '-y',
          '-stream_loop', '-1',
          '-i', tmpIn,
          '-t', String(duration),
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-vf', vf + ',fps=30',
          '-movflags', '+faststart',
          '-an',
          tmpOut
        ]
      }

      await runFfmpeg(args)

      if (!fs.existsSync(tmpOut)) {
        throw new Error('File MP4 hasil konversi tidak ditemukan.')
      }

      const outBuffer = fs.readFileSync(tmpOut)
      if (outBuffer.length < 100) {
        throw new Error('File video hasil konversi kosong.')
      }

      await denn.sendMessage(m.chat, {
        video: outBuffer,
        mimetype: 'video/mp4',
        fileName: `convert_${Date.now()}.mp4`,
        caption: `✅ *Berhasil dikonversi ke video MP4*\n\n📦 Tipe: ${kind}\n⏱️ Durasi: ${duration} detik`
      }, { quoted: m })

      await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})

    } catch (err) {
      await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
      await sendFakeQuoted(denn, m,
        '❌ Gagal konversi ke MP4\n\n_' + err.message + '_',
        { title: 'To MP4', body: 'Error' }
      )
    } finally {
      if (fs.existsSync(tmpIn)) try { fs.unlinkSync(tmpIn) } catch (_) {}
      if (fs.existsSync(tmpOut)) try { fs.unlinkSync(tmpOut) } catch (_) {}
    }
  }
}