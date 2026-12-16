/* * Name : Comic Search
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const API_URL = 'https://apiii-xrina.my.id/komik/search';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const TIMEOUT_MS = 30000;

const fetchComics = async (query) => {
    const res = await axios.get(API_URL, {
        params: { q: query },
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

const formatComicList = (comics, query) => {
    let text = `🔍 *HASIL PENCARIAN KOMIK*\n\n`;
    text += `📝 Query: *${query}*\n`;
    text += `📊 Total: ${comics.length} komik ditemukan\n\n`;

    comics.forEach((c, i) => {
        text += `*${i + 1}. ${c.title}*\n`;
        if (c.chapter) text += `📖 Chapter: ${c.chapter}\n`;
        if (c.url) text += `🔗 ${c.url}\n`;
        text += `\n`;
    });

    text += `_Ketik \`.comic\` untuk lihat daftar lengkap._`;
    return text;
};

const downloadImage = async (url) => {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    try {
        const res = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 20000,
            maxContentLength: 5 * 1024 * 1024,
            headers: {
                'User-Agent': UA,
                'Referer': 'https://v2.voratoon.com/'
            },
            validateStatus: () => true
        });
        if (res.status !== 200) return null;
        const buf = Buffer.from(res.data || []);
        if (buf.length < 100) return null;
        if (buf[0] === 0xFF && buf[1] === 0xD8) return buf;
        if (buf[0] === 0x89 && buf[1] === 0x50) return buf;
        if (buf.slice(0, 4).toString('ascii') === 'RIFF') return buf;
        return null;
    } catch {
        return null;
    }
};

export default {
    command: ['comicsearch', 'searchkomik'],
    category: 'comic',
    help: ['<judul / kata kunci>'],
    limit: true,
    execute: async (denn, m, { args, prefix, command }) => {
        const query = args.join(' ').trim();

        if (!query) {
            return sendFakeQuoted(denn, m,
                `🔍 *CARI KOMIK*\n\n` +
                `*Format:* \`${prefix}${command} <judul komik>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} solo leveling\`\n` +
                `\`${prefix}${command} nano machine\`\n` +
                `\`${prefix}${command} one piece\``,
                { title: 'Comic Search', body: 'Masukkan judul komik' }
            );
        }

        const wait = await sendFakeQuoted(denn, m,
            `🔍 Mencari komik *${query}*...`,
            { title: 'Comic Search', body: 'Memproses...' }
        ).catch(() => null);

        try {
            const comics = await fetchComics(query);

            if (!comics.length) {
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                return sendFakeQuoted(denn, m,
                    `📭 *TIDAK DITEMUKAN*\n\nTidak ada komik yang cocok dengan *${query}*.\n\n_Coba kata kunci lain._`,
                    { title: 'Comic Search', body: 'Hasil kosong' }
                );
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const text = formatComicList(comics, query);
        
            const firstPoster = comics.find(c => c.poster)?.poster;
            const posterBuf = firstPoster ? await downloadImage(firstPoster) : null;
            if (text.length > 3800) {
                return denn.sendMessage(m.chat, {
                    document: Buffer.from(text),
                    mimetype: 'text/plain',
                    fileName: `cari-komik-${query.replace(/\s+/g, '-')}.txt`,
                    caption: `🔍 *Hasil Pencarian: ${query}*\n\n📊 ${comics.length} komik ditemukan.\n_File lengkap dikirim._`
                }, { quoted: m });
            }

            if (posterBuf) {
                return denn.sendMessage(m.chat, {
                    image: posterBuf,
                    caption: text
                }, { quoted: m });
            }

            await sendFakeQuoted(denn, m, text, {
                title: 'Comic Search',
                body: `${comics.length} hasil untuk "${query}"`
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MENCARI KOMIK*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Comic Search Error', body: 'Server error' }
            );
        }
    }
};