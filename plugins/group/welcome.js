import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { saveDatabase } from '../../lib/database.js';

export default {
    command: ['welcome'],
    category: 'group',
    execute: async (denn, m, { text, isOwner, checkAdmin, prefix }) => {
        if (!m.isGroup) {
            return sendFakeQuoted(denn, m, global.msg.group);
        }

        const { isAdmin } = await checkAdmin();
        if (!isAdmin && !isOwner) {
            return sendFakeQuoted(denn, m, global.msg.admin);
        }

        if (!global.db.chats) global.db.chats = {};
        if (!global.db.chats[m.chat]) global.db.chats[m.chat] = {};

        const sub = text?.toLowerCase().trim();

        if (sub === 'on') {
            global.db.chats[m.chat].welcome = true;
            saveDatabase();
            await sendFakeQuoted(denn, m, '✅ Welcome message diaktifkan');
        } else if (sub === 'off') {
            global.db.chats[m.chat].welcome = false;
            saveDatabase();
            await sendFakeQuoted(denn, m, '✅ Welcome message dimatikan');
        } else {
            const status = global.db.chats[m.chat].welcome ? 'AKTIF' : 'MATI';
            await sendFakeQuoted(denn, m,
                `👋 *Welcome:* ${status}\n\n` +
                `Contoh: ${prefix}welcome on / off\n` +
                `Atur teks: ${prefix}setwelcome <teks>`
            );
        }
    }
};
