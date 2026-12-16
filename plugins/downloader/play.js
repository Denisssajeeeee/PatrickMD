/* * Name : YouTube Play
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import yts from 'yt-search';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const XRINA_BASE = 'https://apiii-xrina.my.id/download/play';
const TIKWM_HOSTS = ['https://www.tikwm.com/api/', 'https://tikwm.com/api/'];

function isAudioUrl(u) {
    if (typeof u !== 'string' || !u.startsWith('http')) return false;
    return /\.(mp3|m4a|webm|opus|ogg|mp4|aac)(\?|$)/i.test(u)
        || /\/mp3\b|\/audio\b|mime=audio|token=/i.test(u);
}

function findAudioUrl(obj, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 6) return null;

    if (Array.isArray(obj)) {
        for (const item of obj) {
            if (isAudioUrl(item)) return item;
            if (item && typeof item === 'object') {
                const found = findAudioUrl(item, depth + 1);
                if (found) return found;
            }
        }
        return null;
    }

    const priority = ['media', 'music', 'download', 'downloadUrl', 'download_url', 'url', 'play', 'audio', 'link', 'src'];
    for (const k of priority) {
        const v = obj[k];
        if (Array.isArray(v)) {
            for (const item of v) {
                if (isAudioUrl(item)) return item;
                if (item && typeof item === 'object') {
                    const f = findAudioUrl(item, depth + 1);
                    if (f) return f;
                }
            }
        } else if (isAudioUrl(v)) {
            return v;
        }
    }

    for (const v of Object.values(obj)) {
        if (v && typeof v === 'object') {
            const found = findAudioUrl(v, depth + 1);
            if (found) return found;
        }
    }
    return null;
}

function normalizeAuthor(a) {
    if (!a) return '-';
    if (typeof a === 'string') return a;
    if (typeof a === 'object') return a.nickname || a.name || a.unique_id || a.username || '-';
    return '-';
}

async function fetchXrinaPlay(input) {
    const url = `${XRINA_BASE}?q=${encodeURIComponent(input)}`;
    const res = await axios.get(url, {
        timeout: 30000,
        headers: { 'User-Agent': UA, 'Accept': 'application/json' },
        validateStatus: () => true
    });

    if (res.status !== 200 || !res.data) throw new Error(`xrina HTTP ${res.status}`);

    const j = res.data;
    if (j.status === false || j.success === false || j.error) {
        throw new Error(j.message || j.error || 'xrina error');
    }

    const d = j.data || j.result || j;
    const audioUrl = findAudioUrl(d) || findAudioUrl(j);
    if (!audioUrl) throw new Error('xrina tidak mengembalikan URL audio');

    return {
        title: d.title || d.name || input,
        author: normalizeAuthor(d.author || d.channel || d.uploader),
        duration: d.duration || d.length || '-',
        views: d.views || '-',
        uploaded: d.uploaded || '-',
        thumbnail: d.thumbnail || d.cover || null,
        downloadUrl: audioUrl
    };
}

async function fetchTikWM(url) {
    let lastErr = null;
    for (const host of TIKWM_HOSTS) {
        try {
            const res = await axios.get(host, {
                params: { url, hd: 1 },
                timeout: 20000,
                headers: { 'User-Agent': UA, 'Accept': 'application/json' },
                validateStatus: () => true
            });
            if (res.status === 429) { lastErr = new Error('tikwm 429'); continue; }
            if (res.status !== 200 || !res.data) { lastErr = new Error(`tikwm HTTP ${res.status}`); continue; }
            const j = res.data;
            if (Number(j.code || 0) !== 0) throw new Error(j.msg || 'tikwm error');
            const d = j.data;
            if (!d) throw new Error('tikwm no data');
            const audioUrl = d.music || d.play || d.hdplay || d.wmplay;
            if (!audioUrl) throw new Error('tikwm no audio url');
            return {
                title: d.title || 'TikTok Audio',
                author: normalizeAuthor(d.author),
                duration: '-',
                views: '-',
                uploaded: '-',
                thumbnail: d.cover || d.origin_cover || null,
                downloadUrl: audioUrl
            };
        } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('tikwm gagal');
}

async function getAudioSource(input) {
    try {
        return await fetchXrinaPlay(input);
    } catch (e1) {
        if (/tiktok\.com|vt\.tiktok\.com/i.test(input)) {
            try { return await fetchTikWM(input); } catch (_) {}
        }
        throw e1;
    }
}

async function searchYoutube(query) {
    const results = await yts(query);
    if (!results?.videos?.length) throw new Error('Tidak ditemukan hasil');
    return results.videos.slice(0, 5);
}

async function downloadBuffer(url) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: 100 * 1024 * 1024,
        headers: { 'User-Agent': UA }
    });
    return Buffer.from(res.data);
}

export default {
    command: ['play', 'musik', 'music', 'song'],
    category: 'downloader',
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🎵 *YOUTUBE PLAY*\n\n` +
                `📌 *Cara Pakai:*\n` +
                `> \`${prefix + command} <judul lagu / link youtube>\`\n\n` +
                `💡 *Contoh:*\n` +
                `> \`${prefix + command} Never Gonna Give You Up\`\n` +
                `> \`${prefix + command} https://youtu.be/dQw4w9WgXcQ\``,
                { title: 'YouTube Play', body: 'Cari atau download lagu dari YouTube' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {});

        const isUrl = /youtube\.com|youtu\.be|tiktok\.com/i.test(text);

        if (isUrl) {
            const wait = await sendFakeQuoted(denn, m, '⏳ Memproses audio...', {
                title: 'YouTube Play', body: 'Mengunduh audio...'
            }).catch(() => null);

            try {
                const audioData = await getAudioSource(text.trim());
                await denn.sendMessage(m.chat, { react: { text: '📥', key: m.key } }).catch(() => {});

                const audioBuffer = await downloadBuffer(audioData.downloadUrl);
                const safeTitle = String(audioData.title || 'audio').replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80);
                const filename = `${safeTitle}.mp3`;
                const sizeMB = (audioBuffer.length / (1024 * 1024)).toFixed(1);

                const caption =
                    `🎵 *AUDIO DOWNLOADER*\n\n` +
                    `📌 *Judul:* ${audioData.title}\n` +
                    `👤 *Channel:* ${audioData.author}\n` +
                    `⏱️ *Durasi:* ${audioData.duration}\n` +
                    `👁️ *Views:* ${audioData.views}\n` +
                    `📅 *Upload:* ${audioData.uploaded}\n` +
                    `📦 *Ukuran:* ${sizeMB} MB\n` +
                    `✨ *Request by:* ${m.pushName || 'User'}`;

                if (wait?.key?.id) {
                    try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                }

                let sent = false;

                if (audioBuffer.length <= 20 * 1024 * 1024) {
                    try {
                        await denn.sendMessage(m.chat, {
                            audio: audioBuffer,
                            mimetype: 'audio/mpeg',
                            ptt: false,
                            fileName: filename
                        }, { quoted: m });
                        sent = true;
                    } catch (e) {
                        console.warn('[PLAY] audio send fail:', e.message);
                    }
                }

                if (!sent && audioBuffer.length <= 100 * 1024 * 1024) {
                    try {
                        await denn.sendMessage(m.chat, {
                            document: audioBuffer,
                            mimetype: 'audio/mpeg',
                            fileName: filename,
                            caption
                        }, { quoted: m });
                        sent = true;
                    } catch (e) {
                        console.warn('[PLAY] doc send fail:', e.message);
                    }
                }

                if (!sent) {
                    await sendFakeQuoted(denn, m,
                        `${caption}\n\n` +
                        `⚠️ *Ukuran audio (${sizeMB} MB) terlalu besar.*\n\n` +
                        `📥 *Link Download:*\n${audioData.downloadUrl}`,
                        { title: 'YouTube Play', body: 'File terlalu besar, gunakan link' }
                    );
                }

                await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});

            } catch (e) {
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                console.error('[PLAY Error]', e.message);
                await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
                await sendFakeQuoted(denn, m,
                    `❌ *Gagal memproses lagu:*\n${e.message}`,
                    { title: 'YouTube Play Gagal', body: 'Server sibuk atau link tidak valid' }
                );
            }
            return;
        }

        try {
            const videos = await searchYoutube(text.trim());
            if (!videos.length) {
                await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
                return sendFakeQuoted(denn, m, `❌ Tidak ditemukan lagu untuk: "${text}"`, {
                    title: 'Pencarian Gagal', body: 'Lagu tidak ditemukan'
                });
            }

            let listText = `🎵 *HASIL PENCARIAN YOUTUBE*\n\n`;
            listText += `🔍 *Query:* ${text}\n`;
            listText += `📌 *Ditemukan:* ${videos.length} hasil\n\n`;

            videos.forEach((v, i) => {
                listText += `*${i + 1}. ${v.title}*\n`;
                listText += `   👤 ${v.author?.name || 'YouTube'}\n`;
                listText += `   ⏱️ ${v.timestamp || '-'}\n`;
                listText += `   🔗 ${v.url}\n\n`;
            });

            listText += `_Salin link video di atas, lalu ketik \`${prefix}${command} <link>\` untuk mengunduh._`;

            await sendFakeQuoted(denn, m, listText, {
                title: 'Pencarian YouTube',
                body: `Ditemukan ${videos.length} hasil untuk "${text}"`
            });

            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});

        } catch (error) {
            console.error('[PLAY Search Error]', error);
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
            await sendFakeQuoted(denn, m, `❌ *Gagal mencari lagu:*\n${error.message}`, {
                title: 'Pencarian Gagal', body: 'Server sedang sibuk'
            });
        }
    }
};