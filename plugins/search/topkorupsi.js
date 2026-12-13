/* * Name : Top Korupsi
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_PATH = path.resolve(__dirname, '../../json/topkorupsi.json');

const loadData = () => {
    try {
        if (!fs.existsSync(JSON_PATH)) return [];
        return JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
    } catch (_) {
        return [];
    }
};

const formatRupiah = (num) => {
    const n = Number(num);
    if (!Number.isFinite(n) || n <= 0) return '-';
    if (n >= 1e12) return `Rp ${(n / 1e12).toFixed(2)} T`;
    if (n >= 1e9) return `Rp ${(n / 1e9).toFixed(2)} M`;
    if (n >= 1e6) return `Rp ${(n / 1e6).toFixed(2)} Jt`;
    return `Rp ${n.toLocaleString('id-ID')}`;
};

const formatList = (items, title) => {
    if (!items.length) return '❌ Data tidak ditemukan.';

    let txt = `🏆 *${title}*\n\n`;
    items.forEach((item, i) => {
        txt += `*NO ${i + 1}* — ${item.nama}\n`;
        txt += `├ 👤 *Tersangka:* ${item.tersangka}\n`;
        txt += `├ 🏛️ *Jabatan:* ${item.jabatan}\n`;
        txt += `├ 📂 *Kategori:* ${item.kategori}\n`;
        txt += `├ 💰 *Kerugian:* ${item.kerugian_text || formatRupiah(item.kerugian)}\n`;
        txt += `├ 📅 *Tahun:* ${item.tahun}\n`;
        txt += `└ ⚖️ *Status:* ${item.status}\n\n`;
    });
    return txt.trim();
};

export default {
    command: ['topkorupsi'],
    category: 'search',
    execute: async (denn, m, { args, prefix, command }) => {
        const data = loadData();
        if (!data.length) {
            return sendFakeQuoted(denn, m, '❌ Data top korupsi belum tersedia.', {
                title: 'Top Korupsi', body: 'Data kosong'
            });
        }

        const filter = (args[0] || '').toLowerCase();

        // Filter berdasarkan kategori
        if (filter && filter !== 'all') {
            const categories = [...new Set(data.map(d => d.kategori.toLowerCase()))];
            const matched = categories.find(c => c.includes(filter) || filter.includes(c));

            if (matched) {
                const filtered = data.filter(d => d.kategori.toLowerCase() === matched);
                const text = formatList(filtered, `TOP KORUPSI — ${matched.toUpperCase()}`);

                if (text.length > 3800) {
                    return denn.sendMessage(m.chat, {
                        document: Buffer.from(text),
                        mimetype: 'text/plain',
                        fileName: `topkorupsi-${matched}.txt`,
                        caption: `🏆 Top Korupsi — ${matched} (${filtered.length} kasus)`
                    }, { quoted: m });
                }

                return sendFakeQuoted(denn, m, text, {
                    title: 'Top Korupsi',
                    body: `${matched.toUpperCase()} (${filtered.length} kasus)`
                });
            }

            // Kalau filter tidak match kategori, coba cari nama
            const nameMatch = data.filter(d =>
                d.nama.toLowerCase().includes(filter) ||
                d.tersangka.toLowerCase().includes(filter)
            );

            if (nameMatch.length) {
                const text = formatList(nameMatch, `HASIL PENCARIAN: "${args.join(' ')}"`);
                return sendFakeQuoted(denn, m, text, {
                    title: 'Hasil Pencarian',
                    body: `${nameMatch.length} kasus ditemukan`
                });
            }

            return sendFakeQuoted(denn, m,
                `❌ Tidak ada hasil untuk *${args.join(' ')}*.\n\n` +
                `*Kategori tersedia:*\n${categories.map(c => `• \`${c}\``).join('\n')}\n\n` +
                `_Atau ketik \`${prefix}${command}\` untuk lihat semua._`,
                { title: 'Tidak Ditemukan', body: 'Coba kata kunci lain' }
            );
        }

        // Tampilkan semua
        const text = formatList(data, 'TOP KORUPSI DI INDONESIA');

        // Jika terlalu panjang, kirim sebagai file
        if (text.length > 3800) {
            const summary =
                `🏆 *TOP KORUPSI INDONESIA*\n\n` +
                `📊 Total: ${data.length} kasus\n` +
                `💰 Kerugian terbesar: ${data[0].kerugian_text}\n` +
                `👤 Kasus teratas: ${data[0].nama}\n\n` +
                `_Daftar lengkap dikirim sebagai file._`;

            return denn.sendMessage(m.chat, {
                document: Buffer.from(text),
                mimetype: 'text/plain',
                fileName: `topkorupsi-${Date.now()}.txt`,
                caption: summary
            }, { quoted: m });
        }

        await sendFakeQuoted(denn, m, text, {
            title: 'Top Korupsi Indonesia',
            body: `${data.length} kasus terdata`
        });
    }
};