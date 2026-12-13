/* * Name : Toggle Goodbye
   * type : ESM
   * Creator: DennCode
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { saveDatabase } from '../../lib/database.js';

export default {
    command: ['goodbye'],
    category: 'group',
    help: ['( On / Off)'],    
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
            global.db.chats[m.chat].goodbye = true;
            saveDatabase();
            await sendFakeQuoted(denn, m, '✅ Goodbye message diaktifkan');
        } else if (sub === 'off') {
            global.db.chats[m.chat].goodbye = false;
            saveDatabase();
            await sendFakeQuoted(denn, m, '✅ Goodbye message dimatikan');
        } else {
            const status = global.db.chats[m.chat].goodbye ? 'AKTIF' : 'MATI';
            await sendFakeQuoted(denn, m,
                `👋 *Goodbye:* ${status}\n\n` +
                `Contoh: ${prefix}goodbye on / off\n` +
                `Atur teks: ${prefix}setgoodbye <teks>`
            );
        }
    }
};
