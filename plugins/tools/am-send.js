/* * Name : Alight Motion Magic Link
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const XRINA_BASE = 'https://apiii-xrina.my.id/tools/am-send';
const TIMEOUT_MS = 30000;

export default {
    command: ['amsend', 'amlink'],
    category: 'tools',
    help: ['<ᴇᴍᴀɪʟ>'],  
    
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🔗 *ALIGHT MOTION MAGIC LINK*\n\n` +
                `Kirim magic link autentikasi Alight Motion ke email kamu.\n\n` +
                `*Format:* \`${prefix}${command} <email>\`\n` +
                `*Contoh:* \`${prefix}${command} user@gmail.com\``,
                { title: 'Alight Motion Magic Link', body: 'Masukkan email' }
            );
        }

        const email = text.trim().toLowerCase();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return sendFakeQuoted(denn, m,
                `❌ *Email tidak valid.*\n\nGunakan format email yang benar, contoh: \`user@gmail.com\``,
                { title: 'Email Invalid', body: 'Coba lagi' }
            );
        }

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {});

        try {
            const res = await axios.get(XRINA_BASE, {
                params: { email },
                timeout: TIMEOUT_MS,
                headers: { 'User-Agent': 'Mozilla/5.0' },
                validateStatus: () => true
            });

            const j = res.data;
            if (!j || j.status !== true) {
                throw new Error(j?.message || 'Gagal mengirim magic link');
            }

            const caption =
                `✅ *MAGIC LINK TERKIRIM*\n\n` +
                `📧 *Email:* ${j.data?.email || email}\n` +
                `📝 *Pesan:* ${j.message}\n` +
                `📊 *Limit:* ${j.limit || '-'}\n\n` +
                `_Cek kotak masuk / folder spam._`;

            await denn.sendMessage(m.chat, { text: caption }, { quoted: m });
            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});

        } catch (err) {
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
            await sendFakeQuoted(denn, m,
                `❌ *Gagal mengirim magic link:*\n${err.message}`,
                { title: 'Alight Motion Gagal', body: 'Coba lagi nanti' }
            );
        }
    }
};