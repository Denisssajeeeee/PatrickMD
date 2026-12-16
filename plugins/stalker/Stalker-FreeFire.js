/* * Name : Free Fire Stalker
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const BASE = 'https://apiii-xrina.my.id/stalker/stalk-ff';
const PROXY = process.env.FFSTALK_PROXY || null;
const agent = PROXY ? new HttpsProxyAgent(PROXY) : undefined;

async function fetchStalk(uid) {
    const url = `${BASE}?uid=${encodeURIComponent(uid)}`;
    const res = await axios.get(url, {
        timeout: 20000,
        httpsAgent: agent,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'application/json',
            'Origin': 'https://www.garena.com',
            'Referer': 'https://www.garena.com/'
        },
        validateStatus: () => true
    });

    if (res.status !== 200 || !res.data) throw new Error(`API error (HTTP ${res.status})`);
    if (res.data.status !== true) throw new Error(res.data.message || 'UID tidak ditemukan');

    const d = res.data.data;
    if (!d || !d.account_info) throw new Error('Data akun tidak ditemukan');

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

const fmtDateTime = (d) => {
    if (!d) return '-';
    const date = new Date(d);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleString('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
};

const pct = (n) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return '-';
    return `${(num * 100).toFixed(1)}%`;
};

export default {
    command: ['ffstalk', 'stalkff', 'ffprofile'],
    category: 'stalker',
        limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        const input = (text || '').trim();

        if (!input) {
            return sendFakeQuoted(denn, m,
                `🎮 *FREE FIRE STALKER*\n\n*Format:* \`${prefix}${command} <UID>\`\n*Contoh:* \`${prefix}${command} 12345678\``,
                { title: 'Free Fire Stalker', body: 'Masukkan UID Free Fire' }
            );
        }

        const uid = input.replace(/[^0-9]/g, '');
        if (!uid || uid.length < 5 || uid.length > 15) {
            return sendFakeQuoted(denn, m,
                `❌ *UID tidak valid.*\n\nUID Free Fire hanya berisi angka (5-15 digit).`,
                { title: 'UID Invalid', body: 'Coba lagi' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });

        try {
            const d = await fetchStalk(uid);
            const a = d.account_info || {};
            const g = d.guild_info || {};
            const p = d.pet_info || {};
            const r = d.rank_stats || {};
            const br = r.br || {};
            const cs = r.cs || {};
            const eq = d.equipped_items || {};
            const ms = d.match_stats || {};
            const mBr = ms.br || {};
            const mCs = ms.cs || {};
            const mSum = ms.summary || {};
            const social = a.social || {};
            const sec = d.security_status || {};

            const lines = [];
            lines.push(`╭━━━〔 🎮 *FREE FIRE PROFILE* 〕━━━`);
            lines.push(`┃ 🆔 *UID*          : ${a.uid || uid}`);
            lines.push(`┃ 🏷️ *Nickname*     : ${a.nickname || '-'}`);
            lines.push(`┃ 🌏 *Region*       : ${a.region || '-'}`);
            lines.push(`┃ ⭐ *Level*        : ${a.level ?? '-'}`);
            lines.push(`┃ ✨ *EXP*          : ${fmt(a.exp)}`);
            lines.push(`┃ ❤️ *Liked*        : ${fmt(a.liked)}`);
            lines.push(`┃ 👑 *Elite Pass*   : ${a.has_elite_pass ? 'Ya' : 'Tidak'}`);
            lines.push(`┃ 💎 *Diamond Cost* : ${fmt(a.diamond_cost)}`);
            lines.push(`┃ 📅 *Dibuat*       : ${fmtDate(a.created_at)}`);
            lines.push(`┃ 🕒 *Login Terakhir*: ${fmtDateTime(a.last_login_at)}`);

            if (social.gender || social.language || social.signature) {
                lines.push(`┃ ───────────────`);
                if (social.gender) lines.push(`┃ ⚥ *Gender*       : ${social.gender}`);
                if (social.language) lines.push(`┃ 🗣️ *Bahasa*       : ${social.language}`);
                if (social.signature) lines.push(`┃ 📝 *Bio*          : ${social.signature}`);
            }

            if (g.in_guild) {
                lines.push(`┃ ───────────────`);
                lines.push(`┃ 🛡️ *Guild*        : ${g.name || '-'}`);
                lines.push(`┃ 🆔 *Guild ID*     : ${g.guild_id || '-'}`);
                lines.push(`┃ 👥 *Members*      : ${g.members || 0}/${g.capacity || 0}`);
                lines.push(`┃ 🏅 *Kapten*       : ${g.is_captain ? 'Ya' : 'Tidak'}`);
            }

            lines.push(`┃ ───────────────`);
            lines.push(`┃ 🎯 *Rank BR*      : ${br.rank_name || '-'} (${fmt(br.points)} RP)`);
            lines.push(`┃ 🏆 *Max Rank BR*  : ${br.max_rank_name || '-'} (${fmt(br.max_points)} RP)`);
            lines.push(`┃ 🔫 *Rank CS*      : ${cs.rank_name || '-'} (${cs.points != null ? cs.points + ' ★' : '-'})`);

            if (p.id) {
                lines.push(`┃ ───────────────`);
                lines.push(`┃ 🐾 *Pet*          : ${p.name || p.skin_name || '-'}`);
                lines.push(`┃ ⭐ *Pet Level*    : ${p.level ?? '-'}`);
                lines.push(`┃ 🎯 *Skill*        : ${p.selected_skill_name || '-'}`);
            }

            const weapons = Array.isArray(eq.weapon_skins) ? eq.weapon_skins.map(w => w.name).filter(Boolean) : [];
            if (weapons.length || eq.avatar?.name || eq.head_pic?.name || eq.banner?.name) {
                lines.push(`┃ ───────────────`);
                if (eq.avatar?.name) lines.push(`┃ 🧑 *Avatar*       : ${eq.avatar.name}`);
                if (eq.head_pic?.name) lines.push(`┃ 🖼️ *Head Pic*     : ${eq.head_pic.name}`);
                if (eq.banner?.name) lines.push(`┃ 🎏 *Banner*       : ${eq.banner.name}`);
                if (weapons.length) lines.push(`┃ 🔫 *Weapon Skin*  : ${weapons.join(', ')}`);
            }

            lines.push(`┃ ───────────────`);
            lines.push(`┃ 📊 *MATCH STATS*`);
            lines.push(`┃ 🎯 *BR*  : ${fmt(mBr.total_matches)} match | ${fmt(mBr.wins)} win | ${fmt(mBr.kills)} kill | ${fmt(mBr.deaths)} mati`);
            lines.push(`┃          KD ${mBr.kd_ratio ?? '-'} | WR ${mBr.win_rate != null ? pct(mBr.win_rate) : '-'} | HS ${fmt(mBr.headshot_kills)}`);
            lines.push(`┃ 🔫 *CS*  : ${fmt(mCs.total_matches)} match | ${fmt(mCs.wins)} win | ${fmt(mCs.kills)} kill | ${fmt(mCs.deaths)} mati`);
            lines.push(`┃          KD ${mCs.kd_ratio ?? '-'} | WR ${mCs.win_rate != null ? pct(mCs.win_rate) : '-'} | MVP ${fmt(mCs.mvp_count)} | Assist ${fmt(mCs.assists)}`);
            lines.push(`┃ 📈 *Total*: ${fmt(mSum.total_matches)} match | ${fmt(mSum.kills)} kill | KD ${mSum.kd_ratio ?? '-'}`);

            lines.push(`┃ ───────────────`);
            lines.push(`┃ 🚨 *Ban Status*   : ${(sec.ban_status || 'unknown').toUpperCase()}`);

            lines.push(`╰━━━━━━━━━━━━━━━━━━━━━━━`);
            lines.push(``);
            lines.push(`✨ *Request:* ${m.pushName || 'User'}`);

            await m.reply(lines.join('\n'));
            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

        } catch (err) {
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            await sendFakeQuoted(denn, m,
                `❌ *Gagal Stalk Free Fire*\n\n${err.message || err}\n\n` +
                `_Tips: pastikan UID benar & akun terdaftar di Garena._`,
                { title: 'FF Stalk Gagal', body: 'Error' }
            );
        }
    }
};