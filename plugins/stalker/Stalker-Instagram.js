/* * Name : Instagram Stalker
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const BASE = 'https://apiii-xrina.my.id/stalker/stalk-ig';
const PROXY = process.env.IGSTALK_PROXY || null;
const agent = PROXY ? new HttpsProxyAgent(PROXY) : undefined;

async function fetchStalk(username) {
    const url = `${BASE}?username=${encodeURIComponent(username)}`;
    const res = await axios.get(url, {
        timeout: 20000,
        httpsAgent: agent,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'application/json',
            'Origin': 'https://www.instagram.com',
            'Referer': 'https://www.instagram.com/'
        },
        validateStatus: () => true
    });

    if (res.status !== 200 || !res.data) {
        throw new Error(`API error (HTTP ${res.status})`);
    }

    const body = res.data;
    if (body.status === false || body.success === false || body.error) {
        throw new Error(body.message || body.error || 'API mengembalikan error');
    }

    const d = body.data || body.result || body.user || body;

    const pick = (...keys) => {
        for (const k of keys) {
            if (d[k] !== undefined && d[k] !== null && d[k] !== '') return d[k];
        }
        return null;
    };

    const usernameOut = pick('username', 'userName', 'user_name');
    if (!usernameOut) throw new Error('Akun tidak ditemukan');

    return {
        username: usernameOut,
        fullName: pick('full_name', 'fullName', 'name', 'nickname') || usernameOut,
        avatar: pick('profile_pic_url_hd', 'profile_pic_url', 'profile_pic', 'profilePic', 'avatar', 'profilePicture'),
        verified: !!pick('is_verified', 'verified'),
        private: !!pick('is_private', 'private'),
        business: !!pick('is_business', 'business'),
        category: pick('category', 'category_name', 'business_category') || null,
        bio: pick('biography', 'bio', 'description') || '-',
        externalUrl: pick('external_url', 'externalUrl', 'website', 'link') || null,
        followers: Number(pick('edge_followed_by', 'follower_count', 'followers', 'followersCount', 'followers_count')) || 0,
        following: Number(pick('edge_follow', 'following_count', 'following', 'followingCount', 'following_count')) || 0,
        posts: Number(pick('edge_owner_to_timeline_media', 'post_count', 'posts', 'postsCount', 'media_count', 'posts_count')) || 0,
        profileUrl: pick('profile_url', 'profileUrl') || `https://www.instagram.com/${usernameOut}/`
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
    command: ['igstalk', 'stalkig', 'igprofile'],
    category: 'stalker',
        limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        const input = (text || '').trim();
        if (!input) {
            return sendFakeQuoted(denn, m,
                `📸 *INSTAGRAM STALKER*\n\n*Format:* \`${prefix}${command} <username>\`\n*Contoh:* \`${prefix}${command} prabowo\``,
                { title: 'Instagram Stalker', body: 'Masukkan username Instagram' }
            );
        }

        const username = input
            .replace(/^https?:\/\/(www\.)?instagram\.com\/?/i, '')
            .replace(/^@/, '')
            .split(/[/?#]/)[0]
            .trim();

        if (!username || !/^[A-Za-z0-9._]{1,30}$/.test(username)) {
            return sendFakeQuoted(denn, m,
                `❌ *Username tidak valid.*\n\nHanya huruf, angka, titik, underscore (maks 30 karakter).`,
                { title: 'Username Invalid', body: 'Coba lagi' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });

        try {
            const u = await fetchStalk(username);

            const lines = [
                `╭━━━〔 📸 *INSTAGRAM PROFILE* 〕━━━`,
                `┃ 👤 *Username*  : @${u.username}`,
                `┃ 🏷️ *Nama*      : ${u.fullName}`,
                `┃ ✅ *Verified*  : ${u.verified ? 'Ya' : 'Tidak'}`,
                `┃ 🔒 *Private*   : ${u.private ? 'Ya' : 'Tidak'}`,
                `┃ 💼 *Business*  : ${u.business ? 'Ya' : 'Tidak'}`
            ];

            if (u.category) lines.push(`┃ 🏪 *Kategori*  : ${u.category}`);

            lines.push(
                `┃ 👥 *Followers* : ${fmt(u.followers)}`,
                `┃ 👣 *Following* : ${fmt(u.following)}`,
                `┃ 🖼️ *Posts*     : ${fmt(u.posts)}`,
                `┃ 📝 *Bio*       : ${u.bio}`
            );

            if (u.externalUrl) lines.push(`┃ 🔗 *Link*      : ${u.externalUrl}`);

            lines.push(
                `┃ 🔗 ${u.profileUrl}`,
                `╰━━━━━━━━━━━━━━━━━━━━━━━`,
                ``,
                `✨ *Request:* ${m.pushName || 'User'}`
            );

            const caption = lines.join('\n');

            if (u.avatar && String(u.avatar).startsWith('http')) {
                try {
                    await denn.sendMessage(m.chat, {
                        image: { url: u.avatar },
                        caption
                    }, { quoted: m });
                } catch (_) {
                    await m.reply(caption);
                }
            } else {
                await m.reply(caption);
            }

            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

        } catch (err) {
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            await sendFakeQuoted(denn, m,
                `❌ *Gagal Stalk Instagram*\n\n${err.message || err}\n\n` +
                `_Tips: pastikan username benar & akun tidak di-private._`,
                { title: 'Instagram Stalk Gagal', body: 'Error' }
            );
        }
    }
};