import axios from 'axios'
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const T_THUMB = 8000

function makeSquareThumb(buffer, size = 300) {
    return new Promise((resolve) => {
        const tmpDir = path.join(process.cwd(), 'temp')
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true })
        const tmpIn = path.join(tmpDir, `thumb_in_${Date.now()}.jpg`)
        const tmpOut = path.join(tmpDir, `thumb_out_${Date.now()}.jpg`)
        try { fs.writeFileSync(tmpIn, buffer) } catch { return resolve(buffer) }

        const ff = spawn('ffmpeg', [
            '-y', '-i', tmpIn,
            '-vf', `crop='min(iw,ih)':'min(iw,ih)',scale=${size}:${size}:flags=lanczos`,
            '-q:v', '5', '-frames:v', '1', tmpOut
        ])

        ff.on('close', (code) => {
            try { fs.unlinkSync(tmpIn) } catch {}
            if (code !== 0) {
                try { fs.unlinkSync(tmpOut) } catch {}
                return resolve(buffer)
            }
            try {
                const out = fs.readFileSync(tmpOut)
                fs.unlinkSync(tmpOut)
                if (out.length < 100 || out.length > 150 * 1024) return resolve(buffer)
                resolve(out)
            } catch { resolve(buffer) }
        })

        ff.on('error', () => {
            try { fs.unlinkSync(tmpIn) } catch {}
            resolve(buffer)
        })
    })
}

async function fetchThumbnail(url) {
    const targetUrl = url || global.thumbnail
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) return null

    try {
        const res = await axios.get(targetUrl, {
            responseType: 'arraybuffer',
            timeout: T_THUMB,
            maxContentLength: 5 * 1024 * 1024,
            headers: { 'User-Agent': UA }
        })
        const buf = Buffer.from(res.data || [])
        if (buf.length < 100) return null

        let isImage = false
        if (buf[0] === 0xFF && buf[1] === 0xD8) isImage = true
        if (buf[0] === 0x89 && buf[1] === 0x50) isImage = true
        if (buf.slice(0, 4).toString('ascii') === 'RIFF') isImage = true

        if (isImage) return await makeSquareThumb(buf)
        return null
    } catch (_) {
        return null
    }
}

export async function sendFakeQuoted(denn, m, text, options = {}) {
    const textStr = String(text || '').trim()
    if (!textStr && !options.image && !options.video && !options.sticker) {
        return null
    }

    const targets = []
    if (m?.chat) targets.push(m.chat)
    if (m?.chatAlt && m.chatAlt !== m.chat) targets.push(m.chatAlt)

    const thumbBuffer = await fetchThumbnail(global.thumbnail)

    const fakeQuoted = {
        key: {
            fromMe: false,
            participant: '0@s.whatsapp.net',
            remoteJid: targets[0] || 'status@broadcast',
            id: '3EB0C767D097BB6F5E9A'
        },
        message: {
            conversation: options.title || 'System PatrickMD'
        }
    }

    const msgContent = {
        text: textStr,
        mentions: options.mentions || [],
        contextInfo: {
            externalAdReply: {
                title: options.title || 'Patrick MD',
                body: options.body || 'Sistem Keamanan Bot',
                mediaType: 1,
                renderLargerThumbnail: false,
                sourceUrl: 'https://whatsapp.com'
            }
        }
    }
    if (thumbBuffer) msgContent.contextInfo.externalAdReply.thumbnail = thumbBuffer

    let lastErr
    for (const jid of targets) {
        try {
            return await denn.sendMessage(jid, msgContent, { quoted: fakeQuoted })
        } catch (e1) {
            lastErr = e1
            try {
                return await denn.sendMessage(jid, msgContent)
            } catch (e2) {
                lastErr = e2
                try {
                    return await denn.sendMessage(jid, {
                        text: textStr,
                        mentions: options.mentions || []
                    })
                } catch (e3) {
                    lastErr = e3
                }
            }
        }
    }
    if (lastErr) throw lastErr
    return null
}
