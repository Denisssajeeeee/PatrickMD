/* * Name : Translate (Multi-Provider)
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';
const TIMEOUT_MS = 20000;
const BROWSER_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
};

async function googleAt(text, targetLang) {
    const body = new URLSearchParams({
        client: 'at',
        sl: 'auto',
        tl: targetLang,
        dt: 't',
        q: text
    }).toString();

    const res = await axios.post(
        'https://translate.googleapis.com/translate_a/single',
        body,
        {
            timeout: TIMEOUT_MS,
            headers: {
                ...BROWSER_HEADERS,
                'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                'Referer': 'https://translate.google.com/',
                'Origin': 'https://translate.google.com'
            },
            validateStatus: () => true
        }
    );

    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return parseGoogleResponse(res.data);
}

async function googleWebapp(text, targetLang) {
    const body = new URLSearchParams({
        client: 'webapp',
        sl: 'auto',
        tl: targetLang,
        dt: 't',
        q: text
    }).toString();

    const res = await axios.post(
        'https://translate.googleapis.com/translate_a/single',
        body,
        {
            timeout: TIMEOUT_MS,
            headers: {
                ...BROWSER_HEADERS,
                'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                'Referer': 'https://translate.google.com/',
                'Origin': 'https://translate.google.com'
            },
            validateStatus: () => true
        }
    );

    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return parseGoogleResponse(res.data);
}

async function googleGtx(text, targetLang) {
    const res = await axios.get('https://translate.googleapis.com/translate_a/single', {
        params: { client: 'gtx', sl: 'auto', tl: targetLang, dt: 't', q: text },
        timeout: TIMEOUT_MS,
        headers: {
            ...BROWSER_HEADERS,
            'Referer': 'https://translate.google.com/'
        },
        validateStatus: () => true
    });

    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return parseGoogleResponse(res.data);
}
async function libreTranslate(text, targetLang) {
    const instances = [
        'https://libretranslate.com/translate',
        'https://translate.terraprint.co/translate',
        'https://libretranslate.de/translate'
    ];

    let lastErr;
    for (const endpoint of instances) {
        try {
            const res = await axios.post(endpoint, {
                q: text,
                source: 'auto',
                target: targetLang,
                format: 'text'
            }, {
                timeout: TIMEOUT_MS,
                headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json' },
                validateStatus: () => true
            });

            if (res.status !== 200 || !res.data?.translatedText) {
                throw new Error(`HTTP ${res.status}`);
            }

            return {
                translated: String(res.data.translatedText).trim(),
                detectedLang: res.data.detectedLanguage?.language || 'auto',
                provider: 'LibreTranslate'
            };
        } catch (e) {
            lastErr = e;
        }
    }
    throw lastErr || new Error('LibreTranslate gagal');
}
function parseGoogleResponse(json) {
    if (!Array.isArray(json) || !Array.isArray(json[0])) {
        throw new Error('Respons Google tidak valid');
    }
    const translated = json[0]
        .filter(item => Array.isArray(item) && item[0])
        .map(item => item[0])
        .join('');
    const detectedLang = json[2] || 'auto';
    return { translated: translated.trim(), detectedLang, provider: 'Google' };
}
async function translateWithFallback(text, targetLang) {
    const providers = [
        { name: 'Google (at)', fn: googleAt },
        { name: 'Google (webapp)', fn: googleWebapp },
        { name: 'Google (gtx)', fn: googleGtx },
        { name: 'LibreTranslate', fn: libreTranslate }
    ];

    const errors = [];

    for (const p of providers) {
        try {
            const result = await p.fn(text, targetLang);
            if (result && result.translated) {
                return { ...result, provider: p.name };
            }
            errors.push(`${p.name}: kosong`);
        } catch (e) {
            errors.push(`${p.name}: ${e.message}`);
        }
    }

    throw new Error(`Semua provider gagal:\n${errors.join('\n')}`);
}
export default {
    command: ['translate'],
    category: 'tools',
    limit: true,
    execute: async (denn, m, { text, prefix, command }) => {
        let targetText = text;
        let lang = 'id';

        if (m.quoted && m.quoted.text) {
            targetText = m.quoted.text;
            if (text) lang = text.trim();
        } else if (text && text.includes('|')) {
            const parts = text.split('|');
            lang = parts[0].trim();
            targetText = parts.slice(1).join('|').trim();
        } else if (!text) {
            return sendFakeQuoted(denn, m,
                `🌐 *TRANSLATE / PENERJEMAH*\n\n` +
                `*Cara Pakai:*\n` +
                `1. \`${prefix}${command} <lang>|<teks>\`\n` +
                `2. Reply teks pesan dengan \`${prefix}${command} <lang>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} en|Selamat siang\`\n` +
                `\`${prefix}${command} id|Good afternoon\`\n\n` +
                `*Kode bahasa:* en, id, ja, ko, ar, zh, es, fr, de, th, vi, ru, dll.`,
                { title: 'Translate', body: 'Masukkan teks' }
            );
        }

        if (!targetText || !targetText.trim()) {
            return sendFakeQuoted(denn, m, '❌ Teks yang mau diterjemahkan kosong.', {
                title: 'Translate', body: 'Teks kosong'
            });
        }

        if (!/^[a-z]{2,5}$/i.test(lang)) {
            return sendFakeQuoted(denn, m,
                `❌ Kode bahasa *${lang}* tidak valid.\n\n_Gunakan kode 2-5 huruf (contoh: en, id, ja, ko)._`,
                { title: 'Translate', body: 'Kode bahasa salah' }
            );
        }

        try { await denn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }); } catch (_) {}

        try {
            const { translated, detectedLang, provider } = await translateWithFallback(
                targetText.trim(),
                lang
            );

            const caption =
                `🌐 *HASIL TERJEMAHAN*\n\n` +
                `🔤 *${String(detectedLang).toUpperCase()}* ➔ *${lang.toUpperCase()}*\n` +
                `⚙️ *Provider:* ${provider}\n\n` +
                `📝 *Teks:*\n${translated}\n\n` +
                `✨ *Request:* ${m.pushName || 'User'}`;

            try { await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }); } catch (_) {}

            if (caption.length > 3800) {
                return denn.sendMessage(m.chat, {
                    document: Buffer.from(translated),
                    mimetype: 'text/plain',
                    fileName: `translate-${Date.now()}.txt`,
                    caption: `🌐 *${String(detectedLang).toUpperCase()} → ${lang.toUpperCase()}*\n\n_Hasil terjemahan dikirim sebagai file._`
                }, { quoted: m });
            }

            await sendFakeQuoted(denn, m, caption, {
                title: 'Translate',
                body: `${String(detectedLang).toUpperCase()} → ${lang.toUpperCase()}`
            });

        } catch (err) {
            try { await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *TRANSLATE GAGAL*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Translate Error', body: 'Semua provider gagal' }
            );
        }
    }
};