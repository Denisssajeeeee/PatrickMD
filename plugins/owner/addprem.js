/* * Name : Add Premium
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { setPremium, getPremium } from '../../lib/premiumdb.js';

const parseDuration = (str) => {
    const match = String(str).toLowerCase().match(/^(\d+)([smhdw])$/);
    if (!match) return null;
    const val = parseInt(match[1]);
    const unit = match[2];
    const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };
    return val * multipliers[unit];
};

export default {
    command: ['addprem', 'addpremium'],
    category: 'owner',
    execute: async (denn, m, { args, prefix, isOwner }) => {
        if (!isOwner) {
            return sendFakeQuoted(denn, m, '❌ Command ini khusus Owner.');
        }

        let target = m.mentionedJid?.[0] || m.quoted?.sender;
        let durationArg = '';

        // Jika tidak ada tag/reply, coba ambil nomor dari args[0]
        if (!target && args[0]) {
            const rawNum = args[0].replace(/[^0-9]/g, '');
            if (rawNum) {
                target = rawNum + '@s.whatsapp.net';
                durationArg = args[1];
            }
        } else {
            // Jika pakai tag/reply, durasi ada di args[0]
            durationArg = args[0];
        }

        if (!target) {
            return sendFakeQuoted(denn, m, 
                `❌ Tag user, reply pesannya, atau masukkan nomor!\n\n` +
                `*Format:* \`${prefix}addprem <@tag/628xx> <durasi>\`\n` +
                `*Contoh:* \`${prefix}addprem @user 30d\`\n\n` +
                `*Durasi:* s (detik), m (menit), h (jam), d (hari), w (minggu)`
            );
        }

        if (!durationArg) {
            return sendFakeQuoted(denn, m, '❌ Masukkan durasi! Contoh: `1d`, `12h`, `30m`.');
        }

        const durationMs = parseDuration(durationArg);
        if (!durationMs) {
            return sendFakeQuoted(denn, m, '❌ Format durasi salah! Gunakan `s`, `m`, `h`, `d`, atau `w`.\nContoh: `1d` (1 hari), `12h` (12 jam).');
        }

        const now = Date.now();
        const current = getPremium(target);
        const currentExpired = current?.expired || 0;
        // Jika user sudah premium dan belum expired, tambahkan waktunya
        const baseTime = currentExpired > now ? currentExpired : now;
        const newExpired = baseTime + durationMs;

        setPremium(target, newExpired, {
            addedBy: m.sender,
            duration: durationArg
        });

        const expDate = new Date(newExpired).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
        const targetName = target.split('@')[0];

        await sendFakeQuoted(denn, m, 
            `✅ *BERHASIL MENAMBAHKAN PREMIUM*\n\n` +
            `👤 *Target:* @${targetName}\n` +
            `⏳ *Durasi:* ${durationArg}\n` +
            `📅 *Kedaluwarsa:* ${expDate} (WIB)\n\n` +
            `_Data tersimpan di database/user_premium.json_`,
            { mentions: [target], title: 'Add Premium', body: 'Sukses' }
        );
    }
};
