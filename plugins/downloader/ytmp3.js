/* * Name : YouTube MP3 Downloader
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const XRINA_BASE = 'https://apiii-xrina.my.id/download/play';
const TIMEOUT_MS = 300000;

function isAudioUrl(u) {
    if (typeof u !== 'string' || !u.startsWith('http')) return false;
    return /\.(mp3|m4a|webm|opus|ogg|aac)(\?|$)/i.test(u)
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

async function fetchYtmp3(url) {
    const res = await axios.get(XRINA_BASE, {
        params: { q: url },
        timeout: 40000,
        headers: { 'User-Agent': UA, 'Accept': 'application/json' },
        validateStatus: () => true
    });

    if (res.status !== 200 || !res.data) throw new Error(`API error (HTTP ${res.status})`);

    const j = res.data;
    if (j.status === false || j.success === false || j.error) {
        throw new Error(j.message || j.error || 'API mengembalikan error');
    }

    const d = j.data || j.result || j;
    const audioUrl = findAudioUrl(d) || findAudioUrl(j);
    if (!audioUrl) throw new Error('Link audio tidak ditemukan di response API');

    return {
        title: d.title || d.name || 'YouTube Audio',
        author: normalizeAuthor(d.author || d.channel || d.uploader),
        duration: d.duration || '-',
        views: d.views || '-',
        uploaded: d.uploaded || '-',
        thumbnail: d.thumbnail || d.cover || null,
        downloadUrl: audioUrl
    };
}

export default {
    command: ['ytmp3', 'yta', 'ytmp3api'],
    category: 'downloader',
    execute: async (denn, m, { prefix, command, text }) => {
        const work = async () => {
            if (!text) {
                return sendFakeQuoted(denn, m,
                    `🎵 *YOUTUBE MP3 DOWNLOADER*\n\n` +
                    `📌 *Format:* \`${prefix}${command} <link_youtube>\`\n` +
                    `*Contoh:* \`${prefix}${command} https://youtu.be/xxx\``,
                    { title: 'YouTube MP3', body: 'Masukkan link video YouTube' }
                );
            }

            const target = text.trim().split(/\s+/)[0];
            if (!/youtube\.com|youtu\.be/i.test(target)) {
                return sendFakeQuoted(denn, m,
                    `❌ *Link tidak valid.*\n\nPastikan link YouTube yang benar.`,
                    { title: 'Link Invalid', body: 'Coba lagi' }
                );
            }

            await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {});

            const wait = await sendFakeQuoted(denn, m, '⏳ Memproses audio...', {
                title: 'YouTube MP3', body: 'Mengunduh audio, mohon tunggu...'
            }).catch(() => null);

            try {
                const audioData = await fetchYtmp3(target);
                await denn.sendMessage(m.chat, { react: { text: '📥', key: m.key } }).catch(() => {});

                const audioRes = await axios.get(audioData.downloadUrl, {
                    responseType: 'arraybuffer',
                    timeout: 180000,
                    maxContentLength: 100 * 1024 * 1024,
                    headers: { 'User-Agent': UA }
                });

                const audioBuffer = Buffer.from(audioRes.data || []);

                if (wait?.key?.id) {
                    try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                }

                const safeTitle = String(audioData.title || 'audio').replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80) || 'audio';
                const filename = `${safeTitle}.mp3`;
                const sizeMB = (audioBuffer.length / (1024 * 1024)).toFixed(1);

                const caption =
                    `🎵 *YOUTUBE MP3 DOWNLOADER*\n\n` +
                    `📌 *Judul:* ${audioData.title}\n` +
                    `👤 *Channel:* ${audioData.author}\n` +
                    `⏱️ *Durasi:* ${audioData.duration}\n` +
                    `👁️ *Views:* ${audioData.views}\n` +
                    `📅 *Upload:* ${audioData.uploaded}\n` +
                    `📦 *Ukuran:* ${sizeMB} MB\n` +
                    `✨ *Request by:* ${m.pushName || 'User'}`;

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
                    } catch (errAudio) {
                        console.warn('[YTMP3] Gagal kirim mode audio:', errAudio.message);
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
                    } catch (errDoc) {
                        console.warn('[YTMP3] Gagal kirim mode dokumen:', errDoc.message);
                    }
                }

                if (!sent) {
                    await sendFakeQuoted(denn, m,
                        `${caption}\n\n` +
                        `⚠️ *Ukuran audio (${sizeMB} MB) terlalu besar.*\n\n` +
                        `📥 *Link Download:*\n${audioData.downloadUrl}`,
                        { title: 'YouTube MP3', body: 'File terlalu besar, gunakan link' }
                    );
                }

                await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});

            } catch (e) {
                if (wait?.key?.id) {
                    try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                }
                console.error('[YTMP3 ERROR]', e.message);
                await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
                await sendFakeQuoted(denn, m,
                    `❌ *Gagal YTMP3:*\n${e.message || 'Terjadi kesalahan pada server'}`,
                    { title: 'YouTube MP3 Gagal', body: 'Server API sibuk atau video tidak tersedia' }
                );
            }
        };

        let timer = null;
        try {
            await Promise.race([
                work(),
                new Promise((_, reject) => {
                    timer = setTimeout(
                        () => reject(new Error(`Timeout download (${TIMEOUT_MS / 1000} detik)`)),
                        TIMEOUT_MS
                    );
                })
            ]);
        } catch (e) {
            try {
                await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            } catch (_) {}
            try {
                await sendFakeQuoted(denn, m,
                    `❌ *Gagal YTMP3:*\n${e.message}`,
                    { title: 'YouTube MP3 Gagal', body: 'Download timeout' }
                );
            } catch (_) {}
        } finally {
            if (timer) clearTimeout(timer);
        }
    }
};