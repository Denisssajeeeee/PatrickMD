import axios from 'axios';
import { scrape } from '../../lib/scraper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_BYTES = 100 * 1024 * 1024;

const isHtmlBody = (buf) => {
    if (!buf || buf.length < 16) return true;
    const head = buf.slice(0, 512).toString('utf8').toLowerCase();
    return head.includes('<!doctype html') || head.includes('<html') || head.includes('<body');
};

const fetchBuffer = async (url, cookie = null) => {
    const headers = {
        'User-Agent': UA,
        'Referer': 'https://www.tiktok.com/',
        'Accept': '*/*'
    };
    if (cookie) headers.Cookie = cookie;
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 90000,
        maxContentLength: MAX_BYTES,
        headers,
        validateStatus: () => true
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const buffer = Buffer.from(res.data);
    if (buffer.length < 1024) throw new Error('Buffer terlalu kecil');
    if (isHtmlBody(buffer)) throw new Error('Server mengembalikan HTML');
    return buffer;
};

export default {
    command: ['tiktok', 'tt', 'ttdl'],
    category: 'downloader',
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text || !/tiktok\.com|vt\.tiktok\.com/i.test(text)) {
            return sendFakeQuoted(denn, m,
                `🎵 *TIKTOK DOWNLOADER*\n\n` +
                `*Format:* \`${prefix}${command} <link>\`\n` +
                `*Contoh:* \`${prefix}${command} https://vt.tiktok.com/xxxx\``,
                { title: 'TikTok Downloader', body: 'Masukkan link valid' }
            );
        }

        const wait = await sendFakeQuoted(denn, m, '⏳ Memproses TikTok...', {
            title: 'TikTok Downloader', body: 'Mengunduh...'
        }).catch(() => null);

        try {
            const data = await scrape(text.trim());
            const cookie = data.session?.cookie || null;
            const videos = data.videos || [];
            const audios = data.audios || [];
            const images = data.images || [];

            if (!videos.length && !images.length && !audios.length) {
                throw new Error('Media tidak ditemukan dari link tersebut.');
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption =
                `🎵 *TIKTOK DOWNLOADER*\n\n` +
                `📝 *Title:* ${data.title || '-'}\n` +
                `👤 *Author:* ${data.author?.name || '-'}\n` +
                `✨ *Request:* ${m.pushName || 'User'}`;

            if (images.length > 0 && !videos.length) {
                for (let i = 0; i < images.length; i++) {
                    try {
                        const buf = await fetchBuffer(images[i].url || images[i], cookie);
                        await denn.sendMessage(m.chat, {
                            image: buf,
                            caption: i === 0 ? `${caption}\n\n📸 ${i + 1}/${images.length}` : `📸 ${i + 1}/${images.length}`
                        }, { quoted: i === 0 ? m : undefined });
                    } catch (_) {}
                }
                return;
            }

            if (videos.length) {
                const videoUrl = videos[0].url;
                try {
                    const buffer = await fetchBuffer(videoUrl, cookie);
                    await denn.sendMessage(m.chat, {
                        video: buffer,
                        mimetype: 'video/mp4',
                        caption
                    }, { quoted: m });
                    return;
                } catch (e) {
                    try {
                        const buffer = await fetchBuffer(videoUrl, cookie);
                        await denn.sendMessage(m.chat, {
                            document: buffer,
                            mimetype: 'video/mp4',
                            fileName: `tiktok_${Date.now()}.mp4`,
                            caption: caption + '\n\n_(Dokumen)_'
                        }, { quoted: m });
                        return;
                    } catch (e2) {
                        if (audios.length) {
                            const buffer = await fetchBuffer(audios[0].url, cookie);
                            await denn.sendMessage(m.chat, {
                                audio: buffer,
                                mimetype: 'audio/mpeg',
                                ptt: false
                            }, { quoted: m });
                            return;
                        }
                        throw e2;
                    }
                }
            }

            if (audios.length) {
                const buffer = await fetchBuffer(audios[0].url, cookie);
                await denn.sendMessage(m.chat, {
                    audio: buffer,
                    mimetype: 'audio/mpeg',
                    ptt: false
                }, { quoted: m });
            }
        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *Gagal TikTok*\n\n${err.message || err}\n\n_Pastikan link publik._`,
                { title: 'TikTok Gagal', body: 'Error' }
            );
        }
    }
};
