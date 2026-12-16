/* * Name : Blackbox AI
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import FormData from 'form-data';
import { getBuffer } from '../../lib/helper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const API_BASE = 'https://apiii-xrina.my.id/ai/blackbox-ai';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const UPLOAD_URL = 'https://uguu.se/upload';
const TIMEOUT_MS = 60000;
const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'codetabs', build: (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}` },
    { name: 'allorigins', build: (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}` }
];

const chatHistories = new Map();
const MAX_HISTORY = 6;
const parseXrina = (json) => {
    if (!json || typeof json !== 'object') return null;
    if (json.status === false) {
        return { error: json.message || json.error || 'API mengembalikan status false' };
    }

    const data = json.data;
    if (!data || typeof data !== 'object') {
        return { error: 'Field "data" tidak ditemukan' };
    }

    const answer = data.response || data.answer || data.text || data.result;
    if (!answer || typeof answer !== 'string') {
        return { error: 'Field "response" kosong' };
    }

    return {
        answer: answer.trim(),
        model: data.persona || 'Blackbox AI'
    };
};

const askXrina = async (prompt) => {
    const apiUrl = `${API_BASE}?text=${encodeURIComponent(prompt)}`;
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

            let json = res.data;
            if (typeof json === 'string') {
                try { json = JSON.parse(json); } catch (_) {
                    errors.push(`${proxy.name}: bukan JSON`);
                    continue;
                }
            }

            const parsed = parseXrina(json);
            if (!parsed) {
                errors.push(`${proxy.name}: respons tidak valid`);
                continue;
            }
            if (parsed.error) {
                errors.push(`${proxy.name}: ${parsed.error}`);
                continue;
            }

            return { ok: true, ...parsed, via: proxy.name };
        } catch (e) {
            const msg = e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' ? 'Timeout 60s' : e.message;
            errors.push(`${proxy.name}: ${msg.slice(0, 50)}`);
        }
    }

    return { ok: false, errors };
};

const uploadImage = async (buffer) => {
    try {
        const form = new FormData();
        form.append('files[]', buffer, { filename: 'image.jpg', contentType: 'image/jpeg' });
        const res = await axios.post(UPLOAD_URL, form, {
            headers: form.getHeaders(),
            timeout: 30000,
            maxBodyLength: Infinity
        });
        return res.data?.files?.[0]?.url || null;
    } catch (_) {
        return null;
    }
};

const askGemini = async (prompt, imageBuffer = null) => {
    const key = global.geminiApiKey;
    if (!key) return { ok: false, errors: ['geminiApiKey belum diisi di settings.js'] };

    const parts = [{ text: prompt }];
    if (imageBuffer && imageBuffer.length > 0) {
        parts.push({
            inline_data: {
                mime_type: 'image/jpeg',
                data: imageBuffer.toString('base64')
            }
        });
    }

    try {
        const res = await axios.post(`${GEMINI_URL}?key=${key}`, {
            contents: [{ parts }]
        }, {
            timeout: TIMEOUT_MS,
            headers: { 'Content-Type': 'application/json' },
            validateStatus: () => true
        });

        if (res.status !== 200) {
            return { ok: false, errors: [`Gemini HTTP ${res.status}: ${res.data?.error?.message || ''}`] };
        }

        const answer = res.data?.candidates?.[0]?.content?.parts?.map(p => p.text).filter(Boolean).join('\n');
        if (!answer) return { ok: false, errors: ['Gemini respons kosong'] };

        return { ok: true, answer: answer.trim(), model: 'Gemini 2.0 Flash' };
    } catch (e) {
        return { ok: false, errors: [e.message] };
    }
};

const getImageSource = (m) => {
    if (m.quoted?.msg?.mimetype?.startsWith('image/')) return m.quoted.msg;
    if (m.mtype === 'imageMessage' && m.msg?.mimetype?.startsWith('image/')) return m.msg;
    return null;
};

export default {
    command: ['blackbox', 'blackboxai'],
    category: 'ai',
    premium: true,
    limit: true,
    execute: async (denn, m, { prefix, command, text }) => {
        const prompt = (text || '').trim();
        const imageMsg = getImageSource(m);

        if (!prompt && !imageMsg) {
            return sendFakeQuoted(denn, m,
                `🤖 *BLACKBOX AI*\n\n` +
                `Tanyakan apa saja ke Blackbox AI.\n\n` +
                `*Mode Teks:*\n` +
                `\`${prefix}${command} <pertanyaan>\`\n\n` +
                `*Mode Gambar:*\n` +
                `Reply gambar + \`${prefix}${command} <pertanyaan>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} buatkan portofolio\`\n` +
                `\`${prefix}${command} gambar ini isinya apa?\` (reply gambar)`,
                { title: 'Blackbox AI', body: 'Tanya apa saja' }
            );
        }

        if (prompt.length > 1000) {
            return sendFakeQuoted(denn, m, '❌ Pertanyaan maksimal 1000 karakter.', {
                title: 'Blackbox AI', body: 'Terlalu panjang'
            });
        }

        const finalPrompt = prompt || 'Jelaskan isi gambar ini secara detail.';

        const wait = await sendFakeQuoted(denn, m,
            imageMsg
                ? `🖼️ Menganalisis gambar...\n\n_Q: ${finalPrompt.slice(0, 80)}_`
                : `⏳ Blackbox sedang berpikir...\n\n_Q: ${finalPrompt.slice(0, 80)}_`,
            { title: 'Blackbox AI', body: 'Memproses...' }
        ).catch(() => null);

        let result = null;
        let usedProvider = '';

        try {
            if (imageMsg) {
                const buffer = await getBuffer(imageMsg, 'image');
                if (!buffer || buffer.length < 100) {
                    throw new Error('Gagal mengunduh gambar');
                }

                result = await askGemini(finalPrompt, buffer);
                usedProvider = 'Gemini Vision';

                if (!result?.ok) {
                    const xrinaRes = await askXrina(finalPrompt);
                    if (xrinaRes.ok) {
                        result = { ...xrinaRes, answer: `_(Mode gambar tidak tersedia, jawaban teks saja)_\n\n${xrinaRes.answer}` };
                        usedProvider = `Xrina (${xrinaRes.via})`;
                    }
                }
            }
            else {
                const history = chatHistories.get(m.sender) || [];
                const contextPrompt = history.length > 0
                    ? `Konteks percakapan sebelumnya:\n${history.map(h => `${h.role}: ${h.content}`).join('\n')}\n\nPertanyaan baru: ${finalPrompt}`
                    : finalPrompt;

                result = await askXrina(contextPrompt);
                if (result.ok) usedProvider = `Xrina (${result.via})`;

                if (!result?.ok) {
                    result = await askGemini(finalPrompt);
                    if (result.ok) usedProvider = 'Gemini 2.0 Flash';
                }

                if (result?.ok) {
                    history.push({ role: 'User', content: finalPrompt });
                    history.push({ role: 'AI', content: result.answer });
                    if (history.length > MAX_HISTORY) history.splice(0, 2);
                    chatHistories.set(m.sender, history);
                }
            }

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            if (!result?.ok) {
                const errDetail = (result?.errors || ['Unknown error']).slice(0, 3).join('\n');
                return sendFakeQuoted(denn, m,
                    `❌ *GAGAL MENGHUBUNGI AI*\n\n\`\`\`${errDetail}\`\`\``,
                    { title: 'Blackbox Error', body: 'Semua provider gagal' }
                );
            }

            const headLabel = imageMsg ? '🖼️' : '🤖';
            const fullText =
                `${headLabel} *BLACKBOX AI*\n\n` +
                `👤 *Q:* ${finalPrompt}\n\n` +
                `💬 *A:*\n${result.answer}\n\n` +
                `_Sumber: ${result.model || 'AI'} (${usedProvider})_`;

            if (fullText.length > 3800) {
                return denn.sendMessage(m.chat, {
                    document: Buffer.from(result.answer),
                    mimetype: 'text/plain',
                    fileName: `blackbox-${Date.now()}.txt`,
                    caption: `${headLabel} *Blackbox AI*\n\n👤 Q: ${finalPrompt.slice(0, 200)}\n\n_Jawaban dikirim sebagai file (${result.answer.length} char)_`
                }, { quoted: m });
            }

            await sendFakeQuoted(denn, m, fullText, {
                title: 'Blackbox AI',
                body: `${result.model || 'AI'} • ${usedProvider}`
            });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            await sendFakeQuoted(denn, m,
                `❌ *ERROR*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Blackbox Error', body: 'Gagal' }
            );
        }
    }
};