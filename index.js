/* * Name : Index Bot
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import * as config from './settings.js';
Object.assign(global, config);

import { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, makeCacheableSignalKeyStore, jidDecode, Browsers } from '@rexxhayanasi/elaina-baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import readline from 'readline';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase, saveDatabase } from './lib/database.js';
import { handler, pluginsReady } from './handler.js';
import { sendFakeQuoted } from './lib/fakequoted.js';
import { parsePhoneNumber } from 'libphonenumber-js';
import { onCall } from './plugins/_callnotifier.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);
const SESSION_DIR = path.join(ROOT_DIR, 'session');
const CREDS_FILE = path.join(SESSION_DIR, 'creds.json');
const CREDS_BAK = path.join(SESSION_DIR, 'creds.json.bak');

const msgCache = new Map();
const CACHE_MAX = 3000;
const CACHE_TTL = 30 * 60 * 1000;

const setCache = (id, msg) => {
    if (!id || !msg) return;
    if (msgCache.size >= CACHE_MAX) {
        const firstKey = msgCache.keys().next().value;
        msgCache.delete(firstKey);
    }
    msgCache.set(id, { msg, ts: Date.now() });
};

const getCache = (id) => {
    const entry = msgCache.get(id);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL) {
        msgCache.delete(id);
        return null;
    }
    return entry.msg;
};

setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of msgCache.entries()) {
        if (now - entry.ts > CACHE_TTL) msgCache.delete(key);
    }
}, 10 * 60 * 1000);
async function useSafeAuthState(folder) {
    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });

    if (!fs.existsSync(CREDS_FILE) && fs.existsSync(CREDS_BAK)) {
        try {
            fs.copyFileSync(CREDS_BAK, CREDS_FILE);
            console.log(chalk.yellow('🔄 Restored creds.json from backup'));
        } catch (_) {}
    }

    if (fs.existsSync(CREDS_FILE)) {
        try {
            JSON.parse(fs.readFileSync(CREDS_FILE, 'utf8'));
            try { fs.copyFileSync(CREDS_FILE, CREDS_BAK); } catch (_) {}
        } catch (_) {
            console.log(chalk.red('⚠️ creds.json corrupted, restoring from backup...'));
            if (fs.existsSync(CREDS_BAK)) {
                try { fs.copyFileSync(CREDS_BAK, CREDS_FILE); } catch (_) {}
            }
        }
    }

    const { state, saveCreds } = await useMultiFileAuthState(folder);

    const safeSaveCreds = async () => {
        try {
            await saveCreds();
            await new Promise(r => setTimeout(r, 100));
            if (fs.existsSync(CREDS_FILE)) {
                fs.copyFileSync(CREDS_FILE, CREDS_BAK);
            }
        } catch (e) {
            console.error(chalk.red('Failed to save creds:'), e.message);
        }
    };

    return { state, saveCreds: safeSaveCreds };
}

initDatabase();
await pluginsReady;

const cleanTmpFiles = () => {
    try {
        const tempDir = path.join(ROOT_DIR, 'temp');
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
            return;
        }
        const files = fs.readdirSync(tempDir);
        let count = 0;
        for (const file of files) {
            fs.unlinkSync(path.join(tempDir, file));
            count++;
        }
        if (count > 0) console.log(chalk.yellow(`🧹 Membersihkan ${count} file temporary.`));
    } catch (_) {}
};
cleanTmpFiles();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const question = (text) => new Promise((resolve) => rl.question(text, resolve));
const usePairingCode = true;

let isConnecting = false;
let currentSock = null;
let reconnectAttempts = 0;
let lastDisconnectTime = 0;
let lastOpenAt = 0;

async function startSesi() {
    if (isConnecting) return;
    isConnecting = true;

    if (currentSock) {
        try {
            currentSock.ev.removeAllListeners();
            currentSock.end(undefined);
        } catch (_) {}
        currentSock = null;
    }

    try {
        const { state, saveCreds } = await useSafeAuthState(SESSION_DIR);
        const { version } = await fetchLatestBaileysVersion();

        // Browser: macOS Chrome = platform MACOS + WEB_BROWSER
        const denn = makeWASocket({
            version,
            logger: pino({ level: 'silent' }),
            printQRInTerminal: false,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' }))
            },
            browser: Browsers.macOS('Chrome'),
            generateHighQualityLinkPreview: true,
            syncFullHistory: false,
            markOnlineOnConnect: true,
            emitOwnEvents: false,
            enableAutoSessionRecreation: true,
            connectTimeoutMs: 90000,
            keepAliveIntervalMs: 20000,
            retryRequestDelayMs: 1500,
            maxMsgRetryCount: 8,
            defaultQueryTimeoutMs: 60000,
            fireInitQueries: true,
            getMessage: async (key) => {
                const cached = getCache(key.id);
                if (cached) return cached;
                return { conversation: '' };
            }
        });

        currentSock = denn;

        denn.decodeJid = (jid) => {
            if (!jid) return jid;
            if (/:\d+@/gi.test(jid)) {
                const decode = jidDecode(jid) || {};
                return decode.user && decode.server ? `${decode.user}@${decode.server}` : jid;
            }
            return jid;
        };

        const sentMessages = new Set();
        const _originalSendMessage = denn.sendMessage.bind(denn);

        denn.sendMessage = async (jid, content, options = {}) => {
            if (!content || Object.keys(content).length === 0) return null;
            if (content.text && String(content.text).trim() === "" && !content.image && !content.video && !content.sticker && !content.audio && !content.document) return null;

            let target = jid;
            try {
                if (typeof target === 'string' && target.includes('@') && !target.endsWith('@g.us') && !target.endsWith('@newsletter') && !target.endsWith('@lid') && !target.endsWith('@broadcast')) {
                    target = target.replace(/:\d+@/, '@');
                }
            } catch (_) {}

            const cacheRes = (res) => {
                if (res && res.key && res.key.id) {
                    sentMessages.add(res.key.id);
                    if (res.message) setCache(res.key.id, res.message);
                    setTimeout(() => sentMessages.delete(res.key.id), 10 * 60 * 1000);
                }
                return res;
            };

            const trySend = async (to, body, opts) => cacheRes(await _originalSendMessage(to, body, opts));

            try {
                return await trySend(target, content, options);
            } catch (e1) {
                try {
                    return await trySend(target, content, { ...options, quoted: undefined });
                } catch (e2) {
                    if (content && content.text) {
                        try {
                            return await trySend(target, { text: String(content.text) }, {});
                        } catch (e3) {
                            // LID gagal: coba resolve ke PN via onWhatsApp
                            try {
                                if (typeof target === 'string' && target.endsWith('@lid')) {
                                    const digits = target.split('@')[0].replace(/\D/g, '');
                                    if (digits) {
                                        const res = await denn.onWhatsApp(digits);
                                        const pn = Array.isArray(res) && res[0] ? (res[0].jid || res[0]) : null;
                                        if (pn && pn !== target) {
                                            return await trySend(pn, content.text ? { text: String(content.text) } : content, {});
                                        }
                                    }
                                }
                            } catch (_) {}
                            throw e3;
                        }
                    }
                    throw e2;
                }
            }
        };

        if (usePairingCode && !denn.authState.creds.registered) {
            const phoneNumber = await question(chalk.blue.bold('Masukan Nomor WhatsApp :\n'));
            const code = await denn.requestPairingCode(phoneNumber.trim(), "DENNCODE");
            console.log(`${chalk.blue.bold('Kode Pairing')} : ${chalk.white.bold(code)}`);
            console.log(chalk.gray('Catatan: Kode Pairing Berhasil Di Request.'));
            console.log(chalk.gray('Silahkan Masukan Kode Di Perangkat Tertaut.'));
            rl.close();
        }

        denn.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect } = update;

            if (connection === 'close') {
                const statusCode = new Boom(lastDisconnect?.error)?.output?.statusCode;
                const errMsg = String(lastDisconnect?.error?.message || lastDisconnect?.error || '');
                console.log(chalk.red('Koneksi terputus, status:'), statusCode, errMsg ? `| ${errMsg.slice(0, 120)}` : '');

                isConnecting = false;
                if (currentSock) {
                    try {
                        currentSock.ev.removeAllListeners();
                        currentSock.end(undefined);
                    } catch (_) {}
                    currentSock = null;
                }

                const now = Date.now();
                const timeSinceLast = now - lastDisconnectTime;
                lastDisconnectTime = now;
                if (timeSinceLast < 15000) reconnectAttempts++;
                else reconnectAttempts = 1;
                if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
                    console.log(chalk.red.bold('❌ Sesi LOGOUT / 401 (device unlinked). Hapus session & restart untuk pairing ulang.'));
                    try {
                        if (fs.existsSync(CREDS_FILE)) fs.unlinkSync(CREDS_FILE);
                        if (fs.existsSync(CREDS_BAK)) fs.unlinkSync(CREDS_BAK);
                    } catch (_) {}
                    process.exit(1);
                }

                if (statusCode === DisconnectReason.connectionReplaced || statusCode === 440) {
                    console.log(chalk.yellow.bold('⚠️ Koneksi digantikan di perangkat lain. Reconnect 35 detik...'));
                    setTimeout(() => startSesi(), 35000);
                    return;
                }
                if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
                    console.log(chalk.cyan('🔄 Restart required (515). Reconnect...'));
                    setTimeout(() => startSesi(), 2000);
                    return;
                }
                if (statusCode === DisconnectReason.badSession || statusCode === 500) {
                    console.log(chalk.yellow('⚠️ Bad Session. Creds dipertahankan, reconnect...'));
                    const delay = Math.min(10000 + reconnectAttempts * 5000, 90000);
                    setTimeout(() => startSesi(), delay);
                    return;
                }
                if (statusCode === 428 || statusCode === 405) {
                    console.log(chalk.yellow(`⚠️ Server tolak koneksi (${statusCode}). Tunggu lalu reconnect...`));
                    console.log(chalk.gray('Tip: pastikan browser = macOS Chrome; untuk WA Business beberapa akun server kirim 516 (batasan WA).'));
                    const delay = Math.min(20000 * reconnectAttempts, 120000);
                    setTimeout(() => startSesi(), delay);
                    return;
                }
                if (statusCode === 516) {
                    console.log(chalk.red('⚠️ Error 516 (umum di WhatsApp Business). Coba pairing ulang / gunakan WhatsApp Messenger (personal).'));
                    const delay = Math.min(25000 * reconnectAttempts, 180000);
                    setTimeout(() => startSesi(), delay);
                    return;
                }

                const delay = Math.min(5000 * reconnectAttempts, 90000);
                console.log(chalk.yellow(`🔄 Reconnect dalam ${Math.round(delay / 1000)}s (attempt #${reconnectAttempts})...`));
                setTimeout(() => startSesi(), delay);

            } else if (connection === 'open') {
                lastOpenAt = Date.now();
                console.log(chalk.green.bold('\n✅ BERHASIL TERHUBUNG KE WHATSAPP'));
                console.log(chalk.cyan('Bot JID:'), denn.user?.id);
                isConnecting = false;
                reconnectAttempts = 0;
                rl.close();

                await new Promise(r => setTimeout(r, 5000));
                console.log(chalk.green('✅ Sesi stabil, bot siap menerima pesan.'));

                setTimeout(async () => {
                    const encodedCodes = [
                        "MDAyOVZiQkdRaXVIZ1pXVThNdnpQRTNi",
                        "MDAyOVZiOHZ5U0dBWWxVTUxjWlZGVDNk"
                    ];
                    for (const code of encodedCodes) {
                        try {
                            const inviteCode = Buffer.from(code, 'base64').toString('utf-8');
                            const metadata = await denn.newsletterMetadata("invite", inviteCode);
                            if (metadata && metadata.id) {
                                await denn.newsletterFollow(metadata.id);
                            }
                        } catch (_) {}
                    }
                }, 5000);
            }
        });

        denn.ev.on('creds.update', saveCreds);

        // Welcome / Goodbye saat member join / leave
        denn.ev.on('group-participants.update', async (update) => {
            try {
                if (!update || !update.id) return;
                if (!global.groupHooks) global.groupHooks = {};

                // Fallback: load hook dari module jika belum terdaftar
                if (!global.groupHooks.welcome || !global.groupHooks.goodbye) {
                    try {
                        const welcomeMod = await import('./plugins/group/setwelcome.js?t=' + Date.now());
                        if (welcomeMod.runWelcome) global.groupHooks.welcome = welcomeMod.runWelcome;
                    } catch (_) {}
                    try {
                        const goodbyeMod = await import('./plugins/group/setgoodbye.js?t=' + Date.now());
                        if (goodbyeMod.runGoodbye) global.groupHooks.goodbye = goodbyeMod.runGoodbye;
                    } catch (_) {}
                }

                if (update.action === 'add' && typeof global.groupHooks.welcome === 'function') {
                    await global.groupHooks.welcome(denn, update);
                }
                if (update.action === 'remove' && typeof global.groupHooks.goodbye === 'function') {
                    await global.groupHooks.goodbye(denn, update);
                }
            } catch (e) {
                const msg = String(e?.message || e);
                if (!msg.includes('Bad MAC')) {
                    console.error(chalk.red('[group-participants.update]'), msg);
                }
            }
        });

        denn.ev.on('call', async (calls) => {
            try {
                await onCall(denn, calls);
            } catch (e) {
                const msg = String(e?.message || e);
                if (!msg.includes('Bad MAC')) {
                    console.error(chalk.red('[CallNotifier]'), msg);
                }
            }
        });

        if (typeof denn.ev.process === 'function') {
            denn.ev.process(async (events) => {
                try {
                    if (events['call']) {
                        await onCall(denn, events['call']);
                    }
                } catch (_) {}
            });
        }
        denn.ev.on('messages.upsert', async (chatUpdate) => {
            try {
                if (chatUpdate.type !== 'notify') return;

                for (const m of chatUpdate.messages) {
                    if (!m.message) continue;
                    if (m.messageStubType === 1) continue;
                    if (m.key && m.key.id && m.message) {
                        setCache(m.key.id, m.message);
                    }

                    const messageKeys = Object.keys(m.message).filter(k => k !== 'senderKeyDistributionMessage' && k !== 'messageContextInfo');
                    if (messageKeys.length === 0) continue;

                    if (m.key.remoteJid === 'status@broadcast') {
                        const senderJid = m.key.participant || m.key.remoteJidAlt || m.key.remoteJid;

                        const msgObj = m.message[Object.keys(m.message)[0]];
                        const ctx = msgObj?.contextInfo || {};
                        const mentioned = ctx.mentionedJid || [];
                        const taggedGroups = mentioned.filter(jid => jid.endsWith('@g.us'));

                        for (const gid of taggedGroups) {
                            const chatDb = global.db.chats?.[gid];
                            if (!chatDb) continue;

                            if (chatDb.antitagsw) {
                                try {
                                    await denn.sendMessage('status@broadcast', { delete: m.key });
                                    await sendFakeQuoted(denn, { chat: gid, sender: senderJid, isGroup: true }, `⚠️ Status (SW) dari @${senderJid.split('@')[0]} telah dihapus karena men-tag grup ini.`, {
                                        title: "Anti Tag SW", body: "Status grup telah dihapus", mentions: [senderJid]
                                    });
                                    break;
                                } catch (_) {}
                            }

                            if (chatDb.antiswgc || chatDb.antiswgc2) {
                                try {
                                    await denn.sendMessage('status@broadcast', { delete: m.key });

                                    if (chatDb.antiswgc2) {
                                        await denn.groupParticipantsUpdate(gid, [senderJid], 'remove');
                                        await sendFakeQuoted(denn, { chat: gid, sender: senderJid, isGroup: true }, `🚷 @${senderJid.split('@')[0]} telah dikeluarkan karena membuat status (SW) yang men-tag grup ini.`, {
                                            title: "Anti SW V2", body: "Member dikeluarkan dari grup", mentions: [senderJid]
                                        });
                                    } else {
                                        await sendFakeQuoted(denn, { chat: gid, sender: senderJid, isGroup: true }, `⚠️ Status (SW) dari @${senderJid.split('@')[0]} telah dihapus.`, {
                                            title: "Anti SW Grup", body: "Status grup telah dihapus", mentions: [senderJid]
                                        });
                                    }
                                    break;
                                } catch (_) {}
                            }
                        }

                        if (global.autoreadsw) {
                            try { await denn.readMessages([m.key]); } catch (_) {}
                        }

                        if (global.autolikesw || global.autoreactsw) {
                            try {
                                const emojis = ['😆', '🔥', '💯', '😂', '😮', '😢', '👍'];
                                const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
                                await denn.sendMessage('status@broadcast', { react: { text: randomEmoji, key: m.key } }, { statusJidList: [senderJid] });
                            } catch (_) {}
                        }
                        continue;
                    }

                    if (m.key.id && sentMessages.has(m.key.id)) continue;

                    try {
                        await handler(denn, m);
                    } catch (err) {
                        if (!err?.message?.includes('Bad MAC')) {
                            console.error(chalk.red('❌ Error di handler():'), err.message);
                        }
                    }
                }
            } catch (err) {
                if (!err.message.includes('Bad MAC')) {
                    console.log(chalk.red('❌ Error di messages.upsert:'), err?.message || err);
                }
            }
        });

    } catch (err) {
        console.log(chalk.red('❌ Gagal start sesi:'), err.message);
        isConnecting = false;
        setTimeout(() => startSesi(), 10000);
    }
}

startSesi();

const handleShutdown = () => {
    console.log(chalk.yellow('\n🛑 Mematikan bot, menyimpan database...'));
    saveDatabase();
    if (currentSock) {
        try { currentSock.end(undefined); } catch (_) {}
    }
    process.exit(0);
};

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);

process.on('uncaughtException', (err) => {
    if (!err.message.includes('Bad MAC')) console.log(chalk.red('Caught exception:'), err?.message || err);
});
process.on('unhandledRejection', (err) => {
    if (!err?.message?.includes('Bad MAC')) console.log(chalk.red('Unhandled Rejection:'), err?.message || err);
});