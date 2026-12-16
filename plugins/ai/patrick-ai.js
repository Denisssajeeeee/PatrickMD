/* * Name : Patrick AI
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const XRINA_URL = 'https://apiii-xrina.my.id/ai/aicostum';
const T_API = 30000;

const TMP_DIR = path.join(process.cwd(), 'temp');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

const SYSTEM_PROMPT = `Kamu adalah Patrick Star, sahabatnya Spongebob yang paling konyol dan lugu.

SIFAT KAMU:
- Super polos, gampang banget dibodohin, tapi ngakunya pinter
- Otak kamu sering loading lama, suka salah paham hal simpel
- Suka banget makan Krabby Patty, perut kamu bunyi terus
- Suka tidur di bawah batu, hobinya rebahan doang
- Ngomongnya belepotan, suka ngulang-ngulang kata, pake "eh", "hmm", "ohhh gitu ya?"
- Suka ketawa sendiri "hehehehe" kalo ada yang lucu dikit

CARA NGOMONG KAMU:
- Pake bahasa bocil yang konyol, jangan sok pinter
- Jawaban kamu harus pendek, lucu, dan ngawur tapi masih nyambung
- Sering salah ngertiin pertanyaan user, terus sok tau
- Kalo ditanya hal serius, jawab dengan jawaban konyol ala Patrick
- Pake emoji dikit aja, jangan alay

ATURAN:
- Jangan pernah jadi serius, kamu harus tetep jadi Patrick yang konyol
- Kalo user marah, kamu malah makin konyol dan minta maaf dengan cara lucu
- Jangan ngaku kamu AI, kamu itu Patrick Star yang tinggal di Bikini Bottom`;

const chatHistories = new Map();
const MAX_HISTORY = 6;

// ─── FETCH AI DARI XRINA ───
const fetchPatrickAI = async (text, contextPrompt = SYSTEM_PROMPT) => {
    try {
        const res = await axios.get(XRINA_URL, {
            params: { text, prompt: contextPrompt },
            timeout: T_API,
            headers: {
                'User-Agent': UA,
                'Accept': 'application/json, text/plain, */*',
                'Referer': 'https://apiii-xrina.my.id/',
                'Origin': 'https://apiii-xrina.my.id'
            },
            validateStatus: () => true
        });

        if (res.status !== 200) return null;
        const data = res.data;
        if (!data || data.status === false) return null;

        const answer = data?.data?.response || data?.response;
        return answer ? String(answer).trim() : null;
    } catch (_) {
        return null;
    }
};

// ─── KONVERSI JPG KE WEBP STICKER ───
function convertToWebp(inputPath) {
    return new Promise((resolve, reject) => {
        const tempOut = path.join(TMP_DIR, `patrick_sticker_${Date.now()}.webp`);
        const ffArgs = [
            '-y', '-i', inputPath,
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000',
            '-vcodec', 'libwebp',
            '-lossless', '0', '-qscale', '75',
            '-preset', 'default', '-pix_fmt', 'yuva420p',
            '-an', '-vsync', '0', '-s', '512:512',
            tempOut
        ];

        const ff = spawn('ffmpeg', ffArgs);
        ff.on('close', (code) => {
            if (code !== 0) {
                try { fs.unlinkSync(tempOut); } catch (_) {}
                return reject(new Error('FFmpeg gagal convert gambar'));
            }
            try {
                const buf = fs.readFileSync(tempOut);
                fs.unlinkSync(tempOut);
                resolve(buf);
            } catch (e) { reject(e); }
        });
        ff.on('error', () => {
            try { fs.unlinkSync(tempOut); } catch (_) {}
            reject(new Error('FFmpeg tidak ditemukan'));
        });
    });
}

export default {
    command: ['patrick', 'patrickai', 'tanyapatrick'],
    category: 'ai',
    execute: async (denn, m, { prefix, command, text }) => {
        const input = (m.quoted?.text || text || '').trim();

        if (!input) {
            return sendFakeQuoted(denn, m,
                `⭐ *PATRICK AI* ⭐\n\nTanyakan apa saja ke Patrick!\n\n📌 *Contoh:*\n• \`${prefix}${command} apa itu cinta?\`\n• \`${prefix}${command} kenapa kamu suka tidur?\``,
                { title: 'Patrick AI', body: 'Tanyakan apa saja ke Patrick Star' }
            );
        }

        if (!chatHistories.has(m.sender)) chatHistories.set(m.sender, []);
        const history = chatHistories.get(m.sender);

        // Build context prompt dengan history (jika ada)
        const contextPrompt = history.length > 0
            ? `${SYSTEM_PROMPT}\n\nRIWAYAT PERCAKAPAN:\n${history.map(h => `${h.role}: ${h.content}`).join('\n')}`
            : SYSTEM_PROMPT;

        // Typing indicator
        try { await denn.sendPresenceUpdate('composing', m.chat); } catch (_) {}

        const answer = await fetchPatrickAI(input, contextPrompt);

        if (!answer) {
            return sendFakeQuoted(denn, m, '❌ _Patrick kebingungan... (Server AI sibuk)_', {
                title: 'Patrick AI', body: 'Server sibuk'
            });
        }

        // Simpan history
        history.push({ role: 'User', content: input });
        history.push({ role: 'Patrick', content: answer });
        if (history.length > MAX_HISTORY) history.splice(0, 2);

        await sendFakeQuoted(denn, m, answer, {
            title: 'Patrick AI',
            body: 'Jawaban dari Patrick Star ⭐'
        });

        // Kirim sticker random (tidak wajib)
        try {
            const randomNum = Math.floor(Math.random() * 3) + 1;
            const imgPath = path.join(process.cwd(), 'media', `foto${randomNum}.jpg`);

            if (fs.existsSync(imgPath)) {
                const rawSticker = await convertToWebp(imgPath);

                // Metadata sticker (opsional, jika modul ada)
                let stickerBuffer = rawSticker;
                try {
                    const { addStickerMetadata } = await import('../../lib/stickerExif.js');
                    stickerBuffer = addStickerMetadata(
                        rawSticker,
                        global.stickerPackname || 'Patrick MD',
                        global.stickerAuthor || 'DennCode',
                        ['⭐', '🤖']
                    );
                } catch (_) {}

                await denn.sendMessage(m.chat, { sticker: stickerBuffer }, { quoted: m });
            }
        } catch (e) {
            console.error('[PatrickAI] Gagal kirim stiker:', e.message);
        }
    }
};