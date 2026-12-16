/* * Name : ChatGPT AI
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { getBuffer } from '../../lib/helper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const XRINA_URL = 'https://apiii-xrina.my.id/ai/chatgpt';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const UPLOAD_URL = 'https://uguu.se/upload';
const TIMEOUT_MS = 60000;

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'thingproxy', build: (u) => `https://thingproxy.freeboard.io/fetch/${u}` }
];

const findText = (obj, keys, depth = 0) => {
    if (!obj || depth > 6) return null;
    if (typeof obj !== 'object') return null;
    for (const k of keys) {
        if (obj[k] && typeof obj[k] === 'string' && obj[k].length > 3) return obj[k];
    }
    for (const v of Object.values(obj)) {
        if (typeof v === 'object') {
            const f = findText(v, keys, depth + 1);
            if (f) return f;
        }
    }
    return null;
};

// ─── Upload gambar sementara untuk dapat URL ───
const uploadImage = async (buf) => {
    try {
        const form = new FormData();
        form.append('files[]', buf, { filename: 'img.jpg', contentType: 'image/jpeg' });
        const res = await axios.post(UPLOAD_URL, form, {
            headers: form.getHeaders(),
            timeout: 30000,
            maxBodyLength: Infinity
        });
        return res.data?.files?.[0]?.url || null;
    } catch (_) {
        return null;
    }
};

// ─── Xrina ChatGPT (text only / coba kirim image url) ───
const askXrina = async (prompt, imageUrl = null) => {
    let apiUrl = `${XRINA_URL}?text=${encodeURIComponent(prompt)}`;
    if (imageUrl) {
        apiUrl += `&image=${encodeURIComponent(imageUrl)}&url=${encodeURIComponent(imageUrl)}`;
    }

    const errors = [];
    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(apiUrl), {
                timeout: TIMEOUT_MS,
                headers: {
                    'User-Agent': UA,
                    'Accept': 'application/json',
                    'Referer': 'https://apiii-xrina.my.id/',
                    'Origin': 'https://apiii-xrina.my.id'
                },
                validateStatus: () => true
            });

            if (res.status !== 200) {
                errors.push(`${proxy.name}: HTTP ${res.status}`);
                continue;
            }

            let json = res.data;
            if (typeof json === 'string') {
                try { json = JSON.parse(json); } catch (_) { errors.push(`${proxy.name}: bukan JSON`); continue; }
            }
            if (!json || json.status === false) {
                errors.push(`${proxy.name}: ${json?.message || 'status false'}`);
                continue;
            }

            const answer = findText(json, ['response', 'answer', 'result', 'text', 'reply', 'content', 'output']);
            if (!answer) {
                errors.push(`${proxy.name}: jawaban kosong`);
                continue;
            }

            return { ok: true, answer: String(answer).trim(), source: `Xrina (${proxy.name})` };
        } catch (e) {
            errors.push(`${proxy.name}: ${e.message.slice(0, 40)}`);
        }
    }
    return { ok: false, errors };
};

// ─── Gemini Vision (fallback, support image) ───
const askGemini = async (prompt, imageUrl = null, inlineData = null) => {
    const key = global.geminiApiKey;
    if (!key) return { ok: false, errors: ['geminiApiKey belum diisi di settings.js'] };

    const parts = [{ text: prompt }];
    if (imageUrl) {
        parts.push({ file_data: { mime_type: 'image/jpeg', file_uri: imageUrl } });
    } else if (inlineData) {
        parts.push({ inline_data: inlineData });
    }

    try {
        const res = await axios.post(`${GEMINI_URL}?key=${key}`, {
            contents: [{ parts }]
        }, {
            timeout: TIMEOUT_MS,
            headers: { 'Content-Type': 'application/json' },
            validateStatus: () => true
        });

        if (res.status !== 200) {
            return { ok: false, errors: [`Gemini HTTP ${res.status}: ${res.data?.error?.message || ''}`] };
        }

        const answer = res.data?.candidates?.[0]?.content?.parts?.map(p => p.text).filter(Boolean).join('\n');
        if (!answer) return { ok: false, errors: ['Gemini: respons kosong'] };

        return { ok: true, answer: answer.trim(), source: 'Gemini 2.0 Flash' };
    } catch (e) {
        return { ok: false, errors: [e.message] };
    }
};

// ─── Extract frame dari video pakai FFmpeg spawn ───
const extractVideoFrame = (videoBuf) => {
    return new Promise((resolve) => {
        const tmpDir = path.join(process.cwd(), 'temp');
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
        const tmpIn = path.join(tmpDir, `vid_${Date.now()}.mp4`);
        try { fs.writeFileSync(tmpIn, videoBuf); } catch { return resolve(null); }

        const ff = spawn('ffmpeg', [
            '-y', '-ss', '00:00:01', '-i', tmpIn,
            '-vf', 'scale=640:-1',
            '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1'
        ]);

        const chunks = [];
        ff.stdout.on('data', c => chunks.push(c));
        ff.stderr.on('data', () => {});
        ff.on('close', (code) => {
            try { fs.unlinkSync(tmpIn); } catch (_) {}
            if (code !== 0 || chunks.length === 0) return resolve(null);
            resolve(Buffer.concat(chunks));
        });
        ff.on('error', () => {
            try { fs.unlinkSync(tmpIn); } catch (_) {}
            resolve(null);
        });
    });
};

// ─── Deteksi media yang di-reply ───
const getMedia = (m) => {
    const source = m.quoted?.msg || m.msg;
    const mtype = m.quoted?.mtype || m.mtype;
    const mime = source?.mimetype || '';
    if (!source) return { type: null };
    if (mtype === 'imageMessage' || mime.startsWith('image/')) return { type: 'image', msg: source };
    if (mtype === 'videoMessage' || mime.startsWith('video/')) return { type: 'video', msg: source };
    return { type: null };
};

export default {
    command: ['chatgpt', 'cgpt',],
    category: 'ai',
    premium: false, 
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        const prompt = (text || '').trim();
        const media = getMedia(m);

        if (!prompt && !media.type) {
            return sendFakeQuoted(denn, m,
                `🤖 *CHATGPT AI*\n\n` +
                `*Mode Teks:*\n\`${prefix}${command} <pertanyaan>\`\n\n` +
                `*Mode Gambar:*\nReply gambar + \`${prefix}${command} <pertanyaan>\`\n\n` +
                `*Mode Video:*\nReply video + \`${prefix}${command} <pertanyaan>\`\n\n` +
                `*Contoh:*\n\`${prefix}${command} siapa presiden pertama Indonesia?\`\n` +
                `\`${prefix}${command} gambar ini isinya apa?\` (reply gambar)`,
                { title: 'ChatGPT AI', body: 'Pilih mode' }
            );
        }

        const finalPrompt = prompt || 'Jelaskan isi media ini.';

        const wait = await sendFakeQuoted(denn, m,
            media.type ? `⏳ Memproses ${media.type}...` : '⏳ ChatGPT sedang berpikir...',
            { title: 'ChatGPT AI', body: 'Memproses...' }
        ).catch(() => null);

        let result = null;

        try {
            // ─── MODE GAMBAR ───
            if (media.type === 'image') {
                const buf = await getBuffer(media.msg, 'image');
                const imageUrl = await uploadImage(buf);

                // Coba Xrina dulu dengan image url
                if (imageUrl) {
                    result = await askXrina(finalPrompt, imageUrl);
                }

                // Fallback Gemini (pakai inline base64 kalau upload gagal, pakai URL kalau ada)
                if (!result?.ok) {
                    const inline = imageUrl ? null : {
                        mime_type: media.msg.mimetype || 'image/jpeg',
                        data: buf.toString('base64')
                    };
                    result = await askGemini(finalPrompt, imageUrl, inline);
                }
            }
            // ─── MODE VIDEO ───
            else if (media.type === 'video') {
                const buf = await getBuffer(media.msg, 'video');
                const frame = await extractVideoFrame(buf);

                if (!frame) throw new Error('Gagal ekstrak frame dari video');

                result = await askGemini(
                    `Ini adalah frame pertama dari video. ${finalPrompt}`,
                    null,
                    { mime_type: 'image/jpeg', data: frame.toString('base64') }
                );
            }
            // ─── MODE TEKS ───
            else {
                result = await askXrina(finalPrompt);
                if (!result?.ok) result = await askGemini(finalPrompt);
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            if (!result?.ok) {
                const errDetail = (result?.errors || ['Unknown']).slice(0, 3).join('\n');
                return sendFakeQuoted(denn, m,
                    `❌ *GAGAL*\n\n\`\`\`${errDetail}\`\`\``,
                    { title: 'ChatGPT Error', body: 'Semua endpoint gagal' }
                );
            }

            const headLabel = media.type === 'image' ? '🖼️' : media.type === 'video' ? '🎬' : '🤖';
            const fullText =
                `${headLabel} *CHATGPT AI*\n\n` +
                `` +
                `${result.answer}` +
                ``;

            if (fullText.length > 3800) {
                return denn.sendMessage(m.chat, {
                    document: Buffer.from(result.answer),
                    mimetype: 'text/plain',
                    fileName: `chatgpt-${Date.now()}.txt`,
                    caption: `${headLabel} ChatGPT AI — jawaban panjang (${result.answer.length} char)`
                }, { quoted: m });
            }

            await sendFakeQuoted(denn, m, fullText, {
                title: 'ChatGPT AI',
                body: result.source
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *ERROR*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'ChatGPT Error', body: 'Gagal' }
            );
        }
    }
};