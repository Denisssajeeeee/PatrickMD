/* * Name : YouTube MP4 Downloader
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const XRINA_BASE = 'https://apiii-xrina.my.id/download/ytmp4';

const fmtSize = (s) => {
    if (!s) return '-';
    return String(s).replace(/^≈\s*/, '');
};

async function fetchYtmp4(url) {
    const res = await axios.get(XRINA_BASE, {
        params: { url },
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
    if (!d || (!d.download_url && !Array.isArray(d.formats))) {
        throw new Error('Link video tidak ditemukan di response API');
    }

    return d;
}

function pickFormat(data, quality) {
    const formats = Array.isArray(data.formats) ? data.formats : [];

    const videos = formats.filter((f) => {
        if (!f || !f.url) return false;
        const kind = String(f.kind || '').toLowerCase();
        if (kind === 'audio-only') return false;
        return true;
    });

    if (quality) {
        const q = String(quality).toLowerCase().replace(/p$/, '');
        const byLabel = videos.find((f) => String(f.label || '').toLowerCase().includes(`${q}p`));
        if (byLabel) return byLabel;
    }

    const mp4 = videos.find((f) => /mp4/i.test(f.label || ''));
    if (mp4) return mp4;

    return videos[0] || null;
}

function buildFormatsText(data) {
    const formats = Array.isArray(data.formats) ? data.formats : [];
    const videos = formats.filter((f) => f && f.url && String(f.kind || '').toLowerCase() !== 'audio-only');

    if (!videos.length) return '';

    const lines = ['', '📦 *Kualitas tersedia:*'];
    videos.slice(0, 8).forEach((f) => {
        lines.push(`• ${f.label || '-'}`);
    });
    if (videos.length > 8) lines.push(`• ... dan ${videos.length - 8} lainnya`);
    lines.push('', `_Gunakan:_ \`.ytmp4 <url> <kualitas>\` _contoh: 720_`);
    return lines.join('\n');
}

export default {
    command: ['ytmp4', 'ytv', 'ytmp4api'],
    category: 'downloader',
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🎬 *YOUTUBE MP4 DOWNLOADER*\n\n` +
                `📌 *Format:* \`${prefix}${command} <link> [kualitas]\`\n` +
                `💡 *Contoh:*\n` +
                `• \`${prefix}${command} https://youtu.be/xxxx\`\n` +
                `• \`${prefix}${command} https://youtu.be/xxxx 720\``,
                { title: 'YouTube MP4', body: 'Masukkan link YouTube dan kualitas (opsional)' }
            );
        }

        const parts = text.trim().split(/\s+/);
        const targetUrl = parts[0];
        const qualityArg = parts[1] || null;

        if (!/youtube\.com|youtu\.be/i.test(targetUrl)) {
            return sendFakeQuoted(denn, m,
                `❌ *Link tidak valid.*\n\nPastikan link YouTube yang benar.`,
                { title: 'Link Invalid', body: 'Coba lagi' }
            );
        }

        try {
            await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });
        } catch (_) {}

        let wait = null;
        try {
            wait = await sendFakeQuoted(denn, m, '⏳ Memproses video...', {
                title: 'YouTube MP4', body: 'Mengunduh video, mohon tunggu...'
            });
        } catch (_) {}

        try {
            const data = await fetchYtmp4(targetUrl);
            const chosen = pickFormat(data, qualityArg);

            if (!chosen || !chosen.url) {
                throw new Error('Format video tidak tersedia');
            }

            const title = data.title || 'YouTube Video';
            const safeTitle = String(title).replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 60) || 'video';
            const isWebm = /webm/i.test(chosen.label || '') || /webm/i.test(chosen.url || '');
            const ext = isWebm ? 'webm' : 'mp4';
            const mimetype = isWebm ? 'video/webm' : 'video/mp4';

            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }

            const caption =
                `🎬 *YOUTUBE MP4 DOWNLOADER*\n\n` +
                `📌 *Judul:* ${title}\n` +
                `📺 *Kualitas:* ${chosen.label || '-'}\n` +
                `📦 *Ukuran:* ${fmtSize(chosen.size)}\n` +
                `✨ *Request by:* ${m.pushName || 'User'}`;

            try {
                await denn.sendMessage(m.chat, {
                    video: { url: chosen.url },
                    caption,
                    fileName: `${safeTitle}.${ext}`,
                    mimetype
                }, { quoted: m });
            } catch (e1) {
                try {
                    await denn.sendMessage(m.chat, {
                        document: { url: chosen.url },
                        fileName: `${safeTitle}.${ext}`,
                        mimetype,
                        caption
                    }, { quoted: m });
                } catch (e2) {
                    const fallback = data.download_url || (data.formats?.[0]?.url);
                    if (fallback) {
                        await sendFakeQuoted(denn, m,
                            `${caption}\n\n📥 *Link Download:*\n${fallback}`,
                            { title: 'YouTube MP4', body: 'Gunakan link jika gagal upload' }
                        );
                    } else {
                        throw e2;
                    }
                }
            }

            try {
                await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
            } catch (_) {}

        } catch (e) {
            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }
            try {
                await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            } catch (_) {}

            await sendFakeQuoted(denn, m,
                `❌ *Gagal YTMP4:*\n${e.message || 'Terjadi kesalahan pada server'}`,
                { title: 'YouTube MP4 Gagal', body: 'Server API sibuk atau video tidak tersedia' }
            );
        }
    }
};