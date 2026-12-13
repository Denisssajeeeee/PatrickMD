/* * Name : Cek Dollar
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const API_URL = 'https://open.er-api.com/v6/latest/USD';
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

const fetchRates = async () => {
    const errors = [];

    for (const proxy of PROXIES) {
        try {
            const res = await axios.get(proxy.build(API_URL), {
                timeout: TIMEOUT_MS,
                headers: { 'User-Agent': UA, 'Accept': 'application/json' },
                validateStatus: () => true
            });

            if (res.status !== 200) {
                errors.push(`${proxy.name}: HTTP ${res.status}`);
                continue;
            }

            if (res.data?.result !== 'success' || !res.data?.rates) {
                errors.push(`${proxy.name}: respons tidak valid`);
                continue;
            }

            return { data: res.data, via: proxy.name };
        } catch (e) {
            errors.push(`${proxy.name}: ${e.message.slice(0, 50)}`);
        }
    }

    throw new Error(`Semua proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

export default {
    command: ['cekdollar', 'usd', 'kurs'],
    category: 'search',
    execute: async (denn, m, { prefix, command }) => {
        const wait = await sendFakeQuoted(denn, m, '⏳ Mengambil kurs dollar...', {
            title: 'Kurs Dollar', body: 'Memproses...'
        }).catch(() => null);

        try {
            const { data, via } = await fetchRates();

            const idr = data.rates.IDR;
            const idrInverse = data.rates.IDR ? 1 / data.rates.IDR : 0;
            const updateTime = data.time_last_update_utc
                ? new Date(data.time_last_update_utc).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
                : '-';

            const text =
                `💵 *KURS DOLLAR (USD → IDR)*\n\n` +
                `🇺🇸 *1 USD* = 🇮🇩 *Rp ${formatNumber(idr)}*\n` +
                `💱 *Rp 1.000* = *$${formatNumber(idrInverse * 1000, 4)}*\n\n` +
                `📅 *Update:* ${updateTime} WIB\n` +
                `📊 *Sumber:* ExchangeRate-API${via !== 'Direct' ? ` (via ${via})` : ''}\n\n` +
                `_Kurs referensi harian. Kurs bank/money changer bisa berbeda._`;

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            await sendFakeQuoted(denn, m, text, {
                title: 'Kurs Dollar',
                body: `1 USD = Rp ${formatNumber(idr)}`
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *GAGAL AMBIL KURS*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Kurs Error', body: 'Server error' }
            );
        }
    }
};