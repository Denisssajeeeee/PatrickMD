import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// ─── DATABASE PREFIX LENGKAP ───
const PREFIX_MAP = [
    // TELKOMSEL (Halo, Simpati, AS, Loop, by.U)
    { prefixes: ['0811'], operator: 'Telkomsel', brand: 'Kartu Halo', network: 'GSM' },
    { prefixes: ['0812', '0813'], operator: 'Telkomsel', brand: 'Simpati / Halo', network: 'GSM' },
    { prefixes: ['0821', '0822'], operator: 'Telkomsel', brand: 'Simpati / Loop', network: 'GSM' },
    { prefixes: ['0823'], operator: 'Telkomsel', brand: 'Kartu AS', network: 'GSM' },
    { prefixes: ['0851'], operator: 'Telkomsel', brand: 'by.U / Kartu AS', network: 'GSM' },
    { prefixes: ['0852', '0853'], operator: 'Telkomsel', brand: 'Kartu AS', network: 'GSM' },

    // INDOSAT OOREDOO HUTCHISON (IM3, Mentari, Matrix)
    { prefixes: ['0814', '0815', '0816'], operator: 'Indosat Ooredoo', brand: 'Matrix / Mentari', network: 'GSM' },
    { prefixes: ['0855', '0856', '0857', '0858'], operator: 'Indosat Ooredoo', brand: 'IM3', network: 'GSM' },

    // XL AXIATA
    { prefixes: ['0817', '0818', '0819', '0859', '0877', '0878', '0879'], operator: 'XL Axiata', brand: 'XL', network: 'GSM' },

    // AXIS (Anak Perusahaan XL)
    { prefixes: ['0831', '0832', '0833', '0838', '0876'], operator: 'Axis', brand: 'Axis', network: 'GSM' },

    // TRI (3)
    { prefixes: ['0895', '0896', '0897', '0898', '0899'], operator: 'Tri (3)', brand: 'Tri (3)', network: 'GSM / WCDMA' },

    // SMARTFREN
    { prefixes: ['0881', '0882', '0883', '0884', '0885', '0886', '0887', '0888', '0889'], operator: 'Smartfren', brand: 'Smartfren', network: 'CDMA / LTE' }
];

const detectByPrefix = (phone) => {
    const local = phone.startsWith('62') ? '0' + phone.slice(2) : phone;
    const cleanLocal = local.replace(/[^0-9]/g, '');
    for (const entry of PREFIX_MAP) {
        for (const p of entry.prefixes) {
            if (cleanLocal.startsWith(p)) {
                return { operator: entry.operator, brand: entry.brand, network: entry.network, prefix: p };
            }
        }
    }
    return null;
};

const formatPhone = (num) => {
    let n = String(num).replace(/[^0-9]/g, '');
    if (n.startsWith('0')) n = '62' + n.slice(1);
    if (!n.startsWith('62')) n = '62' + n;
    return n;
};

const formatLocal = (phone) => {
    if (phone.startsWith('62')) return '0' + phone.slice(2);
    return phone;
};

const fetchPhoneInfoFromApi = async (phone) => {
    try {
        const res = await axios.get('https://nusakit.my.id/v1/phone/operator', {
            params: { phone },
            timeout: 15000,
            headers: { 'User-Agent': UA },
            validateStatus: () => true
        });
        if (res.data && res.data.status === true) {
            const r = res.data.result || res.data.data || res.data;
            return {
                operator: r.operator || r.carrier || 'Tidak diketahui',
                wilayah: r.location || r.region || r.wilayah || 'Tidak diketahui'
            };
        }
    } catch (_) {}
    return null;
};

// Fallback kalo lib/fakequoted.js & lib/userdb.js gak ada di bot lo
let sendFakeQuoted = null;
let getRegUser = null;
try {
    const fq = await import('../../lib/fakequoted.js').catch(() => import('../lib/fakequoted.js').catch(() => null));
    if (fq?.sendFakeQuoted) sendFakeQuoted = fq.sendFakeQuoted;
} catch {}
try {
    const udb = await import('../../lib/userdb.js').catch(() => import('../lib/userdb.js').catch(() => null));
    if (udb?.getUser) getRegUser = udb.getUser;
} catch {}

const reply = async (denn, m, text, opts = {}) => {
    if (sendFakeQuoted) {
        try { return await sendFakeQuoted(denn, m, text, opts); } catch {}
    }
    return m.reply(text);
};

export default {
    command: ['getinfo', 'ceknomor', 'phoneinfo'],
    category: 'tools',
    execute: async (denn, m, { args, prefix }) => {
        let targetJid = m.mentionedJid?.[0] || m.quoted?.sender || null;
        let rawInput = args?.[0] || '';

        if (!targetJid && rawInput) {
            targetJid = formatPhone(rawInput) + '@s.whatsapp.net';
        }

        if (!targetJid) {
            return reply(denn, m,
                `📱 *GET INFO NOMOR*\n\n` +
                `*Format:* \`${prefix}getinfo <628xxx>\`\n` +
                `*Contoh:* \`${prefix}getinfo 628123456789\`\n` +
                `*Contoh:* \`${prefix}getinfo 085712345678\``,
                { title: 'Get Info', body: 'Masukkan nomor target' }
            );
        }

        const phone = formatPhone(targetJid.split('@')[0]);
        const localPhone = formatLocal(phone);

        if (phone.length < 10 || phone.length > 15) {
            return reply(denn, m, '❌ Nomor tidak valid. Minimal 10 digit.');
        }

        const wait = await reply(denn, m, `⏳ Mengambil informasi untuk *${phone}*...`, {
            title: 'Get Info', body: 'Memproses...'
        }).catch(() => null);

        try {
            // ─── NAMA DARI DATABASE BOT ───
            let displayName = 'Tidak terdaftar di bot';
            try {
                if (getRegUser) {
                    const regUser = getRegUser(phone + '@s.whatsapp.net');
                    if (regUser && regUser.name) displayName = regUser.name;
                }
            } catch (_) {}
            // Fallback: nama WA dari pushName kalo yang ngetik adalah targetnya sendiri
            if (displayName === 'Tidak terdaftar di bot' && m.pushName && targetJid === m.sender) {
                displayName = m.pushName;
            }

            // ─── STATUS WHATSAPP ───
            let waStatus = 'Tidak Aktif';
            try {
                const waCheck = await denn.onWhatsApp(phone);
                if (waCheck && waCheck.length > 0 && waCheck[0].exists) {
                    waStatus = 'Aktif (Terdaftar di WhatsApp)';
                }
            } catch (_) {}

            // ─── DETEKSI OPERATOR (PRIORITAS: OFFLINE PREFIX) ───
            const prefixInfo = detectByPrefix(phone);
            let operator = prefixInfo?.operator || 'Tidak diketahui';
            let brand = prefixInfo?.brand || '-';
            let network = prefixInfo?.network || '-';
            let usedPrefix = prefixInfo?.prefix || '-';
            let wilayah = 'Tidak diketahui';

            // ─── FALLBACK: API (untuk wilayah & operator kalau prefix tidak match) ───
            const apiInfo = await fetchPhoneInfoFromApi(phone);
            if (apiInfo) {
                if (!prefixInfo) operator = apiInfo.operator;
                wilayah = apiInfo.wilayah || wilayah;
            }

            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }

            const text =
                `╭───「 *I N F O  N O M O R* 」───╮\n\n` +
                `📱 *Nomor:* ${phone}\n` +
                `📞 *Format Lokal:* ${localPhone}\n` +
                `👤 *Nama:* ${displayName}\n` +
                `🌍 *Wilayah:* ${wilayah}\n` +
                `📡 *Operator:* ${operator}\n` +
                `🏷️ *Brand:* ${brand}\n` +
                `🔗 *Network:* ${network}\n` +
                `🔢 *Prefix:* ${usedPrefix}\n` +
                `🌐 *IP:* _Privasi (Tidak dapat diakses)_\n` +
                `💻 *Platform:* _Privasi (Tidak dapat diakses)_\n` +
                `✅ *Status WA:* ${waStatus}\n\n` +
                `╰─────────────────\n\n` +
                `_Operator dideteksi dari prefix nomor. IP dan Platform tidak dapat diakses karena privasi WhatsApp._`;

            await reply(denn, m, text, {
                title: 'Info Nomor',
                body: `Target: ${phone}`
            });

        } catch (err) {
            if (wait?.key?.id) {
                try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            }
            await reply(denn, m, `❌ *GAGAL*\n\n${err.message}`, {
                title: 'Error', body: 'Gagal'
            });
        }
    }
};