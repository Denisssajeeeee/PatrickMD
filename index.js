/* * Name : Index Bot
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import * as config from './settings.js';
Object.assign(global, config);

import {
    makeWASocket,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    jidDecode,
    Browsers,
    proto
} from '@rexxhayanasi/elaina-baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase, saveDatabase } from './lib/database.js';
import { handler, pluginsReady, markSocketConnected } from './handler.js';
import { sendFakeQuoted } from './lib/fakequoted.js';
import { onCall } from './plugins/_callnotifier.js';
import store, {
    isAuthCredsComplete,
    isIncompletePairingCreds
} from './lib/store.js';
import { bindOfflineSyncGuard } from './lib/offlineSync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);

const LIBSIGNAL_NOISE_PATTERNS = [
    'Closing session',
    'Opening session',
    'Removing old closed session',
    'Session already closed',
    'Session already open',
    'Closing open session in favor of incoming prekey bundle',
    'Decrypted message with closed session.',
    'Migrating session to:',
    'SessionEntry {',
    'Session error:',
    'Failed to decrypt message with any known session',
    'Bad MAC',
    'No matching sessions',
    'MessageCounterError'
];

const BAD_MAC_SIGNAL_RE = /Bad MAC|Session error:|Failed to decrypt message with any known session|No matching sessions|MessageCounterError/;
const SIGNAL_ADDRESS_RE = /\b(\d{6,}(?:_\d+)?\.\d+)\b/g;
const BAD_MAC_WINDOW_MS = 60 * 1000;
const BAD_MAC_HEAL_COOLDOWN_MS = 120 * 1000;
const BAD_MAC_THRESHOLD = 3;
const BAD_MAC_TRACKER_MAX = 200;
const badMacTracker = new Map();
let originalConsoleLog = console.log.bind(console);

const extractArgText = (arg) => {
    if (typeof arg === 'string') return arg;
    if (arg instanceof Error || (arg && typeof arg === 'object' && (arg.message || arg.stack))) {
        return `${arg.message || ''}\n${arg.stack || ''}`;
    }
    return '';
};

const isLibsignalNoise = (args) => {
    for (const arg of args) {
        if (arg && typeof arg === 'object' && arg.constructor?.name === 'SessionEntry') {
            return true;
        }
        const text = extractArgText(arg);
        if (text && LIBSIGNAL_NOISE_PATTERNS.some((p) => text.includes(p))) {
            return true;
        }
    }
    return false;
};

const recordBadMacSignal = (args) => {
    let combined = '';
    for (const arg of args) {
        const t = extractArgText(arg);
        if (t) combined += (combined ? '\n' : '') + t;
    }
    if (!combined || !BAD_MAC_SIGNAL_RE.test(combined)) return;

    const now = Date.now();
    const addresses = new Set();
    let match;
    SIGNAL_ADDRESS_RE.lastIndex = 0;
    while ((match = SIGNAL_ADDRESS_RE.exec(combined)) !== null) {
        addresses.add(match[1]);
    }
    if (addresses.size === 0) return;

    for (const addr of addresses) {
        let entry = badMacTracker.get(addr);
        if (!entry) {
            if (badMacTracker.size >= BAD_MAC_TRACKER_MAX) {
                const oldestKey = badMacTracker.keys().next().value;
                badMacTracker.delete(oldestKey);
            }
            entry = { timestamps: [], lastHealedAt: 0 };
            badMacTracker.set(addr, entry);
        }
        entry.timestamps = entry.timestamps.filter((ts) => now - ts <= BAD_MAC_WINDOW_MS);
        entry.timestamps.push(now);

        if (entry.timestamps.length >= BAD_MAC_THRESHOLD && now - entry.lastHealedAt > BAD_MAC_HEAL_COOLDOWN_MS) {
            entry.lastHealedAt = now;
            entry.timestamps = [];
            try {
                const deleted = store.deleteSignalSession(addr);
                if (deleted > 0) {
                    originalConsoleLog(chalk.yellow(`🔧 Auto-heal sesi Signal bermasalah (${addr}, ${deleted} entri dihapus).`));
                }
            } catch (_) {}
        }
    }
};

function installConsoleNoiseFilter() {
    for (const method of ['log', 'info', 'warn', 'error']) {
        const original = console[method].bind(console);
        if (method === 'log') originalConsoleLog = original;
        console[method] = (...args) => {
            if (method === 'error' || method === 'warn' || method === 'log') {
                recordBadMacSignal(args);
            }
            if (isLibsignalNoise(args)) return;
            original(...args);
        };
    }
}
installConsoleNoiseFilter();

function isProcessAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (err) {
        return err?.code === 'EPERM';
    }
}

function acquireSingleInstanceLock() {
    const lockPath = path.join(store.getSessionDir(), '.patrick.pid.lock');
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });

    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const fd = fs.openSync(lockPath, 'wx');
            try {
                fs.writeFileSync(
                    fd,
                    JSON.stringify({ pid: process.pid, startedAt: Date.now() }),
                    'utf8'
                );
            } finally {
                fs.closeSync(fd);
            }
            break;
        } catch (err) {
            if (err?.code !== 'EEXIST') return () => {};
            let existingPid = 0;
            try {
                const raw = fs.readFileSync(lockPath, 'utf8');
                existingPid = Number(JSON.parse(raw)?.pid || parseInt(raw, 10) || 0);
            } catch {}

            if (existingPid > 0 && existingPid !== process.pid && isProcessAlive(existingPid)) {
                console.error(
                    chalk.red(`❌ Instance PatrickMD lain sudah berjalan (PID ${existingPid}). Hentikan instance lama dulu agar sesi tidak bentrok (440/401).`)
                );
                process.exit(1);
            }

            try {
                fs.unlinkSync(lockPath);
            } catch {}
        }
    }

    let released = false;
    const release = () => {
        if (released) return;
        released = true;
        try {
            const raw = fs.readFileSync(lockPath, 'utf8');
            const ownerPid = Number(JSON.parse(raw)?.pid || 0);
            if (!ownerPid || ownerPid === process.pid) {
                fs.unlinkSync(lockPath);
            }
        } catch {}
    };
    process.once('exit', release);
    return release;
}

async function promptInput(questionText) {
    const rl = readline.createInterface({ input, output });
    try {
        return await rl.question(questionText);
    } finally {
        rl.close();
    }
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

const usePairingCode = true;
const SENT_IDS_MAX = 3000;
const sentMessages = new Set();

const trackSentMessageId = (id) => {
    if (!id) return;
    if (sentMessages.has(id)) sentMessages.delete(id);
    else if (sentMessages.size >= SENT_IDS_MAX) {
        const oldest = sentMessages.values().next().value;
        sentMessages.delete(oldest);
    }
    sentMessages.add(id);
};

let currentSock = null;
let activeConnSeq = 0;
let reconnectTimer = null;
let reconnectAttempts = 0;
let consecutive401 = 0;
let hasEverOpened = false;
let hasFollowedChannels = false;
let isGracefulShutdown = false;
let isStartingSession = false;
let lastFrameAt = Date.now();
let lastSnapshotAt = 0;
let stabilityTimer = null;
let pairingCodeRequested = false;
let cachedPhoneNumber = '';
let cachedWaVersion = null;
let cachedWaVersionAt = 0;
const WA_VERSION_TTL_MS = 6 * 60 * 60 * 1000;

let credsSaveQueue = Promise.resolve();
let credsSaveTimer = null;
let activeSaveCreds = null;
const backgroundIntervals = [];

const cancelPendingCredsSave = () => {
    if (credsSaveTimer) {
        clearTimeout(credsSaveTimer);
        credsSaveTimer = null;
    }
};

const flushCredsNow = async () => {
    if (credsSaveTimer) {
        clearTimeout(credsSaveTimer);
        credsSaveTimer = null;
        if (typeof activeSaveCreds === 'function') {
            const fn = activeSaveCreds;
            credsSaveQueue = credsSaveQueue
                .then(() => fn())
                .catch((err) => console.error(chalk.red('Failed to flush creds:'), err?.message || err));
        }
    }
    try {
        await credsSaveQueue;
    } catch {}
};

const scheduleCredsSave = (saveCredsFn) => {
    activeSaveCreds = saveCredsFn;
    if (credsSaveTimer) return;
    credsSaveTimer = setTimeout(() => {
        credsSaveTimer = null;
        const fn = activeSaveCreds;
        if (typeof fn !== 'function') return;
        credsSaveQueue = credsSaveQueue
            .then(() => fn())
            .catch((err) => console.error(chalk.red('Failed to save creds:'), err?.message || err));
    }, 150);
    credsSaveTimer.unref?.();
};

function teardownSocket(sock) {
    if (stabilityTimer) {
        clearTimeout(stabilityTimer);
        stabilityTimer = null;
    }
    if (!sock) return;
    try { sock.__pairingFallbackCleanup?.(); } catch (_) {}
    try { sock.__offlineSyncCleanup?.(); } catch (_) {}
    try { sock.__frameCleanup?.(); } catch (_) {}
    try { sock.ev.removeAllListeners(); } catch (_) {}
    try { sock.ws?.close(); } catch (_) {}
    try { sock.end?.(undefined); } catch (_) {}
}

async function resolveBaileysVersion() {
    if (cachedWaVersion && Date.now() - cachedWaVersionAt < WA_VERSION_TTL_MS) {
        return cachedWaVersion;
    }
    try {
        const res = await Promise.race([
            fetchLatestBaileysVersion(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('version fetch timeout')), 6000))
        ]);
        if (res?.version) {
            cachedWaVersion = res.version;
            cachedWaVersionAt = Date.now();
            return cachedWaVersion;
        }
    } catch (_) {}
    return cachedWaVersion || undefined;
}

async function startSesi() {
    if (isGracefulShutdown || isStartingSession) return null;
    isStartingSession = true;

    const connSeq = ++activeConnSeq;
    if (currentSock) {
        teardownSocket(currentSock);
        currentSock = null;
    }

    try {
        await flushCredsNow();
        let auth = await store.getAuthState();
        if (isIncompletePairingCreds(auth.state.creds)) {
            console.log(chalk.yellow('⚠️ Sesi setengah-paired terdeteksi, membersihkan creds sementara...'));
            await auth.clearAuth();
            auth = await store.getAuthState();
            pairingCodeRequested = false;
        }
        const { state, saveCreds, clearAuth } = auth;

        if (usePairingCode && !isAuthCredsComplete(state.creds) && !cachedPhoneNumber) {
            const rawPhone = await promptInput(chalk.blue.bold('Masukan Nomor WhatsApp :\n'));
            cachedPhoneNumber = String(rawPhone || '').replace(/[^0-9]/g, '');
        }

        const version = await resolveBaileysVersion();
        const pinoLogger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'silent' });

        const denn = makeWASocket({
            ...(version ? { version } : {}),
            logger: pinoLogger,
            printQRInTerminal: false,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pinoLogger)
            },
            browser: Browsers.macOS('Chrome'),
            generateHighQualityLinkPreview: true,
            syncFullHistory: false,
            // Sync INITIAL_BOOTSTRAP only so PN <-> LID mappings hydrate without pulling full chat history.
            shouldSyncHistoryMessage: ({ syncType }) =>
                syncType === proto.HistorySync.HistorySyncType.INITIAL_BOOTSTRAP,
            markOnlineOnConnect: true,
            emitOwnEvents: false,
            enableAutoSessionRecreation: true,
            enableRecentMessageCache: true,
            fireInitQueries: true,
            connectTimeoutMs: 30000,
            keepAliveIntervalMs: 25000,
            retryRequestDelayMs: 300,
            maxRetryQueueSize: 64,
            maxMsgRetryCount: 5,
            maxAckRetryCount: 3,
            defaultQueryTimeoutMs: 60000,
            msgRetryCounterCache: store.msgRetryCounterCache,
            getMessage: async (key) => await store.loadMessage(key?.remoteJid, key?.id),
            cachedGroupMetadata: async (jid) => store.getGroupMetadata(jid, { maxAgeMs: 5 * 60 * 1000 })
        });

        currentSock = denn;
        lastFrameAt = Date.now();

        const onFrame = () => {
            lastFrameAt = Date.now();
        };
        denn.ws?.on?.('frame', onFrame);
        denn.__frameCleanup = () => {
            try { denn.ws?.off?.('frame', onFrame); } catch (_) {}
        };

        denn.decodeJid = (jid) => {
            if (!jid) return jid;
            if (/:\d+@/gi.test(jid)) {
                const decode = jidDecode(jid) || {};
                return decode.user && decode.server ? `${decode.user}@${decode.server}` : jid;
            }
            return jid;
        };

        if (typeof denn.groupMetadata === 'function') {
            const rawGroupMetadata = denn.groupMetadata.bind(denn);
            const groupMetaInFlight = new Map();
            denn.groupMetadata = async (jid) => {
                if (jid && groupMetaInFlight.has(jid)) {
                    return await groupMetaInFlight.get(jid);
                }
                const promise = (async () => {
                    try {
                        const data = await rawGroupMetadata(jid);
                        if (data && jid) {
                            store.saveGroupMetadata(jid, data);
                        }
                        return data;
                    } finally {
                        if (jid) groupMetaInFlight.delete(jid);
                    }
                })();
                if (jid) groupMetaInFlight.set(jid, promise);
                return await promise;
            };
        }

        const _originalSendMessage = denn.sendMessage.bind(denn);
        denn.sendMessage = async (jid, content, options = {}) => {
            if (!content || Object.keys(content).length === 0) return null;
            if (
                content.text &&
                String(content.text).trim() === '' &&
                !content.image &&
                !content.video &&
                !content.sticker &&
                !content.audio &&
                !content.document
            ) {
                return null;
            }

            let target = jid;
            try {
                if (
                    typeof target === 'string' &&
                    target.includes('@') &&
                    !target.endsWith('@g.us') &&
                    !target.endsWith('@newsletter') &&
                    !target.endsWith('@lid') &&
                    !target.endsWith('@broadcast')
                ) {
                    target = target.replace(/:\d+@/, '@');
                }
            } catch (_) {}

            const cacheRes = (res) => {
                if (res?.key?.id) {
                    trackSentMessageId(res.key.id);
                    if (res.message) {
                        store.rememberMessage(res.key.remoteJid || target, res.key.id, res.message, {
                            fromMe: true,
                            timestamp: Number(res.messageTimestamp || Math.floor(Date.now() / 1000))
                        });
                    }
                }
                return res;
            };

            const trySend = async (to, body, opts) => cacheRes(await _originalSendMessage(to, body, opts));

            if (content?.linkPreview) {
                return await trySend(target, content, options);
            }

            try {
                return await trySend(target, content, options);
            } catch (e1) {
                try {
                    return await trySend(target, content, { ...options, quoted: undefined });
                } catch (e2) {
                    const fallbackBody = content?.text ? { text: String(content.text) } : content;
                    if (content?.text) {
                        try {
                            return await trySend(target, fallbackBody, {});
                        } catch (_) {}
                    }
                    if (typeof target === 'string') {
                        const altTarget = target.endsWith('@lid')
                            ? store.getPn(target)
                            : (target.endsWith('@s.whatsapp.net') ? store.getLid(target) : null);
                        if (altTarget && altTarget !== target) {
                            try {
                                return await trySend(altTarget, fallbackBody, {});
                            } catch (_) {}
                        }
                    }
                    throw e2;
                }
            }
        };

        if (typeof denn.relayMessage === 'function') {
            const _originalRelayMessage = denn.relayMessage.bind(denn);
            denn.relayMessage = async (jid, message, options = {}) => {
                const msgId = await _originalRelayMessage(jid, message, options);
                const resolvedId = msgId || options?.messageId;
                if (resolvedId && message) {
                    trackSentMessageId(resolvedId);
                    store.rememberMessage(jid, resolvedId, message, {
                        fromMe: true,
                        timestamp: Math.floor(Date.now() / 1000)
                    });
                }
                return msgId;
            };
        }

        store.bind(denn.ev);
        denn.__offlineSyncCleanup = bindOfflineSyncGuard(denn, {
            onOfflineComplete: () => markSocketConnected()
        }).cleanup;
        denn.ev.on('creds.update', () => scheduleCredsSave(saveCreds));

        let pairingIssuedThisSocket = false;
        let pairingFallbackTimer = null;
        denn.__pairingFallbackCleanup = () => {
            if (pairingFallbackTimer) {
                clearTimeout(pairingFallbackTimer);
                pairingFallbackTimer = null;
            }
        };

        const triggerPairingCodeRequest = async () => {
            if (
                connSeq !== activeConnSeq ||
                isGracefulShutdown ||
                pairingIssuedThisSocket ||
                pairingCodeRequested ||
                isAuthCredsComplete(state.creds) ||
                !usePairingCode ||
                !cachedPhoneNumber
            ) {
                return;
            }
            if (pairingFallbackTimer) {
                clearTimeout(pairingFallbackTimer);
                pairingFallbackTimer = null;
            }
            pairingIssuedThisSocket = true;
            pairingCodeRequested = true;
            try {
                const code = await denn.requestPairingCode(cachedPhoneNumber.trim(), 'DENNCODE');
                if (connSeq !== activeConnSeq || isGracefulShutdown) return;
                console.log(`${chalk.blue.bold('Kode Pairing')} : ${chalk.white.bold(code)}`);
                console.log(chalk.gray('Catatan: Kode Pairing Berhasil Di Request.'));
                console.log(chalk.gray('Silahkan Masukan Kode Di Perangkat Tertaut.'));
            } catch (err) {
                pairingIssuedThisSocket = false;
                pairingCodeRequested = false;
                const msg = err?.message || String(err);
                console.error(chalk.red('❌ Gagal request pairing code:'), msg);
                if (/rate-overlimit/i.test(msg)) {
                    console.log(chalk.yellow('⚠️ Pairing rate-overlimit terdeteksi. Hentikan bot & tunggu 15-30 menit sebelum pairing ulang.'));
                    await gracefulShutdown(1);
                }
            }
        };

        if (usePairingCode && !isAuthCredsComplete(state.creds) && cachedPhoneNumber) {
            pairingFallbackTimer = setTimeout(() => {
                pairingFallbackTimer = null;
                if (denn.ws?.isOpen) {
                    void triggerPairingCodeRequest();
                }
            }, 10000);
            pairingFallbackTimer.unref?.();
        }

        const scheduleReconnect = (delayMs) => {
            if (reconnectTimer || isGracefulShutdown) return;
            reconnectTimer = setTimeout(() => {
                reconnectTimer = null;
                if (!isGracefulShutdown) {
                    void startSesi();
                }
            }, delayMs);
        };

        denn.ev.on('connection.update', async (update) => {
            if (connSeq !== activeConnSeq) return;
            const { connection, lastDisconnect, qr, isNewLogin } = update;

            if (isNewLogin) {
                await flushCredsNow();
            }

            if (qr && usePairingCode && !isAuthCredsComplete(state.creds)) {
                void triggerPairingCodeRequest();
            }

            if (connection === 'close') {
                if (isGracefulShutdown) return;
                if (stabilityTimer) {
                    clearTimeout(stabilityTimer);
                    stabilityTimer = null;
                }

                const boomErr = lastDisconnect?.error ? new Boom(lastDisconnect.error) : null;
                const statusCode = boomErr?.output?.statusCode;
                const errMsg = String(lastDisconnect?.error?.message || lastDisconnect?.error || '');
                const streamDetail = lastDisconnect?.error?.data?.tag || lastDisconnect?.error?.data?.attrs?.reason || '';
                console.log(chalk.red('Koneksi terputus, status:'), statusCode, errMsg ? `| ${errMsg.slice(0, 120)}` : '');

                const isPreOpen516 = statusCode === 516 && !hasEverOpened;
                if (isPreOpen516) {
                    cancelPendingCredsSave();
                    await credsSaveQueue.catch(() => {});
                    await clearAuth().catch(() => {});
                    teardownSocket(denn);
                    if (currentSock === denn) currentSock = null;
                    pairingCodeRequested = false;
                    console.log(chalk.red('❌ Registrasi sesi ditolak server WhatsApp (516). Session dibersihkan, restart bot untuk pairing ulang.'));
                    await gracefulShutdown(0);
                    return;
                }

                const isPreOpenPairingTimeout =
                    !hasEverOpened &&
                    usePairingCode &&
                    !isAuthCredsComplete(state.creds) &&
                    (statusCode === DisconnectReason.timedOut || /QR refs attempts ended/i.test(errMsg));

                if (isPreOpenPairingTimeout) {
                    cancelPendingCredsSave();
                    await credsSaveQueue.catch(() => {});
                    await clearAuth().catch(() => {});
                    teardownSocket(denn);
                    if (currentSock === denn) currentSock = null;
                    pairingCodeRequested = false;
                    console.log(chalk.yellow('⚠️ Kode pairing kedaluwarsa / timeout (408). Restart bot untuk minta kode baru.'));
                    await gracefulShutdown(0);
                    return;
                }

                if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
                    consecutive401++;
                    const hardLogoutDetail = /device_removed|logged_out|deleted/i.test(String(streamDetail || errMsg));

                    if (!hasEverOpened) {
                        cancelPendingCredsSave();
                        await credsSaveQueue.catch(() => {});
                    }

                    // Verify transient 401 drops twice on previously active sessions before purging credentials.
                    if (!hardLogoutDetail && hasEverOpened && consecutive401 < 3) {
                        const retrySec = consecutive401 === 1 ? 5 : 12;
                        console.log(chalk.yellow(`⚠️ 401 sementara (${streamDetail || errMsg}). Verifikasi sesi #${consecutive401}/2 dalam ${retrySec}s...`));
                        teardownSocket(denn);
                        if (currentSock === denn) currentSock = null;
                        await flushCredsNow();
                        scheduleReconnect(retrySec * 1000);
                        return;
                    }

                    console.log(chalk.red.bold('❌ Sesi LOGOUT / 401 (device unlinked). Hapus session & restart untuk pairing ulang.'));
                    cancelPendingCredsSave();
                    await credsSaveQueue.catch(() => {});
                    await clearAuth().catch(() => {});
                    teardownSocket(denn);
                    if (currentSock === denn) currentSock = null;
                    await gracefulShutdown(1);
                    return;
                }

                if (reconnectTimer) return;

                teardownSocket(denn);
                if (currentSock === denn) currentSock = null;
                if (!isAuthCredsComplete(state.creds)) {
                    pairingCodeRequested = false;
                }
                await flushCredsNow();

                reconnectAttempts++;
                const jitter = Math.floor(Math.random() * 800);

                if (statusCode === DisconnectReason.connectionReplaced || statusCode === 440) {
                    const delay = 15000 + jitter;
                    console.log(chalk.yellow.bold(`⚠️ Koneksi digantikan di perangkat lain (440). Reconnect ${(delay / 1000).toFixed(1)}s...`));
                    scheduleReconnect(delay);
                    return;
                }
                if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
                    console.log(chalk.cyan('🔄 Restart required (515). Reconnect...'));
                    scheduleReconnect(1500);
                    return;
                }
                if (statusCode === DisconnectReason.badSession || statusCode === 500) {
                    const delay = Math.min(4000 * Math.pow(1.6, Math.min(reconnectAttempts - 1, 5)), 60000) + jitter;
                    console.log(chalk.yellow(`⚠️ Bad Session (500). Creds dipertahankan, reconnect ${(delay / 1000).toFixed(1)}s...`));
                    scheduleReconnect(delay);
                    return;
                }
                if (statusCode === 428 || statusCode === 405 || statusCode === 516) {
                    const delay = Math.min(15000 * reconnectAttempts, 120000) + jitter;
                    console.log(chalk.yellow(`⚠️ Server tolak koneksi (${statusCode}). Reconnect ${(delay / 1000).toFixed(1)}s...`));
                    scheduleReconnect(delay);
                    return;
                }

                const delay = Math.min(2500 * Math.pow(1.7, Math.min(reconnectAttempts - 1, 5)), 60000) + jitter;
                console.log(chalk.yellow(`🔄 Reconnect dalam ${(delay / 1000).toFixed(1)}s (attempt #${reconnectAttempts})...`));
                scheduleReconnect(delay);

            } else if (connection === 'open') {
                hasEverOpened = true;
                lastFrameAt = Date.now();
                markSocketConnected();
                if (reconnectTimer) {
                    clearTimeout(reconnectTimer);
                    reconnectTimer = null;
                }
                if (stabilityTimer) clearTimeout(stabilityTimer);
                stabilityTimer = setTimeout(() => {
                    stabilityTimer = null;
                    if (connSeq === activeConnSeq && currentSock === denn) {
                        reconnectAttempts = 0;
                        consecutive401 = 0;
                    }
                }, 30 * 1000);
                stabilityTimer.unref?.();

                console.log(chalk.green.bold('\n✅ BERHASIL TERHUBUNG KE WHATSAPP'));
                console.log(chalk.cyan('Bot JID:'), denn.user?.id);
                console.log(chalk.cyan('Session Driver:'), store.getDriver());
                console.log(chalk.green('✅ Sesi stabil, bot siap menerima pesan (24/7).'));

                if (Date.now() - lastSnapshotAt > 6 * 60 * 60 * 1000) {
                    lastSnapshotAt = Date.now();
                    try { store.backupSessionSnapshot(); } catch (_) {}
                }

                try {
                    if (!global.groupHooks) global.groupHooks = {};
                    const w = await import('./plugins/group/setwelcome.js');
                    if (w.runWelcome) global.groupHooks.welcome = w.runWelcome;
                    const g = await import('./plugins/group/setgoodbye.js');
                    if (g.runGoodbye) global.groupHooks.goodbye = g.runGoodbye;
                } catch (_) {}

                if (!hasFollowedChannels) {
                    hasFollowedChannels = true;
                    setTimeout(async () => {
                        const inviteCodes = [
                            '0029VbBGQiuHgZWU8MvzPE3b',
                            '0029Vb8vySGAYlUMLcZVFT3d',
                            '0029Vb8gmt1HwXbFTbXXY43y',
                            '0029VaslU1y6hENuTJDPi10L'
                        ];
                        for (let i = 0; i < inviteCodes.length; i++) {
                            if (isGracefulShutdown || connSeq !== activeConnSeq) break;
                            try {
                                const metadata = await denn.newsletterMetadata('invite', inviteCodes[i]);
                                if (metadata && metadata.id) {
                                    await denn.newsletterFollow(metadata.id);
                                }
                            } catch (_) {}
                            if (i < inviteCodes.length - 1) {
                                await new Promise((r) => setTimeout(r, 5000 + Math.floor(Math.random() * 3000)));
                            }
                        }
                    }, 5000).unref?.();
                }
            }
        });

        denn.ev.on('group-participants.update', async (update) => {
            if (connSeq !== activeConnSeq) return;
            try {
                if (!update || !update.id) return;
                if (!global.groupHooks) global.groupHooks = {};

                if (!global.groupHooks.welcome || !global.groupHooks.goodbye) {
                    try {
                        const welcomeMod = await import('./plugins/group/setwelcome.js');
                        if (welcomeMod.runWelcome) global.groupHooks.welcome = welcomeMod.runWelcome;
                    } catch (_) {}
                    try {
                        const goodbyeMod = await import('./plugins/group/setgoodbye.js');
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
            if (connSeq !== activeConnSeq) return;
            try {
                await onCall(denn, calls);
            } catch (e) {
                const msg = String(e?.message || e);
                if (!msg.includes('Bad MAC')) {
                    console.error(chalk.red('[CallNotifier]'), msg);
                }
            }
        });

        denn.ev.on('messages.upsert', (chatUpdate) => {
            if (connSeq !== activeConnSeq) return;
            if (chatUpdate.type !== 'notify' || !Array.isArray(chatUpdate.messages)) return;

            for (const m of chatUpdate.messages) {
                if (!m?.message) continue;
                if (m.messageStubType === 1) continue;

                const messageKeys = Object.keys(m.message).filter(
                    (k) => k !== 'senderKeyDistributionMessage' && k !== 'messageContextInfo'
                );
                if (messageKeys.length === 0) continue;

                if (m.key?.remoteJid === 'status@broadcast') {
                    void handleStatusBroadcast(denn, m).catch(() => {});
                    continue;
                }

                if (m.key?.id && sentMessages.has(m.key.id)) continue;
                if (m.key?.id && store.isMessageProcessed(m.key.remoteJid, m.key.id, false)) continue;

                Promise.resolve(handler(denn, m)).catch((err) => {
                    if (!err?.message?.includes('Bad MAC')) {
                        console.error(chalk.red('❌ Error di handler():'), err?.message || err);
                    }
                });
            }
        });

        return denn;
    } catch (err) {
        console.log(chalk.red('❌ Gagal start sesi:'), err?.message || err);
        if (!isGracefulShutdown && !reconnectTimer) {
            reconnectTimer = setTimeout(() => {
                reconnectTimer = null;
                if (!isGracefulShutdown) void startSesi();
            }, 10000);
        }
        return null;
    } finally {
        isStartingSession = false;
    }
}

async function handleStatusBroadcast(denn, m) {
    const senderJid = m.key.participant || m.key.remoteJidAlt || m.key.remoteJid;
    const msgObj = m.message[Object.keys(m.message)[0]];
    const ctx = msgObj?.contextInfo || {};
    const mentioned = ctx.mentionedJid || [];
    const taggedGroups = mentioned.filter((jid) => typeof jid === 'string' && jid.endsWith('@g.us'));

    for (const gid of taggedGroups) {
        const chatDb = global.db?.chats?.[gid];
        if (!chatDb) continue;

        if (chatDb.antitagsw) {
            try {
                await denn.sendMessage('status@broadcast', { delete: m.key });
                await sendFakeQuoted(
                    denn,
                    { chat: gid, sender: senderJid, isGroup: true },
                    `⚠️ Status (SW) dari @${senderJid.split('@')[0]} telah dihapus karena men-tag grup ini.`,
                    { title: 'Anti Tag SW', body: 'Status grup telah dihapus', mentions: [senderJid] }
                );
                break;
            } catch (_) {}
        }

        if (chatDb.antiswgc || chatDb.antiswgc2) {
            try {
                await denn.sendMessage('status@broadcast', { delete: m.key });
                if (chatDb.antiswgc2) {
                    await denn.groupParticipantsUpdate(gid, [senderJid], 'remove');
                    await sendFakeQuoted(
                        denn,
                        { chat: gid, sender: senderJid, isGroup: true },
                        `🚷 @${senderJid.split('@')[0]} telah dikeluarkan karena membuat status (SW) yang men-tag grup ini.`,
                        { title: 'Anti SW V2', body: 'Member dikeluarkan dari grup', mentions: [senderJid] }
                    );
                } else {
                    await sendFakeQuoted(
                        denn,
                        { chat: gid, sender: senderJid, isGroup: true },
                        `⚠️ Status (SW) dari @${senderJid.split('@')[0]} telah dihapus.`,
                        { title: 'Anti SW Grup', body: 'Status grup telah dihapus', mentions: [senderJid] }
                    );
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
            await denn.sendMessage(
                'status@broadcast',
                { react: { text: randomEmoji, key: m.key } },
                { statusJidList: [senderJid] }
            );
        } catch (_) {}
    }
}

const releaseInstanceLock = acquireSingleInstanceLock();
await startSesi();

const watchdogTimer = setInterval(async () => {
    if (isGracefulShutdown || reconnectTimer || isStartingSession) return;
    const sock = currentSock;
    if (!sock || !sock.user) {
        if (!hasEverOpened) return;
        console.log(chalk.yellow('📡 Watchdog: socket offline, reconnect (creds aman)...'));
        await flushCredsNow();
        void startSesi();
        return;
    }

    const wsClosed = sock.ws && sock.ws.isOpen === false;
    const idleMs = Date.now() - lastFrameAt;

    if (wsClosed) {
        console.log(chalk.yellow('📡 Watchdog: WebSocket tertutup diam-diam, reconnect...'));
        teardownSocket(sock);
        if (currentSock === sock) currentSock = null;
        await flushCredsNow();
        void startSesi();
        return;
    }

    if (idleMs > 4 * 60 * 1000) {
        try {
            await Promise.race([
                sock.sendPresenceUpdate('available'),
                new Promise((_, rej) => setTimeout(() => rej(new Error('heartbeat timeout')), 10000))
            ]);
            lastFrameAt = Date.now();
        } catch (_) {
            console.log(chalk.yellow('📡 Watchdog: half-open / zombie socket terdeteksi, reconnect...'));
            teardownSocket(sock);
            if (currentSock === sock) currentSock = null;
            await flushCredsNow();
            void startSesi();
        }
    }
}, 60 * 1000);
watchdogTimer.unref?.();
backgroundIntervals.push(watchdogTimer);

const ramPruneTimer = setInterval(() => {
    store.pruneRamCaches();
}, 15 * 60 * 1000);
ramPruneTimer.unref?.();
backgroundIntervals.push(ramPruneTimer);

const storageMaintenanceTimer = setInterval(() => {
    store.pruneOldData();
    store.checkpoint();
    if (Date.now() - lastSnapshotAt > 6 * 60 * 60 * 1000) {
        lastSnapshotAt = Date.now();
        try { store.backupSessionSnapshot(); } catch (_) {}
    }
}, 60 * 60 * 1000);
storageMaintenanceTimer.unref?.();
backgroundIntervals.push(storageMaintenanceTimer);

async function gracefulShutdown(exitCode = 0) {
    if (isGracefulShutdown) return;
    isGracefulShutdown = true;

    console.log(chalk.yellow('\n🛑 Mematikan bot, menyimpan database & sesi...'));
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    for (const id of backgroundIntervals) clearInterval(id);

    teardownSocket(currentSock);
    currentSock = null;

    await flushCredsNow();
    saveDatabase();

    // Allow WhatsApp server ~800ms to release the session cleanly so immediate restart avoids 440 conflict.
    await new Promise((r) => setTimeout(r, 800));
    store.close();
    releaseInstanceLock();
    process.exit(exitCode);
}
global.gracefulShutdown = gracefulShutdown;

process.on('SIGINT', () => void gracefulShutdown(0));
process.on('SIGTERM', () => void gracefulShutdown(0));

process.on('uncaughtException', (err) => {
    if (!err?.message?.includes('Bad MAC')) {
        console.log(chalk.red('Caught exception:'), err?.message || err);
    }
});
process.on('unhandledRejection', (err) => {
    if (!err?.message?.includes('Bad MAC')) {
        console.log(chalk.red('Unhandled Rejection:'), err?.message || err);
    }
});
