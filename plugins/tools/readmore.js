/* * Name : Readmore
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { sendFakeQuoted } from '../../lib/fakequoted.js';
const READMORE_CHAR = String.fromCharCode(8206);
const READMORE = READMORE_CHAR.repeat(4001);

export default {
    command: ['readmore', 'rm'],
    category: 'tools',
    execute: async (denn, m, { text, prefix, command }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `📖 *READMORE TEXT*\n\n` +
                `*Format:* \`${prefix}${command} <teks_atas>|<teks_tersembunyi>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} Halo semua|Ini pesan rahasia yang tersembunyi di balik tombol "Read more"\`\n\n` +
                `_Tekan "Read more" untuk melihat teks di bawah._`,
                { title: 'Readmore', body: 'Masukkan teks' }
            );
        }

        const parts = text.split('|');

        if (parts.length < 2) {
            return sendFakeQuoted(denn, m,
                `❌ *FORMAT SALAH*\n\n` +
                `Pisahkan teks atas dan bawah dengan tanda \`|\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} Halo|Pesan rahasia\``,
                { title: 'Readmore', body: 'Butuh pemisah |' }
            );
        }

        const top = parts[0].trim();
        const bottom = parts.slice(1).join('|').trim();

        if (!top || !bottom) {
            return sendFakeQuoted(denn, m,
                `❌ Teks atas dan bawah tidak boleh kosong.`,
                { title: 'Readmore', body: 'Teks kosong' }
            );
        }
        const finalText = `${top}${READMORE}${bottom}`;

        await denn.sendMessage(m.chat, { text: finalText }, { quoted: m });
    }
};