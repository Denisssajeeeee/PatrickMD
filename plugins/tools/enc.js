/* * Name : Encrypt Code
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import crypto from 'crypto';
import JavaScriptObfuscator from 'javascript-obfuscator';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const AES_ALGO = 'aes-256-gcm';

// ─── ENKRIPSI AES-256-GCM ───
const encryptAES = (text, password) => {
    const salt = crypto.randomBytes(16);
    const key = crypto.scryptSync(password, salt, 32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(AES_ALGO, key, iv);

    const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();

    // Format: salt(16) + iv(12) + tag(16) + encrypted
    const combined = Buffer.concat([salt, iv, tag, encrypted]);
    return combined.toString('base64');
};

// ─── DEKRIPSI AES-256-GCM ───
const decryptAES = (base64, password) => {
    const combined = Buffer.from(base64, 'base64');
    if (combined.length < 44) throw new Error('Data terenkripsi tidak valid (terlalu pendek)');

    const salt = combined.subarray(0, 16);
    const iv = combined.subarray(16, 28);
    const tag = combined.subarray(28, 44);
    const encrypted = combined.subarray(44);

    const key = crypto.scryptSync(password, salt, 32);
    const decipher = crypto.createDecipheriv(AES_ALGO, key, iv);
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
};

// ─── OBFUSCATE JAVASCRIPT ───
const obfuscateJS = (code) => {
    const result = JavaScriptObfuscator.obfuscate(code, {
        compact: true,
        controlFlowFlattening: true,
        controlFlowFlatteningThreshold: 0.75,
        deadCodeInjection: true,
        deadCodeInjectionThreshold: 0.4,
        debugProtection: false,
        disableConsoleOutput: false,
        identifierNamesGenerator: 'hexadecimal',
        log: false,
        numbersToExpressions: true,
        renameGlobals: false,
        selfDefending: true,
        simplify: true,
        splitStrings: true,
        splitStringsChunkLength: 10,
        stringArray: true,
        stringArrayCallsTransform: true,
        stringArrayEncoding: ['base64'],
        stringArrayIndexShift: true,
        stringArrayRotate: true,
        stringArrayShuffle: true,
        stringArrayWrappersCount: 2,
        stringArrayWrappersChainedCalls: true,
        stringArrayWrappersParametersMaxCount: 4,
        stringArrayWrappersType: 'function',
        stringArrayThreshold: 0.75,
        transformObjectKeys: true,
        unicodeEscapeSequence: false
    });
    return result.getObfuscatedCode();
};

// ─── KIRIM HASIL (auto file jika panjang) ───
const sendResult = async (denn, m, text, title, body, ext = 'txt') => {
    if (text.length > 3800) {
        return denn.sendMessage(m.chat, {
            document: Buffer.from(text),
            mimetype: 'text/plain',
            fileName: `enc-${Date.now()}.${ext}`,
            caption: `📄 *${title}*\n\n_Hasil terlalu panjang (${text.length} char), dikirim sebagai file._`
        }, { quoted: m });
    }
    return sendFakeQuoted(denn, m, text, { title, body });
};

export default {
    command: ['enc', 'encrypt'],
    category: 'tools',
    premium: true,
    limit: true,
    execute: async (denn, m, { args, prefix, command }) => {
        const sub = (args[0] || '').toLowerCase();

        // ─── HELP ───
        if (!sub || sub === 'help') {
            return sendFakeQuoted(denn, m,
                `🔐 *ENCRYPT CODE*\n\n` +
                `*1. Obfuscate JavaScript:*\n` +
                `\`${prefix}${command} js <kode>\`\n\n` +
                `*2. Enkripsi AES-256 (semua bahasa):*\n` +
                `\`${prefix}${command} aes <kode> <password>\`\n\n` +
                `*3. Dekripsi AES-256:*\n` +
                `\`${prefix}${command} dec <base64> <password>\`\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command} js console.log("hello")\`\n` +
                `\`${prefix}${command} aes print("hello") rahasia123\`\n` +
                `\`${prefix}${command} dec xxxxxx rahasia123\``,
                { title: 'Encrypt Code', body: 'Pilih mode' }
            );
        }

        const restArgs = args.slice(1);
        const fullText = restArgs.join(' ');

        // ─── MODE JS (OBFUSCATE) ───
        if (sub === 'js') {
            const code = fullText.trim();
            if (!code) {
                return sendFakeQuoted(denn, m, `❌ Masukkan kode JavaScript.\n\nContoh: \`${prefix}${command} js console.log("hello")\``);
            }

            if (code.length > 5000) {
                return sendFakeQuoted(denn, m, '❌ Kode terlalu panjang (maks 5000 karakter). Kirim sebagai file.');
            }

            const wait = await sendFakeQuoted(denn, m, '⏳ Meng-obfuscate JavaScript...', { title: 'Encrypt JS', body: 'Memproses...' }).catch(() => null);

            try {
                const obfuscated = obfuscateJS(code);
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

                const output = `🔐 *OBFUSCATED JAVASCRIPT*\n\n\`\`\`javascript\n${obfuscated}\n\`\`\``;
                await sendResult(denn, m, output, 'Obfuscated JS', `Original: ${code.length} char → Obfuscated: ${obfuscated.length} char`, 'js');
            } catch (err) {
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                await sendFakeQuoted(denn, m, `❌ Gagal obfuscate: ${err.message}`, { title: 'Error', body: 'Gagal' });
            }
            return;
        }

        // ─── MODE AES ───
        if (sub === 'aes') {
            if (restArgs.length < 2) {
                return sendFakeQuoted(denn, m, `❌ Format: \`${prefix}${command} aes <kode> <password>\`\n\nPassword wajib diisi.`);
            }

            // Ambil password dari argumen terakhir
            const password = restArgs[restArgs.length - 1];
            const code = restArgs.slice(0, -1).join(' ').trim();

            if (!code) return sendFakeQuoted(denn, m, '❌ Kode tidak boleh kosong.');
            if (password.length < 6) return sendFakeQuoted(denn, m, '❌ Password minimal 6 karakter.');

            const wait = await sendFakeQuoted(denn, m, '⏳ Mengenkripsi dengan AES-256-GCM...', { title: 'Encrypt AES', body: 'Memproses...' }).catch(() => null);

            try {
                const encrypted = encryptAES(code, password);
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

                const output = 
                    `🔐 *AES-256-GCM ENCRYPTED*\n\n` +
                    `\`\`\`\n${encrypted}\n\`\`\`\n\n` +
                    `🔑 *Password:* \`${password}\`\n` +
                    `📦 *Ukuran:* ${code.length} → ${encrypted.length} char\n\n` +
                    `_Simpan password! Tanpa password, data tidak bisa didekripsi._`;

                await sendResult(denn, m, output, 'AES Encrypted', `Original: ${code.length} char`, 'txt');
            } catch (err) {
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                await sendFakeQuoted(denn, m, `❌ Gagal enkripsi: ${err.message}`, { title: 'Error', body: 'Gagal' });
            }
            return;
        }

        // ─── MODE DEC (DEKRIPSI AES) ───
        if (sub === 'dec') {
            if (restArgs.length < 2) {
                return sendFakeQuoted(denn, m, `❌ Format: \`${prefix}${command} dec <base64> <password>\``);
            }

            const password = restArgs[restArgs.length - 1];
            const base64 = restArgs.slice(0, -1).join(' ').trim();

            const wait = await sendFakeQuoted(denn, m, '⏳ Mendekripsi...', { title: 'Decrypt AES', body: 'Memproses...' }).catch(() => null);

            try {
                const decrypted = decryptAES(base64, password);
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

                const output = `🔓 *DECRYPTED*\n\n\`\`\`\n${decrypted}\n\`\`\``;
                await sendResult(denn, m, output, 'Decrypted', `Berhasil dekripsi ${decrypted.length} char`, 'txt');
            } catch (err) {
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                await sendFakeQuoted(denn, m, `❌ Gagal dekripsi: ${err.message}\n\n_Pastikan password dan data benar._`, { title: 'Error', body: 'Gagal' });
            }
            return;
        }

        return sendFakeQuoted(denn, m, `❌ Mode *${sub}* tidak dikenal. Gunakan \`${prefix}${command} help\`.`);
    }
};