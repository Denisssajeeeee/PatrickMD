/* PatrickMD · getplugins */
import { sendFakeQuoted } from '../../lib/fakequoted.js';
async function sendCopyButton(denn, m, code, label = '📋 Copy ID Channel') {
    try {
        await denn.sendMessage(m.chat, {
            text: `🆔 *ID Channel:*\n\`${code}\``,
            footer: 'Klik tombol di bawah untuk copy',
            buttons: [
                {
                    name: 'cta_copy',
                    buttonParamsJson: JSON.stringify({
                        display_text: label,
                        copy_code: code
                    })
                }
            ],
            headerType: 1
        }, { quoted: m });
    } catch (e) {
        await denn.sendMessage(m.chat, {
            text: `📋 *Copy ID Channel:*\n\`${code}\``
        }, { quoted: m });
    }
}

export default {
    command: ['idch', 'cekidch'],
    category: 'main',
    execute: async (denn, m, { prefix, command, text }) => {
        console.log('[IDCH] Command dipanggil. Text:', text);
        if (!text) {
            if (m.chat.endsWith('@newsletter')) {
                await sendFakeQuoted(denn, m, 
                    `🆔 *ID CHANNEL INI:*\n\`${m.chat}\``,
                    { title: 'ID Channel', body: 'Berhasil diambil dari chat ini' }
                );
                return sendCopyButton(denn, m, m.chat);
            }
            return sendFakeQuoted(denn, m, 
                `🆔 *CEK ID CHANNEL WHATSAPP*\n\n` +
                `*Format:* ${prefix + command} <link_channel>\n` +
                `*Contoh:* ${prefix + command} https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d`,
                { title: 'Cek ID Channel', body: 'Masukkan link channel WhatsApp' }
            );
        }

        let inviteCode = text.trim();
        const match = text.match(/whatsapp\.com\/channel\/([a-zA-Z0-9_-]+)/i);
        if (match) {
            inviteCode = match[1];
        }
        
        console.log('[IDCH] Mencoba mengambil metadata untuk:', inviteCode);

        const wait = await sendFakeQuoted(denn, m, '⏳ Mengambil ID Channel...', {
            title: 'Cek ID Channel', body: 'Menghubungi server WhatsApp...'
        }).catch(() => null);

        try {
            if (typeof denn.newsletterMetadata !== 'function') {
                throw new Error('Fungsi newsletterMetadata tidak tersedia di Baileys ini.');
            }

            const metadata = await denn.newsletterMetadata("invite", inviteCode);
            console.log('[IDCH] Metadata Response:', JSON.stringify(metadata, null, 2));
            
            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }

            if (!metadata || !metadata.id) {
                throw new Error('Metadata kosong. Pastikan link channel masih aktif / tidak expired.');
            }

            await sendFakeQuoted(denn, m, 
                `✅ *BERHASIL MENGAMBIL ID CHANNEL*\n\n` +
                `📛 *Nama Channel:* ${metadata.name || '-'}\n` +
                `🆔 *ID Channel:* \`${metadata.id}\`\n` +
                `🔗 *Kode Invite:* \`${inviteCode}\``,
                { title: 'ID Channel Ditemukan', body: metadata.name || 'Berhasil diambil' }
            );

            await sendCopyButton(denn, m, metadata.id, '📋 Copy ID Channel');
await sendCopyButton(denn, m, inviteCode, '📋 Copy Kode Invite');

            // Opsional: kalau mau tombol copy kode invite juga, aktifkan baris bawah ini
            // await sendCopyButton(denn, m, inviteCode, '📋 Copy Kode Invite');

        } catch (e) {
            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }
            console.error('[IDCH Error]', e);
            
            await sendFakeQuoted(denn, m, 
                `⚠️ *Gagal mengambil ID lengkap dari server WA.*\n\n` +
                `Namun, kode invite channel-nya adalah:\n\`${inviteCode}\`\n\n` +
                `_Error: ${e.message}_`,
                { title: 'IDCH Parsial', body: 'Hanya kode invite yang didapat' }
            );

            await sendCopyButton(denn, m, inviteCode, '📋 Copy Kode Invite');
        }
    }
};