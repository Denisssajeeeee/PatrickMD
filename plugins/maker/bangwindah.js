/* * Name : Bang Windah
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const TIMEOUT_MS = 30000;

const isValidImage = (buf) => {
    if (!buf || buf.length < 100) return false;
    if (buf[0] === 0xFF && buf[1] === 0xD8) return true; // JPEG
    if (buf[0] === 0x89 && buf[1] === 0x50) return true; // PNG
    if (buf.slice(0, 4).toString('ascii') === 'RIFF') return true; // WEBP
    return false;
};

const fetchBangWindah = async (text) => {
    const base = global.rizkyRohanBaseUrl;
    const key = global.rizkyRohanApiKey;

    if (!base || !key) throw new Error('rizkyRohanBaseUrl / rizkyRohanApiKey belum diisi di settings.js');

    const apiUrl = `${base}/api/bangwindah?key=${encodeURIComponent(key)}&text=${encodeURIComponent(text)}`;

    const res = await axios.get(apiUrl, {
        timeout: TIMEOUT_MS,
        headers: {
            'User-Agent': UA,
            'Accept': 'application/json, text/plain, */*'
        },
        validateStatus: () => true
    });

    if (res.status !== 200) {
        throw new Error(`HTTP ${res.status}`);
    }

    const data = res.data;
    if (!data || data.status !== true || !data.url) {
        throw new Error(data?.message || data?.error || 'API tidak mengembalikan URL gambar');
    }

    return data.url;
};

const downloadImage = async (url) => {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: TIMEOUT_MS,
        maxContentLength: 10 * 1024 * 1024,
        headers: {
            'User-Agent': UA,
            'Accept': 'image/*,*/*;q=0.8'
        },
        validateStatus: () => true
    });

    if (res.status !== 200) throw new Error(`Gambar HTTP ${res.status}`);
    const buf = Buffer.from(res.data || []);
    if (!isValidImage(buf)) throw new Error('File bukan gambar valid');
    return buf;
};

export default {
    command: ['bangwindah', 'windah'],
    category: 'maker',
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🎮 *BANG WINDAH MAKER*\n\n` +
                `*Format:* \`${prefix}${command} <teks>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} wlwlwllwwl\`\n` +
                `\`${prefix}${command} halo guys\`\n` +
                `\`${prefix}${command} mantap kali\`\n\n` +
                `_Buat gambar Bang Windah dengan teks custom._`,
                { title: 'Bang Windah', body: 'Masukkan teks' }
            );
        }

        if (text.length > 100) {
            return sendFakeQuoted(denn, m, '❌ Teks maksimal 100 karakter.');
        }

        const wait = await sendFakeQuoted(denn, m, '⏳ Membuat gambar Bang Windah...', {
            title: 'Bang Windah', body: 'Memproses...'
        }).catch(() => null);

        try {
            const imageUrl = await fetchBangWindah(text);
            const buffer = await downloadImage(imageUrl);

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption =
                `🎮 *BANG WINDAH*\n\n` +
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
                { title: 'Bang Windah Error', body: 'Server error' }
            );
        }
    }
};