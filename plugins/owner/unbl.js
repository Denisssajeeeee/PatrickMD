/* * Name : Unblacklist
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { removeBlacklist, isBlacklisted } from '../../lib/blacklist.js';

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
    command: ['unblacklist', 'unbl', 'delbl'],
    category: 'owner',
    execute: async (denn, m, { args, prefix, isOwner }) => {
        if (!isOwner) return sendFakeQuoted(denn, m, '❌ Command ini khusus Owner.');

        const arg = args[0] || '';
        const target = await resolveTarget(denn, m, arg);

        if (!target) {
            return sendFakeQuoted(denn, m,
                `✅ *HAPUS BLACKLIST*\n\n` +
                `*Format:*\n` +
                `• \`${prefix}unbl\` — Hapus chat saat ini dari blacklist\n` +
                `• \`${prefix}unbl 120xxx@g.us\` — Hapus group ID\n` +
                `• \`${prefix}unbl <link_gc>\` — Hapus dari link grup`,
                { title: 'Unblacklist', body: 'Masukkan target' }
            );
        }

        if (!isBlacklisted(target)) {
            return sendFakeQuoted(denn, m, `⚠️ \`${target}\` tidak ada di blacklist.`, {
                title: 'Unblacklist', body: 'Tidak ada'
            });
        }

        removeBlacklist(target);

        return sendFakeQuoted(denn, m,
            `✅ *BLACKLIST DIHAPUS*\n\n` +
            `🎯 *Target:* \`${target}\`\n` +
            `🟢 *Bot akan respon lagi di chat ini.*`,
            { title: 'Unblacklist', body: 'Sukses' }
        );
    }
};