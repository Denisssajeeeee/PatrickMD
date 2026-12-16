/* * Name : Delete Message
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';

const isOwnerJid = (jid, m, globalOwner, dynamicOwners) => {
    const num = String(jid || '').split('@')[0].split(':')[0];
    if (!num) return false;
    if (num === String(globalOwner)) return true;
    if (Array.isArray(dynamicOwners) && dynamicOwners.includes(num)) return true;
    if (m?.key?.fromMe) return true;
    return false;
};

export default {
    command: ['delete', 'del', 'hapus'],
    category: 'main',
    execute: async (denn, m, { prefix, command, isOwner, checkAdmin }) => {
        // ─── Validasi: harus reply pesan ───
        if (!m.quoted) {
            return sendFakeQuoted(denn, m,
                `🗑️ *DELETE MESSAGE*\n\n` +
                `*Cara pakai:* Reply pesan yang mau dihapus, lalu ketik \`${prefix}${command}\`\n\n` +
                `*Aturan:*\n` +
                `• *Grup (Admin):* Bisa hapus pesan siapa saja untuk semua orang\n` +
                `• *Grup (Non-Admin):* Hanya bisa hapus pesan sendiri, dan hanya untuk diri sendiri\n` +
                `• *Private:* Hanya bisa hapus pesan bot sendiri\n` +
                `• *Owner:* Bisa hapus pesan apapun`,
                { title: 'Delete', body: 'Reply pesan dulu' }
            );
        }

        // ─── Info pesan yang mau dihapus ───
        const quotedKey = m.quoted.key;
        const quotedSender = m.quoted.sender;
        const quotedFromMe = quotedKey?.fromMe === true;

        // Normalisasi remoteJid (jika LID, pakai chatAlt sebagai fallback)
        const remoteJid = quotedKey?.remoteJid || m.chat;
        const messageId = quotedKey?.id;
        const participant = quotedKey?.participant || quotedSender;

        if (!messageId) {
            return sendFakeQuoted(denn, m, '❌ Pesan tidak punya ID yang valid, tidak bisa dihapus.', {
                title: 'Delete', body: 'ID tidak valid'
            });
        }

        const senderNum = String(m.sender || '').split('@')[0].split(':')[0];
        const quotedNum = String(quotedSender || '').split('@')[0].split(':')[0];
        const isSelf = senderNum === quotedNum || quotedFromMe;

        // ─── Tentukan mode hapus ───
        // Mode "for everyone" (revoke) vs "for me" (hanya sembunyikan dari bot/user)
        let canDeleteForEveryone = false;
        let isAdmin = false;
        let isBotAdmin = false;

        if (m.isGroup) {
            const admin = await checkAdmin();
            isAdmin = admin.isAdmin;
            isBotAdmin = admin.isBotAdmin;

            // Admin grup bisa hapus untuk semua orang (asalkan bot juga admin)
            if ((isAdmin || isOwner) && isBotAdmin) {
                canDeleteForEveryone = true;
            }
            // Owner tanpa bot admin → coba tetap hapus (kadang tetap work)
            else if (isOwner) {
                canDeleteForEveryone = true;
            }
            // Pesan dari bot sendiri → tetap bisa hapus
            else if (quotedFromMe) {
                canDeleteForEveryone = true;
            }
        } else {
            // Private chat
            if (quotedFromMe || isOwner) {
                canDeleteForEveryone = true;
            }
        }

        // ─── Kasus: Non-admin hapus pesan orang lain di grup ───
        if (m.isGroup && !isAdmin && !isOwner && !quotedFromMe && !isSelf) {
            return sendFakeQuoted(denn, m,
                `🚫 *AKSES DITOLAK*\n\n` +
                `Kamu bukan admin grup. Kamu hanya bisa menghapus pesanmu sendiri.\n\n` +
                `_Pesan orang lain hanya bisa dihapus oleh admin grup atau owner bot._`,
                { title: 'Delete', body: 'Bukan admin' }
            );
        }

        // ─── Kasus: Admin tapi bot bukan admin di grup ───
        if (m.isGroup && isAdmin && !isBotAdmin && !isOwner && !quotedFromMe) {
            return sendFakeQuoted(denn, m,
                `⚠️ *BOT BUKAN ADMIN*\n\n` +
                `Untuk menghapus pesan orang lain, bot harus jadi admin grup.\n\n` +
                `_Promote bot jadi admin dulu, lalu coba lagi._`,
                { title: 'Delete', body: 'Bot bukan admin' }
            );
        }

        // ─── Kasus: Private chat, hapus pesan user sendiri (bukan bot) ───
        if (!m.isGroup && !quotedFromMe && !isOwner) {
            return sendFakeQuoted(denn, m,
                `🚫 *TIDAK BISA DIHAPUS*\n\n` +
                `Di private chat, bot hanya bisa menghapus pesannya sendiri.\n\n` +
                `_Pesan kamu di private chat tidak bisa dihapus oleh bot (kecuali oleh kamu sendiri lewat WhatsApp)._`,
                { title: 'Delete', body: 'Private chat' }
            );
        }

        // ─── Eksekusi hapus ───
        const deleteKey = {
            remoteJid: remoteJid,
            fromMe: quotedFromMe,
            id: messageId,
            participant: m.isGroup ? participant : undefined
        };

        try {
            await denn.sendMessage(m.chat, { delete: deleteKey });

            // Konfirmasi hapus (auto hilang setelah 5 detik)
            try {
                const confirm = await sendFakeQuoted(denn, m,
                    `✅ *PESAN DIHAPUS*\n\n` +
                    `🗑️ Pesan dari @${quotedNum || 'user'} berhasil dihapus${m.isGroup ? ' untuk semua orang' : ''}.\n\n` +
                    `_Pesan konfirmasi ini akan hilang dalam 5 detik._`,
                    { title: 'Delete', body: 'Sukses', mentions: [quotedSender || m.sender].filter(Boolean) }
                );

                setTimeout(async () => {
                    try {
                        if (confirm?.key?.id) {
                            await denn.sendMessage(m.chat, { delete: confirm.key });
                        }
                    } catch (_) {}
                }, 5000);
            } catch (_) {}

        } catch (err) {
            // Fallback: coba hapus dari bot sendiri (kalau quoted dari bot)
            if (quotedFromMe) {
                try {
                    await denn.sendMessage(m.chat, { delete: deleteKey });
                    return;
                } catch (_) {}
            }

            const msg = String(err?.message || err);
            let userMsg = `❌ *GAGAL MENGHAPUS*\n\n\`${msg.slice(0, 150)}\``;

            if (/not-authorized|not_admin|forbidden|403/i.test(msg)) {
                userMsg = `❌ *GAGAL MENGHAPUS*\n\n_Bot tidak punya izin._\n\n` +
                    `*Kemungkinan:*\n` +
                    `• Bot bukan admin grup\n` +
                    `• Pesan sudah terlalu lama (> 2 hari)\n` +
                    `• Pesan bukan milik bot`;
            } else if (/not-found|item-not-found/i.test(msg)) {
                userMsg = `❌ *PESAN SUDAH HILANG*\n\n_Pesan mungkin sudah dihapus sebelumnya._`;
            }

            await sendFakeQuoted(denn, m, userMsg, {
                title: 'Delete Gagal', body: 'Error'
            });
        }
    }
};