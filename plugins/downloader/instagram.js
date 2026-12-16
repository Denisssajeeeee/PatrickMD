/* * Name : Instagram Downloader
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { scrape } from '../../lib/scraper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const XRINA_BASE = 'https://apiii-xrina.my.id/download/instagram';

const guessType = (url) => /\.(mp4|mov|webm|mkv)(\?|$)/i.test(url) ? 'video' : 'image';

const downloadMedia = async (url, cookie = null) => {
    const headers = {
        'User-Agent': UA,
        'Referer': 'https://www.instagram.com/'
    };
    if (cookie) headers.Cookie = cookie;
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: 100 * 1024 * 1024,
        headers,
        validateStatus: () => true
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(res.data || []);
    if (buf.length < 100) throw new Error('File kosong');
    return buf;
};

function parseXrinaItems(d) {
    const items = [];
    const raw = d.items || d.medias || d.urls || d.results || [];
    if (Array.isArray(raw)) {
        for (const it of raw) {
            if (typeof it === 'string') {
                items.push({ type: guessType(it), url: it });
            } else if (it && typeof it === 'object') {
                const u = it.url || it.downloadUrl || it.download_url || it.download || it.src || it.link;
                if (u) items.push({ type: it.type || guessType(u), url: u, filename: it.filename });
            }
        }
    }
    if (!items.length && d.url) {
        items.push({ type: d.type || guessType(d.url), url: d.url });
    }
    return items;
}

async function fetchXrinaIg(url) {
    const res = await axios.get(XRINA_BASE, {
        params: { url },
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
    const items = parseXrinaItems(d);
    if (!items.length) throw new Error('xrina tidak mengembalikan media');
    return { items, title: d.title || d.caption || 'Instagram', cookie: null };
}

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

async function resolveIgFallback(url) {
    try {
        const data = await scrape(url);
        const list = [];
        for (const v of data.videos || []) list.push({ type: 'video', url: v.url });
        for (const img of data.images || []) list.push({ type: 'image', url: img.url });
        if (list.length) {
            return { items: list, title: data.title || 'Instagram', cookie: data.session?.cookie || null };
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

async function resolveIg(url) {
    try {
        return await fetchXrinaIg(url);
    } catch (e1) {
        try {
            return await resolveIgFallback(url);
        } catch (e2) {
            throw new Error(e1.message || e2.message || 'Gagal mengambil media Instagram');
        }
    }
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
            await sendFakeQuoted(denn, m, `❌ *Gagal Instagram:*\n${e.message || e}`, {
                title: 'Instagram Gagal', body: 'Link private / tidak valid'
            });
        }
    }
};