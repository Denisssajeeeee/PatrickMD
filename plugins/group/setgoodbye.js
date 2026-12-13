/* * Name : Set Goodbye
   * type : ESM
   * Creator: DennCode
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { saveDatabase } from '../../lib/database.js';

export const DEFAULT_GOODBYE = `Dadah @user! 👋\nSemoga betah di luar sana ya!\n\nMember tersisa: @count`;

/**
 * Hook yang dipanggil dari index.js saat group-participants.update (action=remove)
 */
export const runGoodbye = async (denn, update) => {
    try {
        const { id, participants, action } = update;
        if (!id || !id.endsWith('@g.us')) return;
        if (action !== 'remove') return;

        const chatDb = global.db?.chats?.[id];
        if (!chatDb || !chatDb.goodbye) return;

        const groupMeta = await denn.groupMetadata(id).catch(() => null);
        const count = groupMeta?.participants?.length || 0;

        for (const user of participants) {
            const jid = typeof user === 'string' ? user : (user.id || user);
            if (!jid) continue;
            const name = String(jid).split('@')[0];
            let text = chatDb.goodbyeText || DEFAULT_GOODBYE;

            text = text
                .replace(/@user/g, `@${name}`)
                .replace(/@group/g, groupMeta?.subject || 'Grup ini')
                .replace(/@count/g, String(count))
                .replace(/@desc/g, groupMeta?.desc || '-')
                .replace(/@tanggal/g, new Date().toLocaleDateString('id-ID', {
                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                }));

            await denn.sendMessage(id, { text, mentions: [jid] }).catch(() => {});
        }
    } catch (e) {
        console.error('[Goodbye]', e?.message || e);
    }
};

if (!global.groupHooks) global.groupHooks = {};
global.groupHooks.goodbye = runGoodbye;

export default {
    command: ['setgoodbye'],
    category: 'group',
    help: [' ᴛᴇᴋs '],    
    group: true,
    admin: true,
    execute: async (denn, m, { prefix, command, args, text, isOwner, checkAdmin }) => {
        if (!m.isGroup) {
            return sendFakeQuoted(denn, m, global.msg?.group || '❌ Fitur ini untuk dalam grup!');
        }

        const { isAdmin } = await checkAdmin();
        if (!isAdmin && !isOwner) {
            return sendFakeQuoted(denn, m, global.msg?.admin || '❌ LU BUKAN ADMIN!');
        }

        if (!global.db.chats) global.db.chats = {};
        if (!global.db.chats[m.chat]) global.db.chats[m.chat] = {};
        const db = global.db.chats[m.chat];

        if (!db.goodbyeText) db.goodbyeText = DEFAULT_GOODBYE;

        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'cek' || sub === 'status') {
            return sendFakeQuoted(denn, m,
                `👋 *SET GOODBYE*\n\n` +
                `Status: ${db.goodbye ? '✅ AKTIF' : '❌ MATI'}\n\n` +
                `*Pesan:* ${db.goodbyeText}\n\n` +
                `${prefix}setgoodbye on/off\n${prefix}setgoodbye <teks>\n${prefix}setgoodbye reset`
            );
        }
        if (sub === 'on') {
            db.goodbye = true;
            saveDatabase();
            return sendFakeQuoted(denn, m, `✅ Goodbye AKTIF!`);
        }
        if (sub === 'off') {
            db.goodbye = false;
            saveDatabase();
            return sendFakeQuoted(denn, m, `❌ Goodbye MATI!`);
        }
        if (sub === 'reset') {
            db.goodbyeText = DEFAULT_GOODBYE;
            saveDatabase();
            return sendFakeQuoted(denn, m, `✅ Teks goodbye dibalikin ke default!`);
        }

        if (!text) return sendFakeQuoted(denn, m, `Masukkan teksnya!`);

        db.goodbyeText = text;
        db.goodbye = true;
        saveDatabase();
        return sendFakeQuoted(denn, m, `✅ Teks Goodbye berhasil diubah & diaktifkan!\n\n${text}`);
    }
};
