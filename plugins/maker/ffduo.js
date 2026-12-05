/* * Name : Fake FF Duo
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const API_URL = 'https://api.nexadev.my.id/fakeffduo';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const isValidImage = (buf) => {
    if (!buf || buf.length < 100) return false;
    if (buf[0] === 0xFF && buf[1] === 0xD8) return true;
    if (buf[0] === 0x89 && buf[1] === 0x50) return true;
    if (buf.slice(0, 4).toString('ascii') === 'RIFF') return true;
    return false;
};

const fetchFakeFFDuo = async (nick1, nick2) => {
    const res = await axios.get(API_URL, {
        params: { nickname1: nick1, nickname2: nick2 },
        responseType: 'arraybuffer',
        timeout: 45000,
        maxContentLength: 20 * 1024 * 1024,
        headers: { 'User-Agent': UA },
        validateStatus: () => true
    });

    if (res.status !== 200) {
        throw new Error(`Server error (HTTP ${res.status})`);
    }

    const buf = Buffer.from(res.data || []);
    if (!isValidImage(buf)) {
        // Cek apakah response JSON error
        try {
            const json = JSON.parse(buf.toString('utf8'));
            throw new Error(json.message || json.error || 'API tidak mengembalikan gambar');
        } catch (e) {
            if (e.message.includes('API')) throw e;
            throw new Error('Format gambar tidak dikenali');
        }
    }
    return buf;
};

export default {
    command: ['fakeffduo', 'ffduo', 'duoff'],
    category: 'maker',
    limit: true,
    execute: async (denn, m, { args, prefix, command }) => {
        if (!args[0] || !args[1]) {
            return sendFakeQuoted(denn, m,
                `🎮 *FAKE FF DUO MAKER*\n\n` +
                `*Format:* \`${prefix}${command} <nama1> <nama2>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} Denn Lawan\`\n` +
                `\`${prefix}${command} Budi Andi\`\n\n` +
                `_Buat gambar profil duo Free Fire palsu._`,
                { title: 'Fake FF Duo', body: 'Masukkan 2 nama' }
            );
        }

        // Ambil nama1 = args[0], nama2 = sisa args
        // Support nama dengan spasi (misal: "Dark Lord")
        let nick1 = args[0];
        let nick2 = args[1];

        // Kalau ada | sebagai separator, support nama spasi
        const fullText = args.join(' ');
        if (fullText.includes('|')) {
            const [a, b] = fullText.split('|').map(s => s.trim());
            nick1 = a;
            nick2 = b;
        }

        if (!nick1 || !nick2) {
            return sendFakeQuoted(denn, m, 
                `❌ Masukkan 2 nama!\n\n` +
                `*Format:* \`${prefix}${command} <nama1>|<nama2>\`\n` +
                `*Contoh:* \`${prefix}${command} Dark Lord|Pro Player\``,
                { title: 'Format Salah', body: 'Gunakan | untuk spasi' }
            );
        }

        if (nick1.length > 20 || nick2.length > 20) {
            return sendFakeQuoted(denn, m, '❌ Nama maksimal 20 karakter!', {
                title: 'Terlalu Panjang', body: 'Max 20 karakter'
            });
        }

        const wait = await sendFakeQuoted(denn, m, '⏳ Membuat gambar FF Duo...', {
            title: 'Fake FF Duo', body: 'Memproses...'
        }).catch(() => null);

        try {
            const buffer = await fetchFakeFFDuo(nick1, nick2);

            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }

            const caption = 
                `🎮 *FAKE FF DUO*\n\n` +
                `👤 *Player 1:* ${nick1}\n` +
                `👤 *Player 2:* ${nick2}\n` +
                `✨ *Request by:* ${m.pushName || 'User'}`;

            await denn.sendMessage(m.chat, {
                image: buffer,
                caption
            }, { quoted: m });

        } catch (err) {
            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL MEMBUAT GAMBAR*\n\n${err.message}`,
                { title: 'Fake FF Duo Gagal', body: 'Server error' }
            );
        }
    }
};