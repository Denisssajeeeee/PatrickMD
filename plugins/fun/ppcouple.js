/* * Name : PP Couple
   * type : ESM
   * Creator : DennCode
   * Note : Don't Claim This Code
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const API = 'https://apiii-xrina.my.id/fun/ppcp';
const TIMEOUT_MS = 60000;

async function fetchBuffer(url) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxContentLength: 50 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0' },
        validateStatus: () => true
    });
    if (res.status !== 200) throw new Error(`Gagal download gambar (HTTP ${res.status})`);
    return Buffer.from(res.data || []);
}

export default {
    command: ['ppcp','ppcouple'],
    category: 'fun',
    execute: async (denn, m, { prefix, command }) => {
        const wait = await sendFakeQuoted(denn, m, '⏳ Mengambil情侣头像...', {
            title: 'PP Couple',
            body: 'Memuat...'
        }).catch(() => null);

        try {
            const res = await axios.get(API, {
                timeout: 30000,
                headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
                validateStatus: () => true
            });

            const data = res.data;
            if (!data?.status || !data.data?.cowo || !data.data?.cewe) {
                throw new Error(data?.message || 'Gagal mengambil data情侣头像');
            }

            const { cowo, cewe } = data.data;

            const [cowoBuf, ceweBuf] = await Promise.all([
                fetchBuffer(cowo),
                fetchBuffer(cewe)
            ]);

            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }

            await denn.sendMessage(m.chat, {
                image: cowoBuf,
                caption: '👦 *Cowo*'
            }, { quoted: m });

            await denn.sendMessage(m.chat, {
                image: ceweBuf,
                caption: '👧 *Cewe*'
            }, { quoted: m });

            await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {});

        } catch (e) {
            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }
            await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {});
            await sendFakeQuoted(denn, m,
                `❌ *Gagal mengambil情侣头像:*\n${e.message}`,
                { title: 'PP Couple Gagal', body: 'Coba lagi nanti' }
            );
        }
    }
};