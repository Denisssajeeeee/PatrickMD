/* * Name : Add Blacklist
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { addBlacklist, isBlacklisted } from '../../lib/blacklist.js';

const resolveTarget = async (denn, m, arg) => {
    if (!arg) return m.chat;
    if (/@g\.us$/i.test(arg)) return arg;
    if (/@s\.whatsapp\.net$/i.test(arg)) return arg;
    if (arg.includes('chat.whatsapp.com/')) {
        const code = arg.split('/').pop().split('?')[0].split(' ')[0];
        try {
            const info = await denn.groupGetInviteInfo(code);
            if (info?.id) return info.id;
        } catch (_) {}
        return null;
    }
    if (/^\d+$/.test(arg)) return arg + '@s.whatsapp.net';
    return null;
};

export default {
    command: ['addblacklist', 'addbl'],
    category: 'owner',
    execute: async (denn, m, { args, prefix, isOwner }) => {
        if (!isOwner) return sendFakeQuoted(denn, m, '❌ Command ini khusus Owner.');

        const arg = args[0] || '';
        const target = await resolveTarget(denn, m, arg);

        if (!target) {
            return sendFakeQuoted(denn, m,
                `🚫 *ADD BLACKLIST*\n\n` +
                `*Format:*\n` +
                `• \`${prefix}addbl\` — Blacklist chat saat ini\n` +
                `• \`${prefix}addbl 120xxx@g.us\` — Blacklist group ID\n` +
                `• \`${prefix}addbl <link_gc>\` — Blacklist dari link grup\n` +
                `• \`${prefix}addbl 628xxx\` — Blacklist DM\n\n` +
                `_Bot tidak akan respon di chat yang di-blacklist._`,
                { title: 'Add Blacklist', body: 'Masukkan target' }
            );
        }

        if (isBlacklisted(target)) {
            return sendFakeQuoted(denn, m, `⚠️ \`${target}\` sudah ada di blacklist.`, {
                title: 'Add Blacklist', body: 'Sudah ada'
            });
        }

        addBlacklist(target, m.sender);

        return sendFakeQuoted(denn, m,
            `✅ *BLACKLIST DITAMBAH*\n\n` +
            `🎯 *Target:* \`${target}\`\n` +
            `🚫 *Bot tidak akan respon di chat ini.*\n\n` +
            `_Gunakan \`${prefix}unbl\` untuk hapus dari blacklist._`,
            { title: 'Add Blacklist', body: 'Sukses' }
        );
    }
};