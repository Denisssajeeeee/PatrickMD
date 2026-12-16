/* * Name : Windows Canvas
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const API_BASE = 'https://apiii-xrina.my.id/canvas/windows';
const TIMEOUT_MS = 30000;

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'thingproxy', build: (u) => `https://thingproxy.freeboard.io/fetch/${u}` }
];

const isValidImage = (buf) => {
    if (!buf || buf.length < 100) return false;
    if (buf[0] === 0xFF && buf[1] === 0xD8) return true; // JPEG
    if (buf[0] === 0x89 && buf[1] === 0x50) return true; // PNG
    if (buf.slice(0, 4).toString('ascii') === 'RIFF') return true; // WEBP
    return false;
};

// ─── FETCH GAMBAR DARI API ───
const fetchWindowsImage = async (text) => {
    const apiUrl = `${API_BASE}?text=${encodeURIComponent(text)}`;
    const errors = [];

    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(apiUrl), {
                responseType: 'arraybuffer',
                timeout: TIMEOUT_MS,
                maxContentLength: 10 * 1024 * 1024,
                headers: {
                    'User-Agent': UA,
                    'Accept': 'image/*,application/json,*/*;q=0.8',
                    'Referer': 'https://apiii-xrina.my.id/',
                    'Origin': 'https://apiii-xrina.my.id'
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

            // Cek HTML error
            const head = buf.slice(0, 512).toString('utf8').trim().toLowerCase();
            if (head.startsWith('<!doctype') || head.startsWith('<html')) {
                errors.push(`${proxy.name}: respons HTML`);
                continue;
            }

            // Cek JSON error
            if (head.startsWith('{')) {
                try {
                    const json = JSON.parse(buf.toString('utf8'));
                    errors.push(`${proxy.name}: ${json.message || json.error || 'JSON error'}`);
                    continue;
                } catch (_) {}
            }

            if (!isValidImage(buf)) {
                errors.push(`${proxy.name}: bukan gambar valid`);
                continue;
            }

            return { buffer: buf, via: proxy.name };
        } catch (e) {
            const msg = e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' ? 'Timeout 30s' : e.message;
            errors.push(`${proxy.name}: ${msg.slice(0, 50)}`);
        }
    }

    throw new Error(`Semua proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

export default {
    command: ['windows', 'winnotif',],
    category: 'maker',
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🪟 *WINDOWS NOTIFICATION MAKER*\n\n` +
                `*Format:* \`${prefix}${command} <teks>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} Kenal Denn?\`\n` +
                `\`${prefix}${command} Update Windows 12 tersedia\`\n` +
                `\`${prefix}${command} Virus terdeteksi di perangkat kamu\`\n\n` +
                `_Buat gambar notifikasi Windows palsu._`,
                { title: 'Windows Canvas', body: 'Masukkan teks' }
            );
        }

        if (text.length > 100) {
            return sendFakeQuoted(denn, m, '❌ Teks maksimal 100 karakter.');
        }

        const wait = await sendFakeQuoted(denn, m, '⏳ Membuat notifikasi Windows...', {
            title: 'Windows Canvas', body: 'Memproses...'
        }).catch(() => null);

        try {
            const { buffer, via } = await fetchWindowsImage(text);

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption =
                `🪟 *WINDOWS NOTIFICATION*\n\n` +
                `📝 *Teks:* ${text}\n` +
                `✨ *Request:* ${m.pushName || 'User'}`;

            await denn.sendMessage(m.chat, {
                image: buffer,
                caption
            }, { quoted: m });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MEMBUAT GAMBAR*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Windows Error', body: 'Server error' }
            );
        }
    }
};