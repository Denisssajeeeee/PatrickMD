/* * Name : Melolo Category
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const API_BASE = 'https://apiii-xrina.my.id/melolo/category';
const TIMEOUT_MS = 30000;
const MAX_LIMIT = 10;

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'thingproxy', build: (u) => `https://thingproxy.freeboard.io/fetch/${u}` }
];

// ─── FETCH KATEGORI ───
const fetchCategory = async (genre, page = 1) => {
    const apiUrl = `${API_BASE}?genre=${encodeURIComponent(genre)}&page=${page}`;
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

            return { data: json.data, via: proxy.name };
        } catch (e) {
            const msg = e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' ? 'Timeout 30s' : e.message;
            errors.push(`${proxy.name}: ${msg.slice(0, 50)}`);
        }
    }

    throw new Error(`Semua proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

// ─── DOWNLOAD IMAGE ───
const downloadImage = async (url) => {
    if (!url || !/^https?:\/\//i.test(url)) return null;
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

        // Validate image magic bytes
        if (buf[0] === 0xFF && buf[1] === 0xD8) return buf; // JPEG
        if (buf[0] === 0x89 && buf[1] === 0x50) return buf; // PNG
        if (buf.slice(0, 4).toString('ascii') === 'RIFF') return buf; // WEBP
        return null;
    } catch (_) {
        return null;
    }
};

// ─── FORMAT TEXT LIST ───
const formatList = (data, genre, page) => {
    const items = data.items || [];
    if (items.length === 0) {
        return `📭 *Tidak ada drama ditemukan untuk genre "${genre}" di halaman ${page}.*`;
    }

    let txt = `🎬 *DRAMA PENDEK — ${genre.toUpperCase()}*\n`;
    txt += `📄 Halaman ${page} / ${data.total_pages || '?'}\n\n`;

    items.forEach((item, i) => {
        const rating = item.rating ? `⭐ ${item.rating}` : '';
        const genres = (item.genres || []).map(g => g.name).filter(Boolean).join(', ');
        const epCount = item.episode_count ? `📺 ${item.episode_count} Eps` : '';

        txt += `*${i + 1}. ${item.title}*\n`;
        if (rating || epCount) txt += `   ${[rating, epCount].filter(Boolean).join(' • ')}\n`;
        if (genres) txt += `   🏷️ ${genres}\n`;
        if (item.url) txt += `   🔗 ${item.url}\n`;
        txt += `\n`;
    });

    if (data.has_next) {
        txt += `_➡️ Halaman berikutnya: \`${data.next_page}\`_`;
    } else {
        txt += `_✅ Ini halaman terakhir._`;
    }

    return txt.trim();
};

const formatItemCaption = (item, index, total) => {
    const rating = item.rating ? `⭐ Rating: ${item.rating}\n` : '';
    const epCount = item.episode_count ? `📺 Episode: ${item.episode_count}\n` : '';
    const genres = item.genres?.length ? `🏷️ Genre: ${item.genres.map(g => g.name).join(', ')}\n` : '';
    const desc = item.description ? `\n📝 ${item.description.slice(0, 200)}${item.description.length > 200 ? '...' : ''}\n` : '';
    const url = item.url ? `\n🔗 ${item.url}` : '';

    return (
        `🎬 *${item.title}*\n` +
        `📄 ${index + 1}/${total}\n\n` +
        rating + epCount + genres + desc + url
    ).trim();
};

export default {
    command: ['melolo', 'dramapendek', 'shortdrama'],
    category: 'movie',
    execute: async (denn, m, { args, prefix, command }) => {
        const input = (args[0] || '').toLowerCase().trim();

      /* Helper  */
        if (!input || input === 'help') {
            return sendFakeQuoted(denn, m,
                `🎬 *MELOLO — DRAMA PENDEK*\n\n` +
                `*Format:*\n` +
                `• \`${prefix}${command} <genre>\` — List teks\n` +
                `• \`${prefix}${command} <genre> <page>\` — Halaman tertentu\n` +
                `• \`${prefix}${command} <genre> img\` — Kirim dengan thumbnail\n` +
                `• \`${prefix}${command} <genre> <page> img <limit>\` — Full control\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} romance\`\n` +
                `\`${prefix}${command} romance 2\`\n` +
                `\`${prefix}${command} romance img\`\n` +
                `\`${prefix}${command} romance 2 img 5\`\n\n` +
                `*Genre populer:* \`romance\`, \`action\`, \`comedy\`, \`drama\`, \`fantasy\`, \`thriller\`\n\n` +
                `_Mode \`img\`: kirim thumbnail drama (limit default 5, max 10)_`,
                { title: 'Melolo Drama', body: 'Masukkan genre' }
            );
        }

        // ─── PARSE ARGS ───
        // Format: <genre> [page] [img] [limit]
        const imgIndex = args.findIndex(a => a.toLowerCase() === 'img' || a.toLowerCase() === 'image');
        const isImgMode = imgIndex !== -1;
        const beforeImg = isImgMode ? args.slice(0, imgIndex) : args;
        const afterImg = isImgMode ? args.slice(imgIndex + 1) : [];

        const genre = (beforeImg[0] || '').toLowerCase();
        let page = parseInt(beforeImg[1], 10) || 1;
        let limit = parseInt(afterImg[0], 10) || 5;

        if (page < 1) page = 1;
        if (limit < 1) limit = 1;
        if (limit > MAX_LIMIT) limit = MAX_LIMIT;

        if (!genre || genre === 'help') {
            return sendFakeQuoted(denn, m, `❌ Masukkan genre!\n\nContoh: \`${prefix}${command} romance\``);
        }

        const wait = await sendFakeQuoted(denn, m,
            `⏳ Mengambil drama genre *${genre}* halaman ${page}${isImgMode ? ' (mode gambar)' : ''}...`,
            { title: 'Melolo Drama', body: 'Memproses...' }
        ).catch(() => null);

        try {
            const { data, via } = await fetchCategory(genre, page);

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const items = data.items || [];
            if (items.length === 0) {
                return sendFakeQuoted(denn, m,
                    `📭 *Tidak ada drama genre "${genre}" di halaman ${page}.*`,
                    { title: 'Melolo Drama', body: 'Kosong' }
                );
            }
          
            if (isImgMode) {
                const slice = items.slice(0, limit);
                let sentCount = 0;
                let failCount = 0;

                for (let i = 0; i < slice.length; i++) {
                    const item = slice[i];
                    const caption = formatItemCaption(item, i, slice.length);

                    // Coba kirim dengan gambar
                    let sent = false;
                    if (item.cover) {
                        const buf = await downloadImage(item.cover);
                        if (buf) {
                            try {
                                await denn.sendMessage(m.chat, {
                                    image: buf,
                                    caption
                                }, { quoted: i === 0 ? m : undefined });
                                sent = true;
                                sentCount++;
                            } catch (_) {}
                        }
                    }              
                    if (!sent) {
                        try {
                            await sendFakeQuoted(denn, m, caption, {
                                title: 'Melolo Drama',
                                body: `${i + 1}/${slice.length} (tanpa gambar)`
                            });
                            sentCount++;
                        } catch (_) {
                            failCount++;
                        }
                    }
                 
                    if (i < slice.length - 1) {
                        await new Promise(r => setTimeout(r, 800));
                    }
                }

                // Info summary di akhir
                const summary = 
                    `✅ *SELESAI*\n\n` +
                    `🎬 Genre: *${genre}*\n` +
                    `📄 Halaman: ${page} / ${data.total_pages || '?'}\n` +
                    `📦 Terkirim: ${sentCount}/${slice.length}\n` +
                    (failCount > 0 ? `❌ Gagal: ${failCount}\n` : '') +
                    (data.has_next ? `\n_➡️ Halaman berikutnya: \`${prefix}${command} ${genre} ${data.next_page} img\`_` : '\n_✅ Halaman terakhir_');

                return sendFakeQuoted(denn, m, summary, {
                    title: 'Melolo Drama',
                    body: `${sentCount}/${slice.length} drama terkirim`
                });
            }

            const text = formatList(data, genre, page);

            // Jika terlalu panjang
            if (text.length > 3800) {
                const summary =
                    `🎬 *DRAMA PENDEK — ${genre.toUpperCase()}*\n\n` +
                    `📄 Halaman ${page} / ${data.total_pages}\n` +
                    `📦 ${items.length} judul\n\n` +
                    `_Daftar lengkap dikirim sebagai file._`;

                // Kirim thumbnail pertama
                if (items[0]?.cover) {
                    const buf = await downloadImage(items[0].cover);
                    if (buf) {
                        return denn.sendMessage(m.chat, {
                            image: buf,
                            caption: summary,
                            document: Buffer.from(text),
                            mimetype: 'application/octet-stream',
                            fileName: `melolo-${genre}-page${page}.txt`
                        }, { quoted: m }).catch(async () => {
                            // Fallback kalau tidak support image+document
                            await denn.sendMessage(m.chat, { image: buf, caption: summary }, { quoted: m });
                            return denn.sendMessage(m.chat, {
                                document: Buffer.from(text),
                                mimetype: 'text/plain',
                                fileName: `melolo-${genre}-page${page}.txt`
                            });
                        });
                    }
                }

                return denn.sendMessage(m.chat, {
                    document: Buffer.from(text),
                    mimetype: 'text/plain',
                    fileName: `melolo-${genre}-page${page}.txt`,
                    caption: summary
                }, { quoted: m });
            }

            // kirim dengan thumbnail pertama sebagai header
            const textWithThumb = `${text}\n\n_💡 Tip: ketik \`${prefix}${command} ${genre} img\` untuk lihat thumbnail drama._`;

            if (items[0]?.cover) {
                const buf = await downloadImage(items[0].cover);
                if (buf) {
                    return denn.sendMessage(m.chat, {
                        image: buf,
                        caption: textWithThumb
                    }, { quoted: m });
                }
            }

            await sendFakeQuoted(denn, m, textWithThumb, {
                title: 'Melolo Drama',
                body: `${genre.toUpperCase()} • Hal ${page}/${data.total_pages || '?'}`
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MENGAMBIL DRAMA*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Melolo Error', body: 'Server error' }
            );
        }
    }
};