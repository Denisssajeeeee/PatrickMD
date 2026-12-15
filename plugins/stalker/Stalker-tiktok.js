/* * Name : Tiktok Stalker
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const BASE = 'https://apiii-xrina.my.id/stalker/stalk-tiktok';
const PROXY = process.env.TTSTALK_PROXY || null;
const agent = PROXY ? new HttpsProxyAgent(PROXY) : undefined;

async function fetchStalk(username) {
    const url = `${BASE}?username=${encodeURIComponent(username)}`;
    const res = await axios.get(url, {
        timeout: 20000,
        httpsAgent: agent,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'application/json',
            'Origin': 'https://www.tiktok.com',
            'Referer': 'https://www.tiktok.com/'
        },
        validateStatus: () => true
    });

    if (res.status !== 200 || !res.data || res.data.status !== true) {
        throw new Error(res.data?.message || `API error (HTTP ${res.status})`);
    }

    const d = res.data.data || {};
    if (!d.username) throw new Error('Akun tidak ditemukan');

    return {
        username: d.username,
        nickname: d.nickname || d.username,
        avatar: d.avatar || null,
        verified: !!d.verified,
        private: !!d.isPrivate,
        bio: d.bio || '-',
        followers: Number(d.followers) || 0,
        following: Number(d.following) || 0,
        likes: Number(d.likes) || 0,
        videos: Number(d.videosCount) || 0,
        latest: d.latestVideo ? {
            desc: d.latestVideo.desc || '-',
            likes: Number(d.latestVideo.likes) || 0,
            plays: Number(d.latestVideo.plays) || 0,
            comments: Number(d.latestVideo.comments) || 0,
            shares: Number(d.latestVideo.shares) || 0,
            url: d.latestVideo.url || '-'
        } : null,
        profileUrl: d.profile_url || `https://www.tiktok.com/@${d.username}`
    };
}

const fmt = (n) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return '-';
    if (num >= 1e9) return (num / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (num >= 1e6) return (num / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (num >= 1e3) return (num / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(num);
};

export default {
    command: ['tiktokstalk', 'stalktiktok', 'ttstalk'],
    category: 'stalker',
        limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        const input = (text || '').trim();
        if (!input) {
            return sendFakeQuoted(denn, m,
                `👤 *TIKTOK STALKER*\n\n*Format:* \`${prefix}${command} <username>\`\n*Contoh:* \`${prefix}${command} denncode\``,
                { title: 'TikTok Stalker', body: 'Masukkan username TikTok' }
            );
        }

        const username = input
            .replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '')
            .replace(/^@/, '')
            .split(/[/?#]/)[0]
            .trim();

        if (!username || !/^[A-Za-z0-9._]{1,35}$/.test(username)) {
            return sendFakeQuoted(denn, m,
                `❌ *Username tidak valid.*\n\nHanya huruf, angka, titik, underscore (maks 35 karakter).`,
                { title: 'Username Invalid', body: 'Coba lagi' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });

        try {
            const u = await fetchStalk(username);

            const lines = [
                `╭━━━〔 🎵 *TIKTOK PROFILE* 〕━━━`,
                `┃ 👤 *Username*  : @${u.username}`,
                `┃ 🏷️ *Nama*      : ${u.nickname}`,
                `┃ ✅ *Verified*  : ${u.verified ? 'Ya' : 'Tidak'}`,
                `┃ 🔒 *Private*   : ${u.private ? 'Ya' : 'Tidak'}`,
                `┃ 👥 *Followers* : ${fmt(u.followers)}`,
                `┃ 👣 *Following* : ${fmt(u.following)}`,
                `┃ ❤️ *Likes*     : ${fmt(u.likes)}`,
                `┃ 🎬 *Videos*    : ${fmt(u.videos)}`,
                `┃ 📝 *Bio*       : ${u.bio}`
            ];

            if (u.latest) {
                lines.push(`┃ ───────────────`);
                lines.push(`┃ 🆕 *Video Terbaru*`);
                lines.push(`┃    📝 ${u.latest.desc}`);
                lines.push(`┃    👁️ ${fmt(u.latest.plays)} | ❤️ ${fmt(u.latest.likes)} | 💬 ${fmt(u.latest.comments)} | 🔄 ${fmt(u.latest.shares)}`);
                lines.push(`┃    🔗 ${u.latest.url}`);
            }

            lines.push(`┃ 🔗 ${u.profileUrl}`);
            lines.push(`╰━━━━━━━━━━━━━━━━━━━━━━━`);
            lines.push(``);
            lines.push(`✨ *Request:* ${m.pushName || 'User'}`);

            const caption = lines.join('\n');

            if (u.avatar && u.avatar.startsWith('http')) {
                await denn.sendMessage(m.chat, {
                    image: { url: u.avatar },
                    caption
                }, { quoted: m });
            } else {
                await m.reply(caption);
            }

            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

        } catch (err) {
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            await sendFakeQuoted(denn, m,
                `❌ *Gagal Stalk TikTok*\n\n${err.message || err}\n\n` +
                `_Tips: pastikan username benar & akun tidak di-private._`,
                { title: 'TikTok Stalk Gagal', body: 'Error' }
            );
        }
    }
};