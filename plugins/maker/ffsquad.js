/* * Name : FF Squad Canvas
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const XRINA_BASE = 'https://apiii-xrina.my.id/canvas/ffsquad';
const TIMEOUT_MS = 120000;
const MAX_BYTES = 50 * 1024 * 1024;

function parseSquad(text) {
    const names = String(text || '')
        .split('|')
        .map(s => s.trim())
        .filter(Boolean);
    return names;
}

async function callApi(names) {
    const params = {};
    names.slice(0, 4).forEach((name, i) => {
        params[`name${i + 1}`] = name;
    });

    const res = await axios.get(XRINA_BASE, {
        params,
        responseType: 'arraybuffer',
        timeout: TIMEOUT_MS,
        maxContentLength: MAX_BYTES,
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': '*/*' },
        validateStatus: () => true
    });

    if (res.status !== 200) throw new Error(`API error (HTTP ${res.status})`);

    const ct = String(res.headers['content-type'] || '').toLowerCase();
    const buf = Buffer.from(res.data || []);

    if (ct.includes('application/json')) {
        let j;
        try { j = JSON.parse(buf.toString()); } catch (_) { throw new Error('Response JSON tidak valid'); }
        if (j.status === false || j.success === false) {
            throw new Error(j.message || j.error || 'API mengembalikan error');
        }
        const d = j.data || j.result || j;
        const url = d.url || d.imageUrl || d.download_url || d.downloadUrl;
        if (!url) throw new Error('API tidak mengembalikan URL gambar');
        return { kind: 'url', url };
    }

    if (buf.length < 500) throw new Error('Response gambar terlalu kecil');

    const kind = ct.startsWith('image/') || ct.includes('image') ? 'image' : 'document';
    return { kind: 'buffer', buffer: buf, contentType: ct, mediaKind: kind };
}

async function sendMedia(denn, m, media, caption) {
    if (media.kind === 'url') {
        await denn.sendMessage(m.chat, {
            image: { url: media.url },
            caption
        }, { quoted: m });
        return;
    }

    if (media.mediaKind === 'image') {
        await denn.sendMessage(m.chat, {
            image: media.buffer,
            caption
        }, { quoted: m });
    } else {
        await denn.sendMessage(m.chat, {
            document: media.buffer,
            mimetype: media.contentType || 'application/octet-stream',
            fileName: `ffsquad_${Date.now()}`,
            caption
        }, { quoted: m });
    }
}

export default {
    command: ['ffsquad'],
    category: 'maker',
    execute: async (denn, m, { prefix, command, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🎮 *FF SQUAD CANVAS*\n\n` +
                `Buat kanvas squad Free Fire dari 4 nama.\n\n` +
                `*Format:*\n` +
                `\`${prefix}${command} nama1 | nama2 | nama3 | nama4\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} denncode | fulano | fulan | patrick\``,
                { title: 'FF Squad Canvas', body: 'Masukkan 4 nama' }
            );
        }

        const names = parseSquad(text);
        if (names.length < 4) {
            return sendFakeQuoted(denn, m,
                `❌ *Nama kurang.*\n\n` +
                `Butuh tepat 4 nama dipisah \`|\`.\n` +
                `Kamu mengirim ${names.length} nama.\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} a | b | c | d\``,
                { title: 'FF Squad Error', body: 'Butuh 4 nama' }
            );
        }

        if (names.length > 4) names.length = 4;

        await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {});

        const wait = await sendFakeQuoted(denn, m,
            `⏳ Membuat kanvas FF Squad...\n\n` +
            `👥 *Squad:*\n` +
            names.map((n, i) => `${i + 1}. ${n}`).join('\n') +
            `\n\n_Proses 10-40 detik._`,
            { title: 'FF Squad Canvas', body: 'Memproses...' }
        ).catch(() => null);

        try {
            const media = await callApi(names);

            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }

            const caption =
                `🎮 *FF SQUAD CANVAS*\n\n` +
                `👥 *Squad:*\n` +
                names.map((n, i) => `${i + 1}. ${n}`).join('\n') +
                `\n\n_Request by ${m.pushName || 'User'}_`;

            await sendMedia(denn, m, media, caption);
            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});

        } catch (e) {
            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
            await sendFakeQuoted(denn, m,
                `❌ *Gagal membuat FF Squad:*\n${e.message}`,
                { title: 'FF Squad Gagal', body: 'Coba lagi nanti' }
            );
        }
    }
};