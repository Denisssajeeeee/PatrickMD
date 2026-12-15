/* * Name : Roblox Stalker
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const BASE = 'https://apiii-xrina.my.id/stalker/stalk-roblox';
const PROXY = process.env.ROBLOXSTALK_PROXY || null;
const agent = PROXY ? new HttpsProxyAgent(PROXY) : undefined;

async function fetchStalk(username) {
    const url = `${BASE}?username=${encodeURIComponent(username)}`;
    const res = await axios.get(url, {
        timeout: 20000,
        httpsAgent: agent,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'application/json',
            'Origin': 'https://www.roblox.com',
            'Referer': 'https://www.roblox.com/'
        },
        validateStatus: () => true
    });

    if (res.status !== 200 || !res.data) throw new Error(`API error (HTTP ${res.status})`);
    if (res.data.status !== true) throw new Error(res.data.message || 'User tidak ditemukan');

    const d = res.data.data;
    if (!d || !d.user) throw new Error('Data user tidak ditemukan');
    if (d.success === false) throw new Error(d.message || 'Gagal mengambil data Roblox');

    return d;
}

const fmt = (n) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return '-';
    if (num >= 1e9) return (num / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (num >= 1e6) return (num / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (num >= 1e3) return (num / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(num);
};

const fmtDate = (d) => {
    if (!d) return '-';
    const date = new Date(d);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const presenceLabel = (type) => {
    switch (type) {
        case 0: return 'Offline';
        case 1: return 'Online';
        case 2: return 'In Game';
        case 3: return 'In Studio';
        default: return 'Unknown';
    }
};

export default {
    command: ['robloxstalk', 'stalkroblox'],
    category: 'stalker',
        limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        const input = (text || '').trim();

        if (!input) {
            return sendFakeQuoted(denn, m,
                `🎮 *ROBLOX STALKER*\n\n*Format:* \`${prefix}${command} <username>\`\n*Contoh:* \`${prefix}${command} denncode\``,
                { title: 'Roblox Stalker', body: 'Masukkan username Roblox' }
            );
        }

        const username = input
            .replace(/^https?:\/\/(www\.)?roblox\.com\/users\/\d+\/profile/i, '')
            .replace(/^@/, '')
            .split(/[/?#]/)[0]
            .trim();

        if (!username || !/^[A-Za-z0-9_]{3,20}$/.test(username)) {
            return sendFakeQuoted(denn, m,
                `❌ *Username tidak valid.*\n\nHanya huruf, angka, underscore (3-20 karakter).`,
                { title: 'Username Invalid', body: 'Coba lagi' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });

        try {
            const d = await fetchStalk(username);
            const u = d.user || {};
            const social = u.social || {};
            const thumb = d.thumbnails || {};
            const presence = d.presence || {};
            const groups = Array.isArray(d.groups) ? d.groups : [];
            const badges = Array.isArray(d.robloxBadges) ? d.robloxBadges : [];
            const favGames = Array.isArray(d.favoriteGames) ? d.favoriteGames : [];

            const lines = [];
            lines.push(`╭━━━〔 🎮 *ROBLOX PROFILE* 〕━━━`);
            lines.push(`┃ 🆔 *ID*          : ${u.id || '-'}`);
            lines.push(`┃ 👤 *Username*    : ${u.name || username}`);
            lines.push(`┃ 🏷️ *Display Name*: ${u.displayName || '-'}`);
            lines.push(`┃ ✅ *Verified*    : ${u.hasVerifiedBadge ? 'Ya' : 'Tidak'}`);
            lines.push(`┃ 🚫 *Banned*      : ${u.isBanned ? 'Ya' : 'Tidak'}`);
            lines.push(`┃ 📅 *Dibuat*      : ${fmtDate(u.created)}`);
            lines.push(`┃ 📝 *Bio*         : ${u.description || '-'}`);
            lines.push(`┃ ───────────────`);
            lines.push(`┃ 👥 *Friends*     : ${fmt(social.friends)}`);
            lines.push(`┃ 👣 *Followers*   : ${fmt(social.followers)}`);
            lines.push(`┃ ➡️ *Following*   : ${fmt(social.followings)}`);
            lines.push(`┃ ───────────────`);
            lines.push(`┃ 🎮 *Presence*    : ${presenceLabel(presence.userPresenceType)}`);
            if (presence.lastLocation) lines.push(`┃ 📍 *Last Location*: ${presence.lastLocation}`);
            lines.push(`┃ ───────────────`);
            lines.push(`┃ 🛡️ *Groups*      : ${groups.length > 0 ? groups.length + ' grup' : '-'}`);
            if (groups.length > 0) {
                const names = groups.slice(0, 3).map(g => g.name).filter(Boolean);
                if (names.length) lines.push(`┃    ${names.join(', ')}${groups.length > 3 ? ' ...' : ''}`);
            }
            lines.push(`┃ 🏅 *Badges*      : ${fmt(badges.length)}`);
            lines.push(`┃ ───────────────`);
            if (favGames.length > 0) {
                lines.push(`┃ 🎯 *Favorite Games* (${favGames.length})`);
                favGames.slice(0, 3).forEach((g, i) => {
                    lines.push(`┃    ${i + 1}. ${g.name || '-'} (${fmt(g.placeVisits)} kunjungan)`);
                });
                if (favGames.length > 3) lines.push(`┃    ... dan ${favGames.length - 3} lainnya`);
            } else {
                lines.push(`┃ 🎯 *Favorite Games* : -`);
            }
            lines.push(`┃ ───────────────`);
            lines.push(`┃ 🔗 ${d.profileUrl || `https://www.roblox.com/users/${u.id}/profile`}`);
            lines.push(`╰━━━━━━━━━━━━━━━━━━━━━━━`);
            lines.push(``);
            lines.push(`✨ *Request:* ${m.pushName || 'User'}`);

            const caption = lines.join('\n');
            const imageUrl = thumb.fullBody || thumb.headshot || thumb.bust || null;

            if (imageUrl && imageUrl.startsWith('http')) {
                await denn.sendMessage(m.chat, {
                    image: { url: imageUrl },
                    caption
                }, { quoted: m });
            } else {
                await m.reply(caption);
            }

            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

        } catch (err) {
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            await sendFakeQuoted(denn, m,
                `❌ *Gagal Stalk Roblox*\n\n${err.message || err}\n\n` +
                `_Tips: pastikan username benar & akun tidak di-private._`,
                { title: 'Roblox Stalk Gagal', body: 'Error' }
            );
        }
    }
};