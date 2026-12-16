/* * Name : Harga Emas
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const API_URL = 'https://apiii-xrina.my.id/search/emas';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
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

const fetchEmasImage = async () => {
    const apiUrl = `${API_URL}?format=image`;
    const errors = [];

    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(apiUrl), {
                responseType: 'arraybuffer',
                timeout: TIMEOUT_MS,
                maxContentLength: 15 * 1024 * 1024,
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
    command: ['hargaemas'],
    category: 'search',
    execute: async (denn, m, { prefix, command }) => {
        const wait = await sendFakeQuoted(denn, m, '⏳ Mengambil harga emas terbaru...', {
            title: 'Harga Emas', body: 'Memproses...'
        }).catch(() => null);

        try {
            const { buffer, via } = await fetchEmasImage();

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption =
                `💰 *HARGA EMAS TERBARU*\n\n` +
                `📅 *Update:* ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB\n` +
                `📊 *Sumber:* Pegadaian / Antam\n` +
                `✨ *Request:* ${m.pushName || 'User'}\n\n` +
                `_Data bersifat referensi. Harga aktual bisa berbeda tergantung tempat pembelian._`;

            await denn.sendMessage(m.chat, {
                image: buffer,
                caption
            }, { quoted: m });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL AMBIL HARGA EMAS*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Harga Emas Error', body: 'Server error' }
            );
        }
    }
};