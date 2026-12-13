import axios from 'axios'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { generateWAMessageFromContent, generateMessageIDV2 } from '@rexxhayanasi/elaina-baileys'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const T_THUMB = 8000
const FFMPEG_TIMEOUT_MS = 8000
const THUMB_CACHE_TTL_MS = 60 * 60 * 1000
const THUMB_CACHE_MAX = 32
const SHARP_MAX_BYTES = 28 * 1024
const FFMPEG_MAX_BYTES = 32 * 1024
const DEFAULT_THUMB_SIZE = 300

const thumbCache = new Map()
const thumbInFlight = new Map()

let sharpLoaderPromise = null
async function getSharp() {
    if (!sharpLoaderPromise) {
        sharpLoaderPromise = import('sharp')
            .then((mod) => mod?.default || mod || null)
            .catch(() => null)
    }
    return sharpLoaderPromise
}

function isValidHttpUrl(url) {
    return typeof url === 'string' && /^https?:\/\//i.test(url.trim())
}

function normalizeHttpUrl(url, fallback) {
    if (isValidHttpUrl(url)) return url.trim()
    if (isValidHttpUrl(fallback)) return fallback.trim()
    return null
}

function extractFirstUrl(text) {
    if (typeof text !== 'string' || !text) return null
    const match = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i)
    return match ? match[0] : null
}

function isSupportedImageMagic(buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 100) return false
    if (buf[0] === 0xFF && buf[1] === 0xD8) return true
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return true
    if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return true
    return false
}

async function compressWithSharp(buffer, size = DEFAULT_THUMB_SIZE) {
    const sharp = await getSharp()
    if (!sharp) return null
    const targetSizes = size > 200 ? [size, 200] : [size]
    const qualities = [72, 58, 45]
    for (const dim of targetSizes) {
        for (const quality of qualities) {
            try {
                const out = await sharp(buffer)
                    .resize(dim, dim, { fit: 'cover' })
                    .jpeg({ quality, mozjpeg: true })
                    .toBuffer()
                if (Buffer.isBuffer(out) && out.length >= 100 && out.length <= SHARP_MAX_BYTES && out[0] === 0xFF && out[1] === 0xD8) {
                    return out
                }
            } catch (_) {
                return null
            }
        }
    }
    return null
}

function compressWithFfmpeg(buffer, size = DEFAULT_THUMB_SIZE) {
    return new Promise((resolve) => {
        const tmpDir = path.join(process.cwd(), 'temp')
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true })
        const uid = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
        const tmpIn = path.join(tmpDir, `thumb_in_${uid}.img`)
        const tmpOut = path.join(tmpDir, `thumb_out_${uid}.jpg`)
        try { fs.writeFileSync(tmpIn, buffer) } catch { return resolve(null) }

        let settled = false
        const cleanupFiles = () => {
            try { if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn) } catch {}
            try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut) } catch {}
        }

        const ff = spawn('ffmpeg', [
            '-y', '-i', tmpIn,
            '-vf', `crop='min(iw,ih)':'min(iw,ih)',scale=${size}:${size}:flags=lanczos`,
            '-q:v', '7', '-frames:v', '1', '-f', 'mjpeg', tmpOut
        ])

        const killTimer = setTimeout(() => {
            if (settled) return
            settled = true
            try { ff.kill('SIGKILL') } catch {}
            cleanupFiles()
            resolve(null)
        }, FFMPEG_TIMEOUT_MS)
        killTimer.unref?.()

        ff.on('close', (code) => {
            if (settled) return
            settled = true
            clearTimeout(killTimer)
            try { if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn) } catch {}
            if (code !== 0) {
                try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut) } catch {}
                return resolve(null)
            }
            try {
                const out = fs.readFileSync(tmpOut)
                fs.unlinkSync(tmpOut)
                if (out.length < 100 || out.length > FFMPEG_MAX_BYTES) return resolve(null)
                if (out[0] !== 0xFF || out[1] !== 0xD8) return resolve(null)
                resolve(out)
            } catch {
                resolve(null)
            }
        })

        ff.on('error', () => {
            if (settled) return
            settled = true
            clearTimeout(killTimer)
            cleanupFiles()
            resolve(null)
        })
    })
}

async function makeSquareThumb(buffer, size = DEFAULT_THUMB_SIZE) {
    const viaSharp = await compressWithSharp(buffer, size)
    if (viaSharp) return viaSharp

    const viaFfmpeg = await compressWithFfmpeg(buffer, size)
    if (viaFfmpeg) return viaFfmpeg

    if (Buffer.isBuffer(buffer) && buffer.length <= FFMPEG_MAX_BYTES && buffer[0] === 0xFF && buffer[1] === 0xD8) {
        return buffer
    }
    return null
}

/**
 * Downloads, compresses (<=28 KB JPEG), and caches a thumbnail Buffer in RAM.
 */
export async function getSafeThumbnailBuffer(url, size = DEFAULT_THUMB_SIZE) {
    const targetUrl = normalizeHttpUrl(url, global.thumbnail)
    if (!targetUrl) return null

    const cacheKey = `${targetUrl}#${size}`
    const cached = thumbCache.get(cacheKey)
    if (cached && (Date.now() - cached.ts) < THUMB_CACHE_TTL_MS) {
        return cached.buffer
    }
    if (cached) thumbCache.delete(cacheKey)

    const existingPromise = thumbInFlight.get(cacheKey)
    if (existingPromise) return existingPromise

    const job = (async () => {
        try {
            const res = await axios.get(targetUrl, {
                responseType: 'arraybuffer',
                timeout: T_THUMB,
                maxContentLength: 5 * 1024 * 1024,
                headers: { 'User-Agent': UA }
            })
            const buf = Buffer.from(res.data || [])
            if (!isSupportedImageMagic(buf)) return null

            const processed = await makeSquareThumb(buf, size)
            if (processed) {
                if (thumbCache.size >= THUMB_CACHE_MAX) {
                    const oldestKey = thumbCache.keys().next().value
                    thumbCache.delete(oldestKey)
                }
                thumbCache.set(cacheKey, { buffer: processed, ts: Date.now() })
            }
            return processed
        } catch (_) {
            return null
        } finally {
            thumbInFlight.delete(cacheKey)
        }
    })()

    thumbInFlight.set(cacheKey, job)
    return job
}

function resolveMatchedUrl(sourceUrl, text) {
    const textUrl = extractFirstUrl(text)
    if (isValidHttpUrl(sourceUrl)) return sourceUrl.trim()
    if (textUrl) return textUrl
    if (isValidHttpUrl(global.linkPreviewUrl)) return global.linkPreviewUrl.trim()
    if (isValidHttpUrl(global.saweriaUrl)) return global.saweriaUrl.trim()
    return 'https://whatsapp.com'
}

/**
 * Builds a native extendedTextMessage linkPreview object so rich preview cards
 * render reliably on both WhatsApp Business and WhatsApp Regular.
 */
export async function buildExtendedLinkPreview({
    title,
    body,
    thumbnailUrl,
    sourceUrl,
    text
} = {}) {
    const cleanTitle = String(title || global.namabot || 'Patrick MD').trim().slice(0, 80)
    const cleanBody = String(body || 'Sistem Keamanan Bot').trim().slice(0, 120)
    const matchedUrl = resolveMatchedUrl(sourceUrl, text)
    const validThumbUrl = normalizeHttpUrl(thumbnailUrl, global.thumbnail)
    const thumbBuffer = validThumbUrl ? await getSafeThumbnailBuffer(validThumbUrl, DEFAULT_THUMB_SIZE) : null

    const linkPreview = {
        'matched-text': matchedUrl,
        title: cleanTitle,
        description: cleanBody,
        previewType: 0
    }
    if (thumbBuffer) {
        linkPreview.jpegThumbnail = thumbBuffer
    }
    return linkPreview
}

/**
 * Relays an extendedTextMessage with matchedText, title, description, previewType,
 * inviteLinkGroupTypeV2, jpegThumbnail, and optional quoted/mentions without plain-text fallback.
 */
export async function sendExtendedLinkPreview(denn, jid, text, options = {}) {
    const textStr = String(text || '').trim()
    if (!textStr) return null

    const matchedUrl = resolveMatchedUrl(options.sourceUrl, textStr)
    const finalText = textStr.includes(matchedUrl) ? textStr : `${matchedUrl}\n\n${textStr}`
    const cleanTitle = String(options.title || global.namabot || 'Patrick MD').trim().slice(0, 80)
    const cleanBody = String(options.body || 'Sistem Keamanan Bot').trim().slice(0, 120)
    const validThumbUrl = normalizeHttpUrl(options.thumbnailUrl, global.thumbnail)
    const thumbBuffer = validThumbUrl ? await getSafeThumbnailBuffer(validThumbUrl, DEFAULT_THUMB_SIZE) : null

    const extendedTextMessage = {
        text: finalText,
        matchedText: matchedUrl,
        description: cleanBody,
        title: cleanTitle,
        previewType: 0,
        inviteLinkGroupTypeV2: 0
    }
    if (thumbBuffer) {
        extendedTextMessage.jpegThumbnail = thumbBuffer
    }
    if (Array.isArray(options.mentions) && options.mentions.length > 0) {
        extendedTextMessage.contextInfo = {
            mentionedJid: options.mentions
        }
    }

    const userJid = denn.user?.id || denn.user?.lid || ''
    const waMsg = generateWAMessageFromContent(
        jid,
        {
            messageContextInfo: {
                messageSecret: crypto.randomBytes(32)
            },
            extendedTextMessage
        },
        {
            userJid,
            messageId: generateMessageIDV2(userJid),
            ...(options.quoted ? { quoted: options.quoted } : {})
        }
    )

    await denn.relayMessage(jid, waMsg.message, {
        messageId: waMsg.key.id
    })
    return waMsg
}

export function generateFakeStanzaId() {
    return `3EB0${crypto.randomBytes(8).toString('hex').toUpperCase()}`
}

export async function sendFakeQuoted(denn, m, text, options = {}) {
    const textStr = String(text || '').trim()
    if (!textStr && !options.image && !options.video && !options.sticker) {
        return null
    }

    const targets = []
    if (m?.chat) targets.push(m.chat)
    if (m?.chatAlt && m.chatAlt !== m.chat) targets.push(m.chatAlt)
    if (m && !m.isGroup) {
        if (m.sender && !targets.includes(m.sender)) targets.push(m.sender)
        if (m.senderAlt && !targets.includes(m.senderAlt)) targets.push(m.senderAlt)
    }
    if (targets.length === 0) return null

    // Always isolate fake-quoted context to status@broadcast so generateWAMessageFromContent preserves contextInfo.remoteJid.
    const fakeQuoted = {
        key: {
            fromMe: false,
            participant: '0@s.whatsapp.net',
            remoteJid: 'status@broadcast',
            id: generateFakeStanzaId()
        },
        message: {
            conversation: String(options.title || global.namabot || 'System PatrickMD').trim()
        }
    }

    return await sendExtendedLinkPreview(denn, targets[0], textStr, {
        ...options,
        quoted: fakeQuoted
    })
}
