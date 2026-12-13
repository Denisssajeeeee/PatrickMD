/* * Name : Comic Browse
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const API_URL = 'https://apiii-xrina.my.id/komik/browse';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const TIMEOUT_MS = 30000;

const fetchComics = async () => {
    const res = await axios.get(API_URL, {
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

    const json = res.data;
    if (!json || json.status !== true || !Array.isArray(json.data)) {
        throw new Error('Struktur respons API tidak valid');
    }

    return json.data;
};

const formatComicList = (comics, limit = 10) => {
    const slice = comics.slice(0, limit);
    let text = `📚 *DAFTAR KOMIK*\n\n`;
    text += `📊 Total: ${comics.length} komik\n\n`;

    slice.forEach((c, i) => {
        text += `*${i + 1}. ${c.title}*\n`;
        if (c.chapter) text += `📖 Chapter: ${c.chapter}\n`;
        if (c.url) text += `🔗 ${c.url}\n`;
        text += `\n`;
    });

    if (comics.length > limit) {
        text += `_... dan ${comics.length - limit} komik lainnya._\n\n`;
    }

    text += `_Ketik \`.comic <angka>\` untuk menampilkan lebih banyak._`;
    return text;
};

const downloadImage = async (url) => {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    try {
        const res = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 20000,
            maxContentLength: 5 * 1024 * 1024,
            headers: { 'User-Agent': UA, 'Referer': 'https://v2.voratoon.com/' },
            validateStatus: () => true
        });
        if (res.status !== 200) return null;
        const buf = Buffer.from(res.data || []);
        if (buf.length < 100) return null;
        // Validasi magic bytes gambar
        if (buf[0] === 0xFF && buf[1] === 0xD8) return buf; // JPEG
        if (buf[0] === 0x89 && buf[1] === 0x50) return buf; // PNG
        if (buf.slice(0, 4).toString('ascii') === 'RIFF') return buf; // WEBP
        return null;
    } catch {
        return null;
    }
};

export default {
    command: ['komik', 'comic'],
    category: 'comic',
    help: ['komik', 'comic'],
    limit: true,
    execute: async (denn, m, { args, prefix, command }) => {
        const limit = Math.min(Math.max(parseInt(args[0], 10) || 10, 1), 30);

        const wait = await sendFakeQuoted(denn, m, '⏳ Mengambil daftar komik...', {
            title: 'Comic Browse', body: 'Memproses...'
        }).catch(() => null);

        try {
            const comics = await fetchComics();
            if (!comics.length) throw new Error('Daftar komik kosong');

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const text = formatComicList(comics, limit);
            const firstPoster = comics.find(c => c.poster)?.poster;
            const posterBuf = firstP-oster ? await downloadImage(firstPoster) : null;

            if (text.length > 3800) {
                return denn.sendMessage(m.chat, {
                    document: Buffer.from(text),
                    mimetype: 'text/plain',
                    fileName: `daftar-komik-${Date.now()}.txt`,
                    caption: `📚 *Daftar Komik*\n\nTotal: ${comics.length} komik\n_File lengkap dikirim._`
                }, { quoted: m });
            }
            if (posterBuf) {
                return denn.sendMessage(m.chat, {
                    image: posterBuf,
                    caption: text
                }, { quoted: m });
            }
            await sendFakeQuoted(denn, m, text, {
                title: 'Comic Browse',
                body: `${comics.length} komik tersedia`
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MENGAMBIL DAFTAR KOMIK*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Comic Error', body: 'Server error' }
            );
        }
    }
};