import axios from 'axios';
import { scrape } from '../../lib/scraper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const downloadMedia = async (url, cookie = null) => {
    const headers = {
        'User-Agent': UA,
        'Referer': 'https://www.instagram.com/'
    };
    if (cookie) headers.Cookie = cookie;
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 90000,
        maxContentLength: 100 * 1024 * 1024,
        headers,
        validateStatus: () => true
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(res.data || []);
};

async function fetchViaApi(url) {
    const apiUrl = `${global.jereBaseUrl}/api/downloader/instagram`;
    try {
        const res = await axios.post(apiUrl, { apikey: global.jereApiKey, url }, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 60000
        });
        return res.data;
    } catch (_) {
        const res = await axios.get(apiUrl, {
            params: { apikey: global.jereApiKey, url },
            timeout: 60000,
            headers: { 'User-Agent': UA }
        });
        return res.data;
    }
}

async function resolveIg(url) {
    try {
        const data = await scrape(url);
        const list = [];
        for (const v of data.videos || []) list.push({ type: 'video', url: v.url });
        for (const img of data.images || []) list.push({ type: 'image', url: img.url });
        if (list.length) {
            return {
                items: list,
                title: data.title,
                cookie: data.session?.cookie || null
            };
        }
    } catch (_) {}

    const data = await fetchViaApi(url);
    if (!data || !data.status || !data.result) {
        throw new Error(data?.error || data?.detail || 'Gagal mengambil data Instagram');
    }
    const result = data.result;
    const urls = result.urls || (Array.isArray(result) ? result : [result]);
    const items = [];
    for (const item of urls) {
        const itemUrl = typeof item === 'string' ? item : (item.url || item.downloadUrl || item.download);
        if (!itemUrl) continue;
        const isVideo = /\.(mp4|mov|webm)($|\?)/i.test(itemUrl) || (typeof item === 'object' && item.type === 'video');
        items.push({ type: isVideo ? 'video' : 'image', url: itemUrl });
    }
    if (!items.length) throw new Error('Tidak ada media ditemukan.');
    return { items, title: result.title || 'Instagram', cookie: null };
}

export default {
    command: ['instagram', 'igdl', 'ig', 'igvideo', 'igphoto', 'igreels'],
    category: 'downloader',
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text || !/instagram\.com|instagr\.am/i.test(text)) {
            return sendFakeQuoted(denn, m,
                `📸 *INSTAGRAM DOWNLOADER*\n\n` +
                `*Format:* ${prefix + command} <link_instagram>\n` +
                `*Contoh:* ${prefix + command} https://www.instagram.com/reel/xxxx`,
                { title: 'Instagram Downloader', body: 'Masukkan link Instagram' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {});
        const wait = await sendFakeQuoted(denn, m, '⏳ Memproses media Instagram...', {
            title: 'Instagram Downloader', body: 'Mengunduh...'
        }).catch(() => null);

        try {
            const { items, title, cookie } = await resolveIg(text.trim());
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const caption =
                    `📸 *INSTAGRAM DOWNLOADER*\n\n` +
                    (title ? `📝 ${title}\n` : '') +
                    (items.length > 1 ? `📎 *${i + 1}/${items.length}*\n` : '') +
                    `✨ *Request by:* ${m.pushName || 'User'}`;
                try {
                    const buf = await downloadMedia(item.url, cookie);
                    if (buf.length < 100) throw new Error('File kosong');
                    if (item.type === 'video') {
                        await denn.sendMessage(m.chat, {
                            video: buf,
                            mimetype: 'video/mp4',
                            caption
                        }, { quoted: i === 0 ? m : undefined });
                    } else {
                        await denn.sendMessage(m.chat, {
                            image: buf,
                            caption
                        }, { quoted: i === 0 ? m : undefined });
                    }
                    if (i < items.length - 1) await new Promise(r => setTimeout(r, 1200));
                } catch (_) {
                    await denn.sendMessage(m.chat, {
                        text: `⚠️ Gagal media ke-${i + 1}.\n${item.url}`
                    }, { quoted: m }).catch(() => {});
                }
            }
            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});
        } catch (e) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
            sendFakeQuoted(denn, m, `❌ *Gagal Instagram:*\n${e.message || e}`, {
                title: 'Instagram Gagal', body: 'Link private / tidak valid'
            });
        }
    }
};
