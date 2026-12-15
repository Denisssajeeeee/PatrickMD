/* * Name : GitHub Stalker
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const BASE = 'https://apiii-xrina.my.id/stalker/stalk-gh';
const PROXY = process.env.GHSTALK_PROXY || null;
const agent = PROXY ? new HttpsProxyAgent(PROXY) : undefined;

async function fetchStalk(username) {
    const url = `${BASE}?username=${encodeURIComponent(username)}`;
    const res = await axios.get(url, {
        timeout: 20000,
        httpsAgent: agent,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'application/json',
            'Origin': 'https://github.com',
            'Referer': 'https://github.com/'
        },
        validateStatus: () => true
    });

    if (res.status !== 200 || !res.data) throw new Error(`API error (HTTP ${res.status})`);
    if (res.data.status !== true) throw new Error(res.data.message || 'User tidak ditemukan');

    const d = res.data.data;
    if (!d || !d.user) throw new Error('Data user tidak ditemukan');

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

export default {
    command: ['ghstalk', 'stalkgh', 'githubstalk', 'githubstalker'],
    category: 'stalker',
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        const input = (text || '').trim();

        if (!input) {
            return sendFakeQuoted(denn, m,
                `🐙 *GITHUB STALKER*\n\n*Format:* \`${prefix}${command} <username>\`\n*Contoh:* \`${prefix}${command} PatrickMD\``,
                { title: 'GitHub Stalker', body: 'Masukkan username GitHub' }
            );
        }

        const username = input
            .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
            .replace(/^@/, '')
            .split(/[/?#]/)[0]
            .trim();

        if (!username || !/^[A-Za-z0-9-]{1,39}$/.test(username)) {
            return sendFakeQuoted(denn, m,
                `❌ *Username tidak valid.*\n\nHanya huruf, angka, dan hyphen (maks 39 karakter).`,
                { title: 'Username Invalid', body: 'Coba lagi' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });

        try {
            const d = await fetchStalk(username);
            const u = d.user || {};
            const stats = d.stats || {};
            const repos = Array.isArray(d.repositories) ? d.repositories : [];
            const languages = Array.isArray(stats.languages) ? stats.languages : [];

            const lines = [];
            lines.push(`╭━━━〔 🐙 *GITHUB PROFILE* 〕━━━`);
            lines.push(`┃ 🆔 *ID*          : ${u.id || '-'}`);
            lines.push(`┃ 👤 *Login*       : ${u.login || username}`);
            lines.push(`┃ 🏷️ *Nama*        : ${u.name || '-'}`);
            lines.push(`┃ 🏢 *Company*     : ${u.company || '-'}`);
            lines.push(`┃ 📍 *Location*    : ${u.location || '-'}`);
            lines.push(`┃ 📝 *Bio*         : ${u.bio || '-'}`);
            lines.push(`┃ 🔗 *Blog*        : ${u.blog || '-'}`);
            lines.push(`┃ 🐦 *Twitter*     : ${u.twitter_username ? '@' + u.twitter_username : '-'}`);
            lines.push(`┃ 📧 *Email*       : ${u.email || '-'}`);
            lines.push(`┃ 📅 *Dibuat*      : ${fmtDate(u.created_at)}`);
            lines.push(`┃ 🔄 *Update*      : ${fmtDate(u.updated_at)}`);
            lines.push(`┃ ───────────────`);
            lines.push(`┃ 📦 *Public Repos*: ${fmt(u.public_repos)}`);
            lines.push(`┃ 📝 *Public Gists*: ${fmt(u.public_gists)}`);
            lines.push(`┃ 👥 *Followers*   : ${fmt(u.followers)}`);
            lines.push(`┃ ➡️ *Following*   : ${fmt(u.following)}`);
            lines.push(`┃ ───────────────`);
            lines.push(`┃ 📊 *STATISTIK*`);
            lines.push(`┃    ⭐ Total Stars : ${fmt(stats.total_stars)}`);
            lines.push(`┃    🍴 Total Forks : ${fmt(stats.total_forks)}`);
            lines.push(`┃    📦 Total Repos : ${fmt(stats.total_repos)}`);

            if (languages.length > 0) {
                lines.push(`┃ ───────────────`);
                lines.push(`┃ 💻 *Bahasa*`);
                languages.slice(0, 5).forEach(lang => {
                    const name = typeof lang === 'string' ? lang : (lang.name || lang.language || '-');
                    lines.push(`┃    • ${name}`);
                });
                if (languages.length > 5) lines.push(`┃    ... dan ${languages.length - 5} lainnya`);
            }

            if (repos.length > 0) {
                lines.push(`┃ ───────────────`);
                lines.push(`┃ 📁 *Repositori Terbaru*`);
                repos.slice(0, 3).forEach((r, i) => {
                    lines.push(`┃    ${i + 1}. ${r.name || '-'}`);
                    if (r.description) lines.push(`┃       ${r.description.slice(0, 60)}${r.description.length > 60 ? '...' : ''}`);
                    if (r.language) lines.push(`┃       💻 ${r.language} | ⭐ ${fmt(r.stargazers_count)} | 🍴 ${fmt(r.forks_count)}`);
                });
                if (repos.length > 3) lines.push(`┃    ... dan ${repos.length - 3} lainnya`);
            }

            lines.push(`┃ ───────────────`);
            lines.push(`┃ 🔗 ${u.html_url || `https://github.com/${u.login}`}`);
            lines.push(`╰━━━━━━━━━━━━━━━━━━━━━━━`);
            lines.push(``);
            lines.push(`✨ *Request:* ${m.pushName || 'User'}`);

            const caption = lines.join('\n');

            if (u.avatar_url && String(u.avatar_url).startsWith('http')) {
                await denn.sendMessage(m.chat, {
                    image: { url: u.avatar_url },
                    caption
                }, { quoted: m });
            } else {
                await m.reply(caption);
            }

            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

        } catch (err) {
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            await sendFakeQuoted(denn, m,
                `❌ *Gagal Stalk GitHub*\n\n${err.message || err}\n\n` +
                `_Tips: pastikan username GitHub benar._`,
                { title: 'GitHub Stalk Gagal', body: 'Error' }
            );
        }
    }
};