/* * Name : Melolo Downloader
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const API_BASE = 'https://apiii-xrina.my.id/melolo/download';
const TIMEOUT_MS = 30000;
const MAX_VIDEO = 100 * 1024 * 1024; // 100 MB (limit WA)

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'thingproxy', build: (u) => `https://thingproxy.freeboard.io/fetch/${u}` }
];

// ─── FETCH API MELOLO ───
const fetchEpisode = async (slug, episode, lang = 'id') => {
    const apiUrl = `${API_BASE}?slug=${encodeURIComponent(slug)}&episode=${episode}&lang=${lang}`;
    const errors = [];

    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(apiUrl), {
                timeout: TIMEOUT_MS,
                headers: {
                    'User-Agent': UA,
                    'Accept': 'application/json, text/plain, */*',
                    'Referer': 'https://apiii-xrina.my.id/',
                    'Origin': 'https://apiii-xrina.my.id'
                },
                validateStatus: () => true,
                maxRedirects: 5
            });

            if (res.status !== 200) {
                errors.push(`${proxy.name}: HTTP ${res.status}`);
                continue;
            }

            const json = res.data;
            if (!json || json.status !== true || !json.data) {
                errors.push(`${proxy.name}: respons tidak valid`);
                continue;
            }

            if (!json.data.stream_url && !json.data.download_url) {
                errors.push(`${proxy.name}: URL stream tidak ada`);
                continue;
            }

            return { data: json.data, via: proxy.name };
        } catch (e) {
            const msg = e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' ? 'Timeout 30s' : e.message;
            errors.push(`${proxy.name}: ${msg.slice(0, 50)}`);
        }
    }

    throw new Error(`Semua proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

// ─── DOWNLOAD VIDEO ───
const downloadVideo = async (url) => {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 180000,
        maxContentLength: MAX_VIDEO + 5 * 1024 * 1024,
        headers: {
            'User-Agent': UA,
            'Referer': 'https://melolo.com/',
            'Origin': 'https://melolo.com',
            'Accept': 'video/mp4,video/*,*/*;q=0.8'
        },
        validateStatus: () => true,
        maxRedirects: 5
    });

    if (res.status !== 200) throw new Error(`Video HTTP ${res.status}`);
    const buf = Buffer.from(res.data || []);
    if (buf.length < 5000) throw new Error('Video terlalu kecil');
    if (buf.slice(4, 8).toString('ascii') !== 'ftyp') throw new Error('Bukan file MP4 valid');

    return buf;
};

// ─── DOWNLOAD THUMBNAIL ───
const downloadThumb = async (url) => {
    if (!url) return null;
    try {
        const res = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 15000,
            maxContentLength: 5 * 1024 * 1024,
            headers: {
                'User-Agent': UA,
                'Referer': 'https://melolo.com/',
                'Accept': 'image/*,*/*;q=0.8'
            },
            validateStatus: () => true
        });
        if (res.status !== 200) return null;
        const buf = Buffer.from(res.data || []);
        if (buf.length < 1000) return null;
        if (buf[0] === 0xFF && buf[1] === 0xD8) return buf;
        if (buf[0] === 0x89 && buf[1] === 0x50) return buf;
        if (buf.slice(0, 4).toString('ascii') === 'RIFF') return buf;
        return null;
    } catch (_) {
        return null;
    }
};

export default {
    command: ['melolodl', 'dlmelolo',],
    category: 'movie',
    limit: true,
    execute: async (denn, m, { args, prefix, command }) => {
        if (!args[0]) {
            return sendFakeQuoted(denn, m,
                `🎬 *MELOLO DOWNLOADER*\n\n` +
                `*Format:* \n` +
                `• \`${prefix}${command} <url> [episode]\`\n` +
                `• \`${prefix}${command} <slug> [episode]\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} https://melolo.com/id/dramas/hate-the-way-i-love-you\`\n` +
                `\`${prefix}${command} https://melolo.com/id/dramas/hate-the-way-i-love-you 5\`\n` +
                `\`${prefix}${command} hate-the-way-i-love-you 3\`\n\n` +
                `_Default: episode 1_`,
                { title: 'Melolo Downloader', body: 'Masukkan URL/slug' }
            );
        }

        const inputUrl = args[0];
        const episode = parseInt(args[1], 10) || 1;

        if (episode < 1) {
            return sendFakeQuoted(denn, m, '❌ Nomor episode minimal 1.');
        }

        // Support: URL penuh atau slug saja
        let slug;
        if (/^https?:\/\//i.test(inputUrl)) {
            slug = inputUrl;
        } else if (/melolo\.com/i.test(inputUrl)) {
            slug = `https://${inputUrl.replace(/^\/+/, '')}`;
        } else {
            slug = `https://melolo.com/id/dramas/${inputUrl.replace(/^\/+/, '').replace(/\/+$/, '')}`;
        }

        const wait = await sendFakeQuoted(denn, m,
            `⏳ Mengambil episode ${episode}...`,
            { title: 'Melolo Downloader', body: 'Memproses...' }
        ).catch(() => null);

        try {
            // 1. Fetch API
            const { data, via } = await fetchEpisode(slug, episode);

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            // 2. Download thumbnail + video paralel
            const status = await sendFakeQuoted(denn, m,
                `📥 *Mengunduh video...*\n\n` +
                `🎬 ${data.series_title}\n` +
                `📺 Episode ${data.episode_number}\n` +
                `📦 Size: ${data.download?.size_mb || '?'} MB\n` +
                `⏱️ URL expires: ${data.expires_in || 300} detik`,
                { title: 'Melolo Downloader', body: 'Downloading' }
            ).catch(() => null);

            const [videoBuf, thumbBuf] = await Promise.all([
                downloadVideo(data.download_url || data.stream_url),
                downloadThumb(data.cover)
            ]);

            if (status?.key?.id) try { await denn.sendMessage(m.chat, { delete: status.key }); } catch (_) {}

            const sizeMB = (videoBuf.length / 1024 / 1024).toFixed(2);

            const caption =
                `🎬 *${data.series_title}*\n` +
                `📺 *Episode ${data.episode_number}*\n` +
                `📦 *Size:* ${sizeMB} MB\n` +
                `🎞️ *Quality:* ${data.qualities?.[0]?.label || '720p'}\n` +
                `🔗 *Watch:* ${data.watch_url || '-'}\n\n` +
                `_Sumber: Melolo (via ${via})_`;

            // 3. Kirim video
            const videoPayload = {
                video: videoBuf,
                mimetype: 'video/mp4',
                fileName: data.download?.filename || `melolo-ep${episode}.mp4`,
                caption
            };

            // Coba kirim dengan thumbnail sebagai jpegThumbnail
            if (thumbBuf) {
                try {
                    await denn.sendMessage(m.chat, {
                        ...videoPayload,
                        jpegThumbnail: thumbBuf
                    }, { quoted: m });
                    return;
                } catch (_) {}
            }

            // Fallback: kirim video saja
            try {
                await denn.sendMessage(m.chat, videoPayload, { quoted: m });
                return;
            } catch (err) {
                // Fallback: kirim sebagai document
                await denn.sendMessage(m.chat, {
                    document: videoBuf,
                    mimetype: 'video/mp4',
                    fileName: data.download?.filename || `melolo-ep${episode}.mp4`,
                    caption: caption + '\n\n_(Dikirim sebagai dokumen karena ukuran/kodek)_'
                }, { quoted: m });
            }

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL DOWNLOAD*\n\n\`\`\`${err.message}\`\`\`\n\n` +
                `_Coba lagi, URL video expired dalam 5 menit._`,
                { title: 'Melolo Error', body: 'Server error' }
            );
        }
    }
};