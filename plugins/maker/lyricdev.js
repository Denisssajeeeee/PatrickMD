/* * Name : Lyrics Dev (Maker)
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Original: AlwaysLennz (Itsuki Nakano MD)
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const TIMEOUT_MS = 180000; // 3 menit, jangan turunin

const react = async (denn, m, emoji) => {
    try {
        await denn.sendMessage(m.chat, { react: { text: emoji, key: m.key } });
    } catch (_) {}
};

const getConfig = () => {
    const base = global.rizkyRohanBaseUrl;
    const key = global.rizkyRohanLyricsApiKey || global.rizkyRohanApiKey;

    if (!base) throw new Error('rizkyRohanBaseUrl belum diisi di settings.js');
    if (!key) throw new Error('rizkyRohanApiKey belum diisi di settings.js');

    return {
        apiUrl: `${base.replace(/\/+$/, '')}/api/lyricsdev`,
        apiKey: key
    };
};

export default {
    command: ['lyricdev', 'lyriccoding'],
    category: 'maker',
    limit: true,
    execute: async (denn, m, { text, prefix, command }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🎤 *LYRICS DEV (Maker)*\n\n` +
                `Buat video lirik dari potongan lagu.\n\n` +
                `*Format:*\n\`${prefix}${command} <judul lagu> | <part>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} rockabye | 00:56 - 01:16\`\n` +
                `\`${prefix}${command} surat cinta untuk starla | 00:20 - 00:50\`\n\n` +
                `*Catatan:*\n` +
                `• Durasi part maksimal **1 menit**\n` +
                `• Format part: \`MM:SS - MM:SS\``,
                { title: 'Lyrics Dev', body: 'Masukkan judul + part' }
            );
        }

        const [title, part] = text.split('|').map(v => v.trim());

        if (!title || !part) {
            return sendFakeQuoted(denn, m,
                `❌ *FORMAT SALAH*\n\n` +
                `Pisahkan judul dan part dengan \`|\`.\n\n` +
                `*Contoh:*\n\`${prefix}${command} rockabye | 00:56 - 01:16\``,
                { title: 'Lyrics Dev', body: 'Butuh format judul | part' }
            );
        }

        const match = part.match(/^(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})$/);
        if (!match) {
            return sendFakeQuoted(denn, m,
                `❌ *FORMAT PART TIDAK VALID*\n\n` +
                `Gunakan format: \`MM:SS - MM:SS\`\n\n` +
                `*Contoh:*\n\`00:56 - 01:16\``,
                { title: 'Lyrics Dev', body: 'Format part salah' }
            );
        }

        const [, sh, sm, eh, em] = match;
        const start = Number(sh) * 60 + Number(sm);
        const end = Number(eh) * 60 + Number(em);

        if (
            Number(sm) >= 60 ||
            Number(em) >= 60 ||
            end <= start ||
            end - start > 60
        ) {
            return sendFakeQuoted(denn, m,
                `❌ *PART TIDAK VALID*\n\n` +
                `• Menit harus < 60\n` +
                `• Waktu akhir > waktu mulai\n` +
                `• Durasi maksimal **1 menit**`,
                { title: 'Lyrics Dev', body: 'Part tidak valid' }
            );
        }

        let config;
        try {
            config = getConfig();
        } catch (e) {
            return sendFakeQuoted(denn, m, `❌ ${e.message}`, {
                title: 'Lyrics Dev', body: 'Config error'
            });
        }

        await react(denn, m, '⏳');

        const wait = await sendFakeQuoted(denn, m,
            `⏳ Sedang memproses video lirik...\n\n` +
            `🎵 *Judul:* ${title}\n` +
            `🎬 *Part:* ${part}\n\n` +
            `_Proses 30-90 detik, mohon tunggu._`,
            { title: 'Lyrics Dev', body: 'Memproses...' }
        ).catch(() => null);

        try {
            const { data } = await axios.get(config.apiUrl, {
                params: {
                    key: config.apiKey,
                    title,
                    part
                },
                timeout: TIMEOUT_MS,
                headers: { 'User-Agent': 'Mozilla/5.0' },
                validateStatus: () => true
            });

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            if (!data?.status || !data?.result?.videoUrl) {
                await react(denn, m, '❌');
                return sendFakeQuoted(denn, m,
                    `❌ *GAGAL MEMBUAT VIDEO LIRIK*\n\n${data?.message || 'Server tidak mengembalikan video.'}`,
                    { title: 'Lyrics Dev', body: 'Gagal' }
                );
            }

            const result = data.result;

            await denn.sendMessage(m.chat, {
                video: { url: result.videoUrl },
                mimetype: 'video/mp4',
                fileName: 'lyricsdev.mp4',
                caption:
                    `🎤 *LYRICS VIDEO*\n\n` +
                    `🎵 *Title:* ${result.titleSong || title}\n` +
                    `👤 *Artist:* ${result.artistsSong || '-'}\n` +
                    `🎬 *Part:* ${result.duration || part}\n\n` +
                    `_Request by ${m.pushName || 'User'}_`
            }, { quoted: m });

            await react(denn, m, '✅');

        } catch (error) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await react(denn, m, '❌');

            const errMsg = error.response?.data?.message || error.message;
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MEMPROSES*\n\n\`\`\`${String(errMsg).slice(0, 300)}\`\`\``,
                { title: 'Lyrics Dev Error', body: 'Error' }
            );
        }
    }
};