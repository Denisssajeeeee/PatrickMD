/* * Name : Brat Vid V2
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

const API_BASE = 'https://api.nexadev.my.id/api/bratvid2';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const TIMEOUT_MS = 60000;
const TMP_DIR = path.join(process.cwd(), 'temp');

if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'allorigins', build: (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}` }
];

const isVideoBuf = (buf) => {
    if (!buf || buf.length < 12) return false;
    if (buf.slice(4, 8).toString('ascii') === 'ftyp') return true;
    return false;
};

const isWebPBuf = (buf) => {
    if (!buf || buf.length < 12) return false;
    return buf.slice(0, 4).toString('ascii') === 'RIFF' &&
           buf.slice(8, 12).toString('ascii') === 'WEBP';
};

const isImageBuf = (buf) => {
    if (!buf || buf.length < 100) return false;
    if (buf[0] === 0xFF && buf[1] === 0xD8) return true;
    if (buf[0] === 0x89 && buf[1] === 0x50) return true;
    return false;
};

const isJsonError = (buf) => {
    const head = buf.slice(0, 200).toString('utf8').trim().toLowerCase();
    return head.startsWith('{') || head.startsWith('<!doctype') || head.startsWith('<html');
};

const fetchBratVid = async (text) => {
    const apiUrl = `${API_BASE}?text=${encodeURIComponent(text)}`;
    const errors = [];

    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(apiUrl), {
                responseType: 'arraybuffer',
                timeout: TIMEOUT_MS,
                maxContentLength: 50 * 1024 * 1024,
                headers: {
                    'User-Agent': UA,
                    'Accept': 'video/mp4,video/*,image/*,application/json,*/*;q=0.8',
                    'Referer': 'https://api.nexadev.my.id/',
                    'Origin': 'https://api.nexadev.my.id'
                },
                validateStatus: () => true,
                maxRedirects: 5
            });

            if (res.status !== 200) {
                errors.push(`${proxy.name}: HTTP ${res.status}`);
                continue;
            }

            const buf = Buffer.from(res.data || []);
            if (buf.length < 100) {
                errors.push(`${proxy.name}: buffer kecil`);
                continue;
            }

            if (isJsonError(buf)) {
                try {
                    const json = JSON.parse(buf.toString('utf8'));
                    const url = json.url || json.result?.url || json.data?.url || json.video || json.download;
                    if (url && /^https?:\/\//i.test(url)) {
                        return { type: 'url', url, via: proxy.name };
                    }
                    errors.push(`${proxy.name}: ${json.message || json.error || 'JSON error'}`);
                    continue;
                } catch (_) {
                    errors.push(`${proxy.name}: respons HTML/JSON invalid`);
                    continue;
                }
            }

            return { type: 'buffer', buffer: buf, via: proxy.name };
        } catch (e) {
            const msg = e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' ? 'Timeout' : e.message;
            errors.push(`${proxy.name}: ${msg.slice(0, 50)}`);
        }
    }

    throw new Error(`Semua proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

const downloadFromUrl = async (url) => {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: TIMEOUT_MS,
        maxContentLength: 50 * 1024 * 1024,
        headers: { 'User-Agent': UA, 'Referer': 'https://api.nexadev.my.id/' },
        validateStatus: () => true
    });
    if (res.status !== 200) throw new Error(`Download HTTP ${res.status}`);
    return Buffer.from(res.data || []);
};

const videoToWebp = (videoBuffer) => {
    return new Promise((resolve, reject) => {
        const tmpIn = path.join(TMP_DIR, `bratvi2_in_${Date.now()}.mp4`);
        const tmpOut = path.join(TMP_DIR, `bratvi2_out_${Date.now()}.webp`);
        try { fs.writeFileSync(tmpIn, videoBuffer); } catch (e) { return reject(e); }

        const ff = spawn('ffmpeg', [
            '-y',
            '-i', tmpIn,
            '-vcodec', 'libwebp',
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,fps=15,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000',
            '-loop', '0',
            '-ss', '00:00:00.0',
            '-t', '00:00:10.0',
            '-preset', 'default',
            '-an',
            '-vsync', '0',
            '-s', '512:512',
            tmpOut
        ]);

        ff.stderr.on('data', () => {});
        ff.on('close', (code) => {
            try { fs.unlinkSync(tmpIn); } catch (_) {}
            if (code !== 0) {
                try { fs.unlinkSync(tmpOut); } catch (_) {}
                return reject(new Error(`FFmpeg gagal convert (exit ${code})`));
            }
            try {
                const out = fs.readFileSync(tmpOut);
                fs.unlinkSync(tmpOut);
                if (out.length < 100) return reject(new Error('WebP output kosong'));
                resolve(out);
            } catch (e) {
                reject(e);
            }
        });
        ff.on('error', (e) => {
            try { fs.unlinkSync(tmpIn); } catch (_) {}
            reject(e);
        });
    });
};

export default {
    command: ['bratvid2'],
    category: 'sticker',
    limit: true,
    execute: async (denn, m, { text, prefix, command }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🎬 *BRAT VID V2*\n\n` +
                `Buat sticker/video Brat dari teks (support emoji).\n\n` +
                `*Format:*\n` +
                `\`${prefix}${command} <teks>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} halo gua denn🤑\`\n` +
                `\`${prefix}${command} halo dunia 🔥\``,
                { title: 'Brat Vid V2', body: 'Masukkan teks' }
            );
        }

        if (text.length > 150) {
            return sendFakeQuoted(denn, m, '❌ Teks maksimal 150 karakter.', {
                title: 'Brat Vid V2', body: 'Teks terlalu panjang'
            });
        }

        const wait = await sendFakeQuoted(denn, m,
            `⏳ Membuat Brat Vid V2...\n\n📝 _${text.slice(0, 60)}${text.length > 60 ? '...' : ''}_`,
            { title: 'Brat Vid V2', body: 'Memproses...' }
        ).catch(() => null);

        try {
            const result = await fetchBratVid(text);
            let buffer = null;
            if (result.type === 'buffer') {
                buffer = result.buffer;
            } else if (result.type === 'url') {
                buffer = await downloadFromUrl(result.url);
            }

            if (!buffer || buffer.length < 100) {
                throw new Error('Buffer hasil kosong');
            }
            let stickerBuffer = null;

            if (isWebPBuf(buffer)) {
                // Sudah WebP → langsung kirim
                stickerBuffer = buffer;
            } else if (isVideoBuf(buffer)) {
                // Video MP4 → convert ke WebP
                stickerBuffer = await videoToWebp(buffer);
            } else if (isImageBuf(buffer)) {
                stickerBuffer = await videoToWebp(buffer);
            } else {
                throw new Error('Format response tidak dikenali (bukan video/gambar/WebP)');
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            await denn.sendMessage(m.chat, {
                sticker: stickerBuffer
            }, { quoted: m });

            try { await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }); } catch (_) {}

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            try { await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }); } catch (_) {}

            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MEMBUAT BRAT VID V2*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Brat Vid V2 Error', body: 'Gagal' }
            );
        }
    }
};