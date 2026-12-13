/* * Name : Info Gempa BMKG
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const BMKG_URL = 'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json';
const TIMEOUT_MS = 15000;

const fetchGempa = async () => {
    const res = await axios.get(BMKG_URL, {
        timeout: TIMEOUT_MS,
        headers: { 'User-Agent': UA, 'Accept': 'application/json' },
        validateStatus: () => true
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const g = res.data?.Infogempa?.gempa;
    if (!g) throw new Error('Data tidak tersedia');
    return g;
};

const fetchShakemap = async (file) => {
    if (!file) return null;
    try {
        const url = `https://data.bmkg.go.id/DataMKG/TEWS/${file}`;
        const res = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: TIMEOUT_MS,
            maxContentLength: 10 * 1024 * 1024,
            headers: { 'User-Agent': UA, 'Accept': 'image/*' },
            validateStatus: () => true
        });
        if (res.status !== 200) return null;
        const buf = Buffer.from(res.data || []);
        if (buf.length < 1000) return null;
        if (buf[0] === 0xFF && buf[1] === 0xD8) return buf;
        if (buf[0] === 0x89 && buf[1] === 0x50) return buf;
        return null;
    } catch (_) {
        return null;
    }
};

export default {
    command: ['gempa', 'infogempa', 'bmkg'],
    category: 'info',
    execute: async (denn, m) => {
        const wait = await sendFakeQuoted(denn, m, '🌍 Mengambil info gempa terbaru...', {
            title: 'Info Gempa', body: 'Memproses...'
        }).catch(() => null);

        try {
            const g = await fetchGempa();

            const text =
                `┌─ Info Gempa BMKG ─┐\n` +
                `│ Tanggal   : ${g.Tanggal}\n` +
                `│ Waktu     : ${g.Jam}\n` +
                `│ Lintang   : ${g.Lintang}\n` +
                `│ Bujur     : ${g.Bujur}\n` +
                `│ Magnitudo : ${g.Magnitude} SR\n` +
                `│ Kedalaman : ${g.Kedalaman}\n` +
                `│ Wilayah   : ${g.Wilayah}\n` +
                `│ Potensi   : ${g.Potensi}\n` +
                `└────────────────────\n\n` +
                `_Sumber resmi BMKG. Tetap waspada._`;

            const shakemap = await fetchShakemap(g.Shakemap);

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            if (shakemap) {
                return denn.sendMessage(m.chat, {
                    image: shakemap,
                    caption: text
                }, { quoted: m });
            }

            await sendFakeQuoted(denn, m, text, {
                title: 'Info Gempa',
                body: `${g.Magnitude} SR — ${g.Wilayah}`
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL AMBIL INFO GEMPA*\n\n\`${err.message}\``,
                { title: 'Gempa Error', body: 'Server BMKG error' }
            );
        }
    }
};