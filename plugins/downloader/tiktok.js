import axios from 'axios';
import { scrape } from '../../lib/vidssave.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_BYTES = 100 * 1024 * 1024;

const isHtmlBody = (buf) => {
    if (!buf || buf.length < 16) return true;
    const head = buf.slice(0, 512).toString('utf8').toLowerCase();
    return head.includes('<!doctype html') || head.includes('<html') || head.includes('<body');
};

const detectKind = (buf, contentType = '') => {
    if (!buf || buf.length < 4) return 'unknown';
    const ct = String(contentType || '').toLowerCase();
    if (buf.slice(4, 8).toString('ascii') === 'ftyp') return 'video';
    if (buf[0] === 0xFF && buf[1] === 0xD8) return 'image';
    if (buf[0] === 0x89 && buf[1] === 0x50) return 'image';
    if (ct.startsWith('video/')) return 'video';
    if (ct.startsWith('image/')) return 'image';
    if (ct.startsWith('audio/')) return 'audio';
    return 'unknown';
};

const fetchBuffer = async (url) => {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxContentLength: MAX_BYTES,
        headers: { 'User-Agent': UA, 'Referer': 'https://www.tiktok.com/', 'Accept': '*/*' }
    });
    const buffer = Buffer.from(res.data);
    if (buffer.length < 1024) throw new Error('Buffer terlalu kecil');
    if (isHtmlBody(buffer)) throw new Error('Server mengembalikan HTML');
    return { buffer, contentType: res.headers['content-type'] || '' };
};

export default {
    command: ['tiktok', 'tt'],
    category: 'downloader',
    limit: true,
    execute: async (denn, m, { prefix, text }) => {
        if (!text || !text.includes('tiktok.com')) {
            return sendFakeQuoted(denn, m, `Contoh: ${prefix}tiktok https://vt.tiktok.com/xxx`, {
                title: 'TikTok Downloader', body: 'Masukkan link valid'
            });
        }

        const wait = await sendFakeQuoted(denn, m, '⏳ Memproses media (Vidssave)...', {
            title: 'TikTok Downloader', body: 'Mengunduh...'
        }).catch(() => null);

        try {
            const data = await scrape(text.trim());

            let videoUrl = null;
            let audioUrl = null;
            const images = [];

            if (data.videos.length > 0) videoUrl = data.videos[0].url; // Ambil kualitas tertinggi
            if (data.audios.length > 0) audioUrl = data.audios[0].url;
            if (data.images.length > 0) data.images.forEach(img => images.push(img.url));

            if (!videoUrl && images.length === 0) {
                throw new Error('Tidak ada media yang ditemukan.');
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption = `🎵 *TIKTOK (Vidssave)*\n\n👤 *Author:* ${data.author.name || 'Unknown'}\n📝 *Title:* ${data.title}\n⚙️ *Source:* Vidssave API`;

            if (videoUrl) {
                try {
                    const { buffer } = await fetchBuffer(videoUrl);
                    await denn.sendMessage(m.chat, { video: buffer, mimetype: 'video/mp4', caption }, { quoted: m });
                    return;
                } catch (e) {
                    // Jika video gagal, coba dokumen
                    try {
                        const { buffer } = await fetchBuffer(videoUrl);
                        await denn.sendMessage(m.chat, { document: buffer, mimetype: 'video/mp4', fileName: `tiktok_${Date.now()}.mp4`, caption }, { quoted: m });
                        return;
                    } catch (e2) {
                        // Jika tetap gagal dan ada audio, kirim audio
                        if (audioUrl) {
                            const { buffer } = await fetchBuffer(audioUrl);
                            return denn.sendMessage(m.chat, { audio: buffer, mimetype: 'audio/mpeg', ptt: false, caption }, { quoted: m });
                        }
                        throw e2;
                    }
                }
            }

            if (images.length > 0) {
                for (let i = 0; i < images.length; i++) {
                    try {
                        const { buffer } = await fetchBuffer(images[i]);
                        await denn.sendMessage(m.chat, {
                            image: buffer,
                            caption: i === 0 ? `${caption}\n\n📸 1/${images.length}` : `📸 ${i + 1}/${images.length}`
                        }, { quoted: i === 0 ? m : undefined });
                    } catch (_) {}
                }
            }

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m, `❌ *GAGAL MENGUNDUH*\n\n${err.message}`, {
                title: 'TikTok Gagal', body: 'Coba lagi nanti'
            });
        }
    }
};