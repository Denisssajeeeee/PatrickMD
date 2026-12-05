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

const fetchBuffer = async (url, referer = 'https://www.google.com/') => {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: MAX_BYTES,
        headers: { 'User-Agent': UA, 'Referer': referer, 'Accept': '*/*' },
        validateStatus: () => true
    });

    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    
    const buffer = Buffer.from(res.data);
    if (buffer.length < 1024) throw new Error('Buffer terlalu kecil / rusak');
    if (isHtmlBody(buffer)) throw new Error('Server mengembalikan HTML');
    
    return { buffer, contentType: res.headers['content-type'] || '' };
};

export default {
    command: ['aio', 'alldl'],
    category: 'downloader',
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text || !/^https?:\/\//i.test(text.trim())) {
            return sendFakeQuoted(denn, m,
                `📥 *ALL-IN-ONE DOWNLOADER*\n\n` +
                `*Format:* \`${prefix}${command} <link>\`\n` +
                `*Contoh:* \`${prefix}${command} https://vt.tiktok.com/xxxx\`\n\n` +
                `_Didukung: TikTok, Instagram, Facebook, YouTube, Twitter/X, Pinterest, Threads, Dailymotion._`,
                { title: 'AIO Downloader', body: 'Masukkan link' }
            );
        }

        const targetUrl = text.trim();
        const wait = await sendFakeQuoted(denn, m, '⏳ Menganalisis link media...', {
            title: 'AIO Downloader', body: 'Memproses...'
        }).catch(() => null);

        try {
            const data = await scrape(targetUrl);

            let videoUrl = null;
            let audioUrl = null;
            const images = [];

            if (data.videos && data.videos.length > 0) videoUrl = data.videos[0].url;
            if (data.audios && data.audios.length > 0) audioUrl = data.audios[0].url;
            if (data.images && data.images.length > 0) data.images.forEach(img => images.push(img.url));

            if (!videoUrl && images.length === 0 && !audioUrl) {
                throw new Error('Tidak ada media yang ditemukan dari link tersebut.');
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption = `📥 *AIO DOWNLOADER*\n\n` +
                            `👤 *Author:* ${data.author?.name || 'Unknown'}\n` +
                            `📝 *Title:* ${data.title}\n` +
                            `✨ *Request:* ${m.pushName || 'User'}`;

            if (videoUrl) {
                try {
                    const { buffer } = await fetchBuffer(videoUrl);
                    await denn.sendMessage(m.chat, {
                        video: buffer,
                        mimetype: 'video/mp4',
                        caption
                    }, { quoted: m });
                    return;
                } catch (e) {
                    try {
                        const { buffer } = await fetchBuffer(videoUrl);
                        await denn.sendMessage(m.chat, {
                            document: buffer,
                            mimetype: 'video/mp4',
                            fileName: `aio_${Date.now()}.mp4`,
                            caption: `${caption}\n\n_(Dikirim sebagai dokumen)_`
                        }, { quoted: m });
                        return;
                    } catch (e2) {
                        if (audioUrl) {
                            const { buffer } = await fetchBuffer(audioUrl);
                            return denn.sendMessage(m.chat, {
                                audio: buffer,
                                mimetype: 'audio/mpeg',
                                ptt: false,
                                caption
                            }, { quoted: m });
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
                return;
            }

            if (audioUrl) {
                const { buffer } = await fetchBuffer(audioUrl);
                await denn.sendMessage(m.chat, {
                    audio: buffer,
                    mimetype: 'audio/mpeg',
                    ptt: false,
                    fileName: `aio_${Date.now()}.mp3`,
                    caption
                }, { quoted: m });
                return;
            }

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            
            await sendFakeQuoted(denn, m, 
                `❌ *GAGAL MENGUNDUH*\n\n${err.message}\n\n_Pastikan link publik dan bukan private._`, 
                { title: 'AIO Gagal', body: 'Server error' }
            );
        }
    }
};