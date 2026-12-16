/* * Name : Cek Nomor Operator
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const API_URL = 'https://apiii-xrina.my.id/tools/ceknomor-operator';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const TIMEOUT_MS = 20000;

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'thingproxy', build: (u) => `https://thingproxy.freeboard.io/fetch/${u}` }
];

const normalizePhone = (input) => {
    if (!input) return null;
    let digits = String(input).replace(/[^0-9]/g, '');
    if (!digits) return null;
    if (digits.startsWith('62')) digits = '0' + digits.slice(2);
    if (!digits.startsWith('0')) digits = '0' + digits;
    return digits;
};

const fetchNomor = async (number) => {
    const apiUrl = `${API_URL}?number=${encodeURIComponent(number)}`;
    const errors = [];

    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(apiUrl), {
                timeout: TIMEOUT_MS,
                headers: {
                    'User-Agent': UA,
                    'Accept': 'application/json, text/plain, */*',
                    'Referer': 'https://apiii-xrina.my.id/',
                    'Origin': 'https://apiii-xrina.my.id'
                },
                validateStatus: () => true,
                maxRedirects: 5
            });

            if (res.status !== 200) {
                errors.push(`${proxy.name}: HTTP ${res.status}`);
                continue;
            }

            const json = res.data;
            if (!json || json.status === false) {
                errors.push(`${proxy.name}: ${json?.message || 'status false'}`);
                continue;
            }

            if (!json.data) {
                errors.push(`${proxy.name}: data kosong`);
                continue;
            }

            return json.data;
        } catch (e) {
            const msg = e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' ? 'Timeout 20s' : e.message;
            errors.push(`${proxy.name}: ${msg.slice(0, 50)}`);
        }
    }

    throw new Error(`Semua proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

export default {
    command: ['ceknomor'],
    category: 'tools',
    limit: true,
    execute: async (denn, m, { args, prefix, command, getTarget }) => {
        let input = args[0];
        if (!input && typeof getTarget === 'function') {
            const target = getTarget();
            if (target) input = target;
        }

        if (!input) {
            return sendFakeQuoted(denn, m,
                `📱 *CEK NOMOR OPERATOR*\n\n` +
                `*Format:*\n` +
                `• \`${prefix}${command} <nomor>\`\n` +
                `• Reply/tag pesan orang lalu ketik \`${prefix}${command}\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} 085788309825\``,
                { title: 'Cek Nomor', body: 'Masukkan nomor target' }
            );
        }

        const number = normalizePhone(input);
        if (!number) {
            return sendFakeQuoted(denn, m, '❌ Nomor tidak valid. Minimal 8 digit.', {
                title: 'Cek Nomor', body: 'Nomor salah'
            });
        }

        if (number.length < 8 || number.length > 15) {
            return sendFakeQuoted(denn, m, '❌ Nomor tidak valid. Panjang harus 8-15 digit.', {
                title: 'Cek Nomor', body: 'Panjang salah'
            });
        }

        const wait = await sendFakeQuoted(denn, m,
            `⏳ Mengecek nomor *${number}*...`,
            { title: 'Cek Nomor', body: 'Memproses...' }
        ).catch(() => null);

        try {
            const data = await fetchNomor(number);

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const lines = [];
            lines.push(`📱 *INFORMASI NOMOR*`);
            lines.push(``);
            lines.push(`🔢 *Nomor:* ${data.phone || number}`);
            lines.push(`🌐 *Internasional:* ${data.international_format || '-'}`);
            lines.push(`📡 *Operator:* ${data.operator || '-'}`);
            lines.push(`🏷️ *Brand:* ${data.brand || '-'}`);
            lines.push(`🔢 *Prefix:* ${data.prefix || '-'}`);
            lines.push(`🌍 *Negara:* ${data.country || '-'}`);
            lines.push(`📶 *Jaringan:* ${data.network || '-'}`);
            lines.push(``);
            lines.push(`📅 *Tahun Registrasi:* ${data.registration_year || '-'}`);
            lines.push(`⏰ *Masa Aktif:* ${data.active_period || '-'}`);
            lines.push(`📅 *Kadaluarsa:* ${data.expired_date || '-'}`);
            lines.push(``);
            lines.push(`💾 *Estimasi Kuota:* ${data.quota_estimation || '-'}`);
            lines.push(`📊 *Status:* ${data.status_card || '-'}`);
            lines.push(`📝 *Keterangan:* ${data.status_desc || '-'}`);

            await sendFakeQuoted(denn, m, lines.join('\n'), {
                title: 'Cek Nomor',
                body: data.operator || 'Info Nomor'
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL CEK NOMOR*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Cek Nomor Error', body: 'Server error' }
            );
        }
    }
};