/* * Name : Delete Premium
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { delPremium, getPremium } from '../../lib/premiumdb.js';

export default {
    command: ['delprem', 'delpremium'],
    category: 'owner',
    execute: async (denn, m, { args, prefix, isOwner }) => {
        if (!isOwner) {
            return sendFakeQuoted(denn, m, '❌ Command ini khusus Owner.');
        }

        let target = m.mentionedJid?.[0] || m.quoted?.sender;

        if (!target && args[0]) {
            const rawNum = args[0].replace(/[^0-9]/g, '');
            if (rawNum) target = rawNum + '@s.whatsapp.net';
        }

        if (!target) {
            return sendFakeQuoted(denn, m, 
                `❌ Tag user, reply pesannya, atau masukkan nomor!\n\n` +
                `*Format:* \`${prefix}delprem <@tag/628xx>\``
            );
        }

        if (!getPremium(target)) {
            return sendFakeQuoted(denn, m, `❌ User @${target.split('@')[0]} bukan pengguna premium.`, { mentions: [target] });
        }

        delPremium(target);

        await sendFakeQuoted(denn, m, 
            `✅ *PREMIUM DICABUT*\n\n` +
            `👤 *Target:* @${target.split('@')[0]}\n` +
            `_Akses premium telah dihapus dari database/user_premium.json_`,
            { mentions: [target], title: 'Delete Premium', body: 'Sukses' }
        );
    }
};
