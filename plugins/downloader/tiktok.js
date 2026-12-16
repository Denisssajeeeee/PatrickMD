/* * Name : TikTok Downloader
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_BYTES = 100 * 1024 * 1024;

const TIKWM_HOSTS = [
    'https://www.tikwm.com/api/',
    'https://tikwm.com/api/'
];

const isHtmlBody = (buf) => {
    if (!buf || buf.length < 16) return true;
    const head = buf.slice(0, 512).toString('utf8').toLowerCase();
    return head.includes('<!doctype html') || head.includes('<html') || head.includes('<body');
};

const fetchBuffer = async (url, referer = 'https://www.tiktok.com/') => {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 90000,
        maxContentLength: MAX_BYTES,
        headers: {
            'User-Agent': UA,
            'Referer': referer,
            'Accept': '*/*'
        },
        validateStatus: () => true
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const buffer = Buffer.from(res.data);
    if (buffer.length < 1024) throw new Error('Buffer terlalu kecil');
    if (isHtmlBody(buffer)) throw new Error('Server mengembalikan HTML');
    return buffer;
};

async function fetchTikWM(url) {
    let lastErr = null;

    for (const host of TIKWM_HOSTS) {
        try {
            const res = await axios.get(host, {
                params: { url, hd: 1 },
                timeout: 20000,
                headers: {
                    'User-Agent': UA,
                    'Accept': 'application/json'
                },
                validateStatus: () => true
            });

            if (res.status === 429) {
                lastErr = new Error('Rate limit tikwm (429). Coba lagi nanti.');
                continue;
            }

            if (res.status !== 200 || !res.data) {
                lastErr = new Error(`tikwm HTTP ${res.status}`);
                continue;
            }

            const j = res.data;

            if (Number(j.code || 0) !== 0) {
                const msg = String(j.msg || '').toLowerCase();
                if (msg.includes('pars') || (msg.includes('url') && msg.includes('check'))) {
                    throw new Error('Link TikTok tidak valid atau tidak dapat diproses.');
                }
                throw new Error(j.msg || 'tikwm mengembalikan error');
            }

            if (!j.data) throw new Error('tikwm tidak mengembalikan data');

            return j.data;
        } catch (e) {
            if (e.message?.includes('tidak valid')) throw e;
            lastErr = e;
        }
    }

    throw lastErr || new Error('Gagal menghubungi tikwm');
}

export default {
    command: ['tiktok', 'tt', 'ttdl'],
    category: 'downloader',
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text || !/tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com/i.test(text)) {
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
            const d = await fetchTikWM(text.trim());

            const author = d.author?.nickname || d.author?.unique_id || '-';
            const title = d.title || '-';
            const musicTitle = d.music_info?.title || '-';
            const musicAuthor = d.music_info?.author || '-';

            const videoUrl = d.hdplay || d.play || null;
            const audioUrl = d.music || null;
            const images = Array.isArray(d.images) ? d.images.filter((u) => typeof u === 'string' && u.startsWith('http')) : [];

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption =
                `🎵 *TIKTOK DOWNLOADER*\n\n` +
                `📝 *Title* : ${title}\n` +
                `👤 *Author* : ${author}\n` +
                `🎼 *Music* : ${musicTitle}${musicAuthor && musicAuthor !== '-' ? ` — ${musicAuthor}` : ''}\n` +
                `✨ *Request:* ${m.pushName || 'User'}`;

            if (images.length > 0 && !videoUrl) {
                for (let i = 0; i < images.length; i++) {
                    try {
                        const buf = await fetchBuffer(images[i]);
                        await denn.sendMessage(m.chat, {
                            image: buf,
                            caption: i === 0 ? `${caption}\n\n📸 ${i + 1}/${images.length}` : `📸 ${i + 1}/${images.length}`
                        }, { quoted: i === 0 ? m : undefined });
                    } catch (_) {}
                }
                return;
            }

            if (videoUrl) {
                try {
                    const buffer = await fetchBuffer(videoUrl);
                    await denn.sendMessage(m.chat, {
                        video: buffer,
                        mimetype: 'video/mp4',
                        caption
                    }, { quoted: m });
                    return;
                } catch (e) {
                    try {
                        const buffer = await fetchBuffer(d.play || videoUrl);
                        await denn.sendMessage(m.chat, {
                            document: buffer,
                            mimetype: 'video/mp4',
                            fileName: `tiktok_${d.id || Date.now()}.mp4`,
                            caption: caption + '\n\n_(Dokumen)_'
                        }, { quoted: m });
                        return;
                    } catch (e2) {
                        if (audioUrl) {
                            const buffer = await fetchBuffer(audioUrl);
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

            if (audioUrl) {
                const buffer = await fetchBuffer(audioUrl);
                await denn.sendMessage(m.chat, {
                    audio: buffer,
                    mimetype: 'audio/mpeg',
                    ptt: false
                }, { quoted: m });
                return;
            }

            throw new Error('Media tidak ditemukan dari link tersebut.');

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *Gagal TikTok*\n\n${err.message || err}\n\n_Pastikan link publik._`,
                { title: 'TikTok Gagal', body: 'Error' }
            );
        }
    }
};