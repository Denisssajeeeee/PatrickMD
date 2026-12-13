/* * Name : Cek IHSG
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const YAHOO_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/%5EJKSE';
const TIMEOUT_MS = 30000;

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'thingproxy', build: (u) => `https://thingproxy.freeboard.io/fetch/${u}` }
];

const formatNumber = (n, decimals = 2) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return '-';
    return num.toLocaleString('id-ID', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

const fetchIHSG = async () => {
    const errors = [];

    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(YAHOO_URL), {
                timeout: TIMEOUT_MS,
                headers: {
                    'User-Agent': UA,
                    'Accept': 'application/json, text/plain, */*',
                    'Referer': 'https://finance.yahoo.com/'
                },
                validateStatus: () => true
            });

            if (res.status !== 200) {
                errors.push(`${proxy.name}: HTTP ${res.status}`);
                continue;
            }

            const meta = res.data?.chart?.result?.[0]?.meta;
            if (!meta) {
                errors.push(`${proxy.name}: meta tidak ditemukan`);
                continue;
            }

            return { meta, via: proxy.name };
        } catch (e) {
            errors.push(`${proxy.name}: ${e.message.slice(0, 50)}`);
        }
    }

    throw new Error(`Semua proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

export default {
    command: ['ihsg', 'jkse'],
    category: 'search',
    execute: async (denn, m, { prefix, command }) => {
        const wait = await sendFakeQuoted(denn, m, '⏳ Mengambil data IHSG...', {
            title: 'IHSG', body: 'Memproses...'
        }).catch(() => null);

        try {
            const { meta, via } = await fetchIHSG();

            const price = meta.regularMarketPrice;
            const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? 0;
            const change = price - prevClose;
            const changePct = prevClose ? (change / prevClose) * 100 : 0;
            const isUp = change >= 0;

            const arrow = isUp ? '🟢 📈' : '🔴 📉';
            const sign = isUp ? '+' : '';

            const updateTime = meta.regularMarketTime
                ? new Date(meta.regularMarketTime * 1000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
                : '-';

            const text =
                `📊 *IHSG — JAKARTA COMPOSITE*\n\n` +
                `💰 *Harga:* ${formatNumber(price)}\n` +
                `${arrow} *Perubahan:* ${sign}${formatNumber(change)} (${sign}${formatNumber(changePct)}%)\n` +
                `📉 *Sebelumnya:* ${formatNumber(prevClose)}\n` +
                `📅 *Update:* ${updateTime} WIB\n\n` +
                `_Sumber: Yahoo Finance${via !== 'Direct' ? ` (via ${via})` : ''}_`;

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            await sendFakeQuoted(denn, m, text, {
                title: 'IHSG',
                body: `${isUp ? 'Naik' : 'Turun'} ${formatNumber(Math.abs(changePct))}%`
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL AMBIL IHSG*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'IHSG Error', body: 'Server error' }
            );
        }
    }
};