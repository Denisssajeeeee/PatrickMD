/* * Name : Set Welcome
   * type : ESM
   * Creator: DennCode
   * Fitur: Set pesan welcome custom per grup
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
import { saveDatabase } from '../../lib/database.js';

export const DEFAULT_WELCOME = `Halo @user! 👋\nSelamat datang di @group\n\nSemoga betah ya! Jangan lupa baca deskripsi grup.\n\nTotal member sekarang: @count`;

/**
 * Hook yang dipanggil dari index.js saat group-participants.update (action=add)
 */
export const runWelcome = async (denn, update) => {
    try {
        const { id, participants, action } = update;
        if (!id || !id.endsWith('@g.us')) return;
        if (action !== 'add') return;

        const chatDb = global.db?.chats?.[id];
        if (!chatDb || !chatDb.welcome) return;

        const groupMeta = await denn.groupMetadata(id).catch(() => null);
        const groupName = groupMeta?.subject || 'Grup ini';
        const count = groupMeta?.participants?.length || 0;

        for (const user of participants) {
            const jid = typeof user === 'string' ? user : (user.id || user);
            if (!jid) continue;
            const name = String(jid).split('@')[0];
            let text = chatDb.welcomeText || DEFAULT_WELCOME;

            text = text
                .replace(/@user/g, `@${name}`)
                .replace(/@group/g, groupName)
                .replace(/@count/g, String(count))
                .replace(/@desc/g, groupMeta?.desc || '-')
                .replace(/@tanggal/g, new Date().toLocaleDateString('id-ID', {
                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                }));

            await denn.sendMessage(id, { text, mentions: [jid] }).catch(() => {});
        }
    } catch (e) {
        console.error('[Welcome]', e?.message || e);
    }
};

// Daftarkan ke global agar index.js bisa memanggil
if (!global.groupHooks) global.groupHooks = {};
global.groupHooks.welcome = runWelcome;

export default {
    command: ['setwelcome'],
    category: 'group',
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

        if (!db.welcomeText) db.welcomeText = DEFAULT_WELCOME;

        const sub = (args[0] || '').toLowerCase();

        if (!sub || sub === 'cek' || sub === 'status') {
            return sendFakeQuoted(denn, m,
                `👋 *SET WELCOME*\n\n` +
                `Status: ${db.welcome ? '✅ AKTIF' : '❌ MATI'}\n\n` +
                `*Pesan Saat Ini:*\n${db.welcomeText}\n\n` +
                `*Cara Pakai:*\n` +
                `${prefix}setwelcome on - Aktifkan\n` +
                `${prefix}setwelcome off - Matikan\n` +
                `${prefix}setwelcome <teks> - Ganti teks\n` +
                `${prefix}setwelcome preview - Liat contoh\n` +
                `${prefix}setwelcome reset - Balikin ke default\n\n` +
                `*Variabel:*\n@user - Tag member baru\n@group - Nama grup\n@count - Total member\n@desc - Deskripsi grup\n@tanggal - Tanggal hari ini`
            );
        }

        if (sub === 'on' || sub === 'aktif') {
            db.welcome = true;
            saveDatabase();
            return sendFakeQuoted(denn, m, `✅ *Welcome AKTIF!*`);
        }
        if (sub === 'off' || sub === 'mati') {
            db.welcome = false;
            saveDatabase();
            return sendFakeQuoted(denn, m, `❌ *Welcome DIMATIKAN!*`);
        }
        if (sub === 'reset') {
            db.welcomeText = DEFAULT_WELCOME;
            saveDatabase();
            return sendFakeQuoted(denn, m, `✅ Teks welcome dibalikin ke default!`);
        }
        if (sub === 'preview' || sub === 'test') {
            const groupMeta = await denn.groupMetadata(m.chat).catch(() => null);
            let preview = (db.welcomeText || DEFAULT_WELCOME)
                .replace(/@user/g, `@${m.sender.split('@')[0]}`)
                .replace(/@group/g, groupMeta?.subject || 'Nama Grup')
                .replace(/@count/g, String(groupMeta?.participants?.length || 0))
                .replace(/@desc/g, groupMeta?.desc || '-')
                .replace(/@tanggal/g, new Date().toLocaleDateString('id-ID', {
                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                }));
            return denn.sendMessage(m.chat, {
                text: `*PREVIEW WELCOME:*\n\n${preview}`,
                mentions: [m.sender]
            }, { quoted: m });
        }

        if (!text) {
            return sendFakeQuoted(denn, m, `Masukkan teksnya!\nContoh: ${prefix}setwelcome Halo @user selamat datang di @group!`);
        }

        db.welcomeText = text;
        db.welcome = true;
        saveDatabase();
        return sendFakeQuoted(denn, m, `✅ Teks Welcome berhasil diubah & diaktifkan!\n\n*Preview:*\n${text}`);
    }
};
