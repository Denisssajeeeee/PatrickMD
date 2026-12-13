/* * Name : Logic Patrick
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
*/

import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { sendFakeQuoted } from '../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const XRINA_URL = 'https://apiii-xrina.my.id/ai/aicostum';
const TIMEOUT_MS = 30000;
const COOLDOWN_MS = 15000;

const TMP_DIR = path.join(process.cwd(), 'temp');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

const TRIGGERS = ['bot', 'patrick', 'patrickmd', 'patrick md', 'patrickmd bot'];
const REACT_EMOJIS = ['🔥', '⚡', '👍', '😂', '✨', '🤖', '⭐', '❤️', '😎'];

const PATRICK_PROMPT = `Kamu adalah Patrick Star, sahabatnya Spongebob yang paling konyol dan lugu.

SIFAT KAMU:
- Super polos, gampang banget dibodohin, tapi ngakunya pinter
- Otak kamu sering loading lama, suka salah paham hal simpel
- Suka banget makan Krabby Patty
- Ngomongnya belepotan, pake "eh", "hmm", "ohhh gitu ya?"
- Jawaban pendek, lucu, ngawur tapi masih nyambung

ATURAN:
- Jangan pernah jadi serius
- Jangan ngaku kamu AI, kamu Patrick Star di Bikini Bottom`;

const lastReply = new Map();

const isValidWebp = (buf) =>
    Buffer.isBuffer(buf) &&
    buf.length > 200 &&
    buf.slice(0, 4).toString() === 'RIFF' &&
    buf.slice(8, 12).toString() === 'WEBP';

const fetchPatrickAI = async (text) => {
    try {
        const res = await axios.get(XRINA_URL, {
            params: { text, prompt: PATRICK_PROMPT },
            timeout: TIMEOUT_MS,
            headers: { 'User-Agent': UA, Accept: 'application/json' },
            validateStatus: () => true
        });
        if (res.status !== 200 || !res.data || res.data.status === false) return null;
        const answer = res.data?.data?.response || res.data?.response;
        return answer ? String(answer).trim() : null;
    } catch {
        return null;
    }
};

const listStickerSources = () => {
    const out = [];
    const media = path.join(process.cwd(), 'media');
    for (let i = 1; i <= 6; i++) {
        for (const name of [`foto${i}.jpg`, `foto${i}.png`, `sticker${i}.jpg`, `sticker${i}.png`, `patrick${i}.jpg`]) {
            const p = path.join(media, name);
            if (fs.existsSync(p)) out.push(p);
        }
    }
    // thumbnail bot
    for (const name of ['PatrickBOT.jpg', 'thumb.jpg', 'thumbnail.jpg']) {
        const p = path.join(media, name);
        if (fs.existsSync(p)) out.push(p);
    }
    return [...new Set(out)];
};

/** JPG/PNG → WebP sticker WA (opaque, 512) */
const imageToStickerWebp = async (inputPath) => {
    const input = fs.readFileSync(inputPath);
    if (!input || input.length < 100) throw new Error('gambar kosong');

    // sharp: background putih (hindari blank transparent di beberapa client WA)
    try {
        const sharp = (await import('sharp')).default;
        const webp = await sharp(input)
            .resize(512, 512, {
                fit: 'contain',
                background: { r: 255, g: 255, b: 255, alpha: 1 }
            })
            .flatten({ background: '#ffffff' })
            .webp({ quality: 85, lossless: false, effort: 4 })
            .toBuffer();
        if (isValidWebp(webp)) return webp;
    } catch (_) {}

    // canvas fallback
    try {
        const { createCanvas, loadImage } = await import('@napi-rs/canvas');
        const img = await loadImage(input);
        const canvas = createCanvas(512, 512);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 512, 512);
        const scale = Math.min(512 / img.width, 512 / img.height);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        ctx.drawImage(img, (512 - w) / 2, (512 - h) / 2, w, h);
        const png = canvas.toBuffer('image/png');
        const sharp = (await import('sharp')).default;
        const webp = await sharp(png).webp({ quality: 85 }).toBuffer();
        if (isValidWebp(webp)) return webp;
    } catch (_) {}

    // ffmpeg
    const tempOut = path.join(TMP_DIR, `patrick_${Date.now()}.webp`);
    await new Promise((resolve, reject) => {
        const ff = spawn('ffmpeg', [
            '-y', '-i', inputPath,
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:white',
            '-c:v', 'libwebp', '-quality', '85', '-compression_level', '4',
            '-loop', '0', '-an', '-vsync', '0', tempOut
        ]);
        ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg fail'))));
        ff.on('error', () => reject(new Error('no ffmpeg')));
    });
    const buf = fs.readFileSync(tempOut);
    try { fs.unlinkSync(tempOut); } catch (_) {}
    if (!isValidWebp(buf)) throw new Error('webp invalid');
    return buf;
};

const sendRandomSticker = async (denn, m) => {
    const sources = listStickerSources();
    if (!sources.length) return;

    const randomPath = sources[Math.floor(Math.random() * sources.length)];
    try {
        let stickerBuffer = await imageToStickerWebp(randomPath);
        try {
            const { addStickerMetadata } = await import('../lib/stickerExif.js');
            const withExif = addStickerMetadata(
                stickerBuffer,
                global.stickerPackname || 'Patrick MD',
                global.stickerAuthor || 'DennCode',
                ['⭐', '🤖']
            );
            if (isValidWebp(withExif)) stickerBuffer = withExif;
        } catch (_) {}

        if (isValidWebp(stickerBuffer)) {
            await denn.sendMessage(m.chat, { sticker: stickerBuffer }, { quoted: m });
            return;
        }
    } catch (_) {}

    // fallback: kirim sebagai gambar biasa biar tetap ada visual
    try {
        const img = fs.readFileSync(randomPath);
        await denn.sendMessage(m.chat, { image: img, caption: '⭐ Patrick' }, { quoted: m });
    } catch (_) {}
};

const listener = async (denn, m, body) => {
    const lower = String(body || '').toLowerCase().trim();
    if (!lower) return false;
    if (/^[^a-zA-Z0-9\s]/.test(lower)) return false;

    const matched = TRIGGERS.find((t) => {
        if (!lower.startsWith(t)) return false;
        const rest = lower.slice(t.length);
        return rest === '' || /^[\s,.!?]/.test(rest);
    });
    if (!matched) return false;

    const key = `${m.chat}:${m.sender}`;
    const now = Date.now();
    if (now - (lastReply.get(key) || 0) < COOLDOWN_MS) return true;
    lastReply.set(key, now);
    if (lastReply.size > 300) {
        for (const [k, v] of lastReply) if (now - v > COOLDOWN_MS * 4) lastReply.delete(k);
    }

    try {
        const emoji = REACT_EMOJIS[Math.floor(Math.random() * REACT_EMOJIS.length)];
        await denn.sendMessage(m.chat, { react: { text: emoji, key: m.key } });
    } catch (_) {}

    const question = lower.slice(matched.length).replace(/^[\s,.!?]+/, '').trim() || 'halo';
    try { await denn.sendPresenceUpdate('composing', m.chat); } catch (_) {}

    const answer = await fetchPatrickAI(question);
    if (!answer) {
        try {
            await sendFakeQuoted(denn, m, `Uhh... otak Patrick lagi loading.\nCoba tanya lagi nanti!`, {
                title: 'Patrick MD', body: 'AI sibuk'
            });
        } catch (_) {}
        return true;
    }

    try {
        await sendFakeQuoted(denn, m, answer, { title: 'Patrick MD', body: 'Patrick Star' });
    } catch (_) {
        try { await denn.sendMessage(m.chat, { text: answer }, { quoted: m }); } catch (_) {}
    }

    await sendRandomSticker(denn, m);
    return true;
};

if (global.passiveListeners instanceof Map) {
    global.passiveListeners.set('*', listener);
}

export default { listener };
