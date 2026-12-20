/* * Name : Alight Motion Verify Magic Link
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const XRINA_BASE = 'https://apiii-xrina.my.id/tools/am-verify';
const TIMEOUT_MS = 40000;

const fmtDate = (d) => {
    if (!d) return '-';
    try {
        const date = new Date(d);
        if (isNaN(date.getTime())) return String(d);
        return date.toLocaleString('id-ID', {
            day: 'numeric', month: 'long', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    } catch (_) { return String(d); }
};

function parseInput(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;

    if (raw.includes('|')) {
        const [email, ...rest] = raw.split('|').map(v => v.trim());
        return { email, magicLink: rest.join('|').trim() };
    }

    const firstSpace = raw.indexOf(' ');
    if (firstSpace === -1) return { email: raw, magicLink: '' };

    const email = raw.slice(0, firstSpace).trim();
    const magicLink = raw.slice(firstSpace + 1).trim();
    return { email, magicLink };
}

export default {
    command: ['amverify', 'amverif', 'alightverify'],
    category: 'tools',
    help: ['<ᴇᴍᴀɪʟ | ᴍᴀɢɪᴄ ʟɪɴᴋ>'],
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🔐 *ALIGHT MOTION VERIFY*\n\n` +
                `Verifikasi magic link Alight Motion untuk dapat akun Pro/Member.\n\n` +
                `*Format:*\n` +
                `\`${prefix}${command} <email> | <magicLink>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} user@gmail.com | https://alight-creative.firebaseapp.com/...\`\n\n` +
                `_Gunakan pemisah \`|\` agar aman (link punya banyak karakter khusus)._`,
                { title: 'Alight Motion Verify', body: 'Masukkan email + magic link' }
            );
        }

        const parsed = parseInput(text);
        if (!parsed || !parsed.email || !parsed.magicLink) {
            return sendFakeQuoted(denn, m,
                `❌ *FORMAT SALAH*\n\n` +
                `Butuh dua data: email dan magic link.\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} user@gmail.com | https://alight-creative.firebaseapp.com/...\``,
                { title: 'Format Salah', body: 'Butuh email + magic link' }
            );
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(parsed.email)) {
            return sendFakeQuoted(denn, m,
                `❌ *Email tidak valid.*\n\nContoh: \`user@gmail.com\``,
                { title: 'Email Invalid', body: 'Coba lagi' }
            );
        }

        if (!/^https?:\/\//i.test(parsed.magicLink)) {
            return sendFakeQuoted(denn, m,
                `❌ *Magic link tidak valid.*\n\nHarus diawali \`https://\` atau \`http://\`.`,
                { title: 'Link Invalid', body: 'Coba lagi' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {});

        const wait = await sendFakeQuoted(denn, m,
            `⏳ Memverifikasi magic link...\n\n` +
            `📧 *Email:* ${parsed.email}\n` +
            `🔗 *Link:* ${parsed.magicLink.slice(0, 60)}...`,
            { title: 'Alight Motion Verify', body: 'Memproses...' }
        ).catch(() => null);

        try {
            const res = await axios.get(XRINA_BASE, {
                params: {
                    email: parsed.email,
                    magicLink: parsed.magicLink
                },
                timeout: TIMEOUT_MS,
                headers: {
                    'User-Agent': 'Mozilla/5.0',
                    'Accept': 'application/json'
                },
                validateStatus: () => true
            });

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const j = res.data;
            if (!j || j.status !== true || !j.data) {
                throw new Error(j?.message || j?.error || 'Verifikasi gagal');
            }

            const d = j.data;

            const caption =
                `✅ *ALIGHT MOTION VERIFIED*\n\n` +
                `📧 *Email:* ${d.email || parsed.email}\n` +
                `🆔 *UID:* ${d.uid || '-'}\n` +
                `💎 *Plan:* ${d.plan || '-'}\n` +
                `📅 *Valid Until:* ${fmtDate(d.valid_until)}\n` +
                `📊 *Limit:* ${j.limit || '-'}\n\n` +
                `_Request by ${m.pushName || 'User'}_`;

            await denn.sendMessage(m.chat, { text: caption }, { quoted: m });
            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
            await sendFakeQuoted(denn, m,
                `❌ *Gagal Verifikasi:*\n${err.message}\n\n` +
                `_Tips: pastikan email & magic link sama persis dengan yang diterima di inbox._`,
                { title: 'Alight Verify Gagal', body: 'Coba lagi' }
            );
        }
    }
};