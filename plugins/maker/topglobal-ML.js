/* * Name : Top Global ML
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Load lib CommonJS (.cjs)
let generateGlobalCanvas;
try {
    ({ generateGlobalCanvas } = require('../../lib/topglobal.cjs'));
} catch (e) {
    console.error('[TopGlobal] Gagal load lib:', e.message);
}

import { getBuffer } from '../../lib/helper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

export default {
    command: ['topglobal', 'topglobalml'],
    category: 'maker',
    limit: true,
    execute: async (denn, m, { text, prefix, command }) => {
        if (typeof generateGlobalCanvas !== 'function') {
            return sendFakeQuoted(denn, m,
                `❌ *LIB ERROR*\n\n` +
                `File \`lib/topglobal.cjs\` tidak ditemukan atau gagal di-load.\n\n` +
                `_Pastikan file sudah disimpan dengan nama \`.cjs\`._`,
                { title: 'Top Global', body: 'Lib error' }
            );
        }

        const input = (text || '').trim();
        if (!input || !input.includes('|')) {
            return sendFakeQuoted(denn, m,
                `🏆 *TOP GLOBAL ML CANVAS*\n\n` +
                `*Format:*\n` +
                `Reply/kirim foto dengan caption:\n` +
                `\`${prefix}${command} <nama>|<angka>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} Hayabusa|1\`\n` +
                `\`${prefix}${command} Fanny|10\`\n\n` +
                `_Angka = posisi top global (1, 2, 3, ...)_`,
                { title: 'Top Global ML', body: 'Masukkan nama & angka' }
            );
        }

        const [nama, angka] = input.split('|').map(s => s.trim());

        if (!nama || !angka) {
            return sendFakeQuoted(denn, m,
                `❌ *FORMAT SALAH*\n\n` +
                `Format: \`nama|angka\`\n` +
                `Contoh: \`Hayabusa|1\``,
                { title: 'Top Global ML', body: 'Format salah' }
            );
        }
        const imgMsg = m.quoted?.msg || (m.mtype === 'imageMessage' ? m.msg : null);
        const imgMime = imgMsg?.mimetype || '';

        if (!imgMsg || !imgMime.startsWith('image/')) {
            return sendFakeQuoted(denn, m,
                `❌ *FOTO TIDAK ADA*\n\n` +
                `Reply gambar ATAU kirim gambar dengan caption:\n` +
                `\`${prefix}${command} ${nama}|${angka}\``,
                { title: 'Top Global ML', body: 'Foto wajib' }
            );
        }

        const wait = await sendFakeQuoted(denn, m, '⏳ Membuat canvas Top Global...', {
            title: 'Top Global ML', body: 'Memproses...'
        }).catch(() => null);

        try {
            const photoBuffer = await getBuffer(imgMsg, 'image');
            if (!photoBuffer || photoBuffer.length < 100) {
                throw new Error('Gagal mengunduh gambar');
            }

            const result = await generateGlobalCanvas({
                photo: photoBuffer,
                name: nama,
                rank: angka,
                format: 'jpeg',
                quality: 96
            });

            if (!result || result.length < 100) {
                throw new Error('Canvas output kosong');
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const caption =
                `🏆 *TOP GLOBAL ML*\n\n` +
                `👤 *Nama:* ${nama}\n` +
                `🌍 *Rank:* Global No.${angka}\n` +
                `✨ *Request:* ${m.pushName || 'User'}`;

            await denn.sendMessage(m.chat, {
                image: result,
                caption
            }, { quoted: m });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MEMBUAT CANVAS*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Top Global Error', body: 'Error' }
            );
        }
    }
};