/* * Name : Handler
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import chalk from 'chalk';
import { getUser, getAllUsers } from './lib/userdb.js';
import { getUser as getRpgUser } from './lib/rpg.js';
import { sendFakeQuoted } from './lib/fakequoted.js';
import { isPremium as checkPremium, migrateFromMainDb } from './lib/premiumdb.js';
import { isBlacklisted } from './lib/blacklist.js';
import store from './lib/store.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOT_START_TIME = Date.now();
let LAST_CONNECTED_AT = BOT_START_TIME;
const STALE_MESSAGE_MAX_AGE_MS = 60 * 1000;
const CLOCK_SKEW_TOLERANCE_MS = 10 * 1000;

export const markSocketConnected = () => {
    LAST_CONNECTED_AT = Date.now();
};

function extractTimestampMs(rawTs) {
    if (rawTs == null) return 0;
    let sec = 0;
    if (typeof rawTs === 'number') {
        sec = rawTs;
    } else if (typeof rawTs === 'bigint') {
        sec = Number(rawTs);
    } else if (typeof rawTs === 'string') {
        sec = Number(rawTs);
    } else if (typeof rawTs === 'object') {
        if (typeof rawTs.toNumber === 'function') {
            sec = rawTs.toNumber();
        } else if (typeof rawTs.low === 'number') {
            sec = rawTs.low >>> 0;
        }
    }
    if (!Number.isFinite(sec) || sec <= 0) return 0;
    return sec > 1e12 ? sec : sec * 1000;
}

const plugins = new Map();
global.plugins = plugins;

if (!(global.passiveListeners instanceof Map)) {
    global.passiveListeners = new Map();
}

export const loadPlugins = async (dir) => {
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const file of files) {
        const fullPath = path.join(dir, file.name);
        if (file.isDirectory()) {
            if (file.name === 'jadibot') continue;
            await loadPlugins(fullPath);
        } else if (file.name.endsWith('.js') && !file.name.startsWith('_')) {
            if (fullPath.includes(`${path.sep}jadibot${path.sep}`)) continue;
            try {
                const pluginUrl = pathToFileURL(fullPath).href + `?update=${Date.now()}`;
                const module = await import(pluginUrl);
                const plugin = module.default;
                if (plugin && plugin.command) {
                    const cmds = Array.isArray(plugin.command) ? plugin.command : [plugin.command];
                    cmds.forEach(cmd => {
                        if (typeof cmd === 'string' && cmd.trim()) {
                            plugins.set(cmd.toLowerCase().trim(), plugin);
                        }
                    });
                }
            } catch (err) {
                console.error(chalk.red(`⚠️ Gagal load plugin: ${file.name}`), err.message);
            }
        }
    }
};

const loadSpecialPlugins = async (dir) => {
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const file of files) {
        const fullPath = path.join(dir, file.name);
        if (file.isDirectory()) {
            await loadSpecialPlugins(fullPath);
        } else if (file.name.endsWith('.js') && file.name.startsWith('_')) {
            try {
                const pluginUrl = pathToFileURL(fullPath).href + `?update=${Date.now()}`;
                await import(pluginUrl);
            } catch (err) {
                console.error(chalk.red(`⚠️ Gagal load listener: ${file.name}`), err.message);
            }
        }
    }
};

const initPlugins = async () => {
    try { migrateFromMainDb(); } catch (_) {}
    await loadPlugins(path.join(__dirname, 'plugins'));
    await loadSpecialPlugins(path.join(__dirname, 'plugins'));
    console.log(chalk.yellow(`✅ Memuat ${plugins.size} fitur plugin (ESM Split).`));
};
export const pluginsReady = initPlugins();

global.reloadPlugins = async () => {
    plugins.clear();
    await loadPlugins(path.join(__dirname, 'plugins'));
    await loadSpecialPlugins(path.join(__dirname, 'plugins'));
    try {
        if (!global.groupHooks) global.groupHooks = {};
        const w = await import('./plugins/group/setwelcome.js?update=' + Date.now());
        if (w.runWelcome) global.groupHooks.welcome = w.runWelcome;
        const g = await import('./plugins/group/setgoodbye.js?update=' + Date.now());
        if (g.runGoodbye) global.groupHooks.goodbye = g.runGoodbye;
    } catch (_) {}
    return plugins.size;
};

function parseInteractiveResponse(m) {
    const tryParse = (val) => {
        if (!val) return '';
        if (typeof val === 'object') return val.id || val.selectedId || val.selectedRowId || '';
        if (typeof val === 'string') {
            const trimmed = val.trim();
            if (trimmed.startsWith('{')) {
                try {
                    const p = JSON.parse(trimmed);
                    return p.id || p.selectedId || p.selectedRowId || '';
                } catch { return ''; }
            }
            return trimmed;
        }
        return '';
    };

    try {
        const ir = m.message.interactiveResponseMessage;
        if (ir) {
            const nfr = ir.nativeFlowResponseMessage;
            if (nfr) {
                const r = tryParse(nfr.paramsJson) || nfr.selectedId || nfr.selectedRowId;
                if (r) return r;
            }
            const r2 = ir.selectedId || ir.selectedButtonId || ir.selectedRowId;
            if (r2) return r2;
        }

        const lr = m.message.listResponseMessage;
        if (lr) {
            const r = lr.singleSelectReply?.selectedRowId || lr.selectedRowId || lr.title || lr.body?.text;
            if (r) return r;
        }

        const br = m.message.buttonsResponseMessage;
        if (br?.selectedButtonId) return br.selectedButtonId;

        const tr = m.message.templateButtonReplyMessage;
        if (tr?.selectedId) return tr.selectedId;

        return '';
    } catch (_) {
        return '';
    }
}

export const handler = async (denn, m) => {
    try {
        let messageKeys = Object.keys(m.message || {}).filter(key =>
            key !== 'senderKeyDistributionMessage' && key !== 'messageContextInfo'
        );
        if (messageKeys.length === 0) return;

        let type = messageKeys[0];
        if (type === 'ephemeralMessage' || type === 'viewOnceMessage' || type === 'viewOnceMessageV2' || type === 'viewOnceMessageV2Extension') {
            m.message = m.message[type].message;
            type = Object.keys(m.message)[0];
        }

        let rawJid = m.key.remoteJid || '';
        let chatJid = rawJid;
        let senderJid = m.key.participant || m.key.remoteJidAlt || rawJid;

        if (chatJid.endsWith('@newsletter')) return;
        m.isGroup = chatJid.endsWith('@g.us');

        let chatAlt = null;
        if (!m.isGroup && !chatJid.endsWith('@newsletter')) {
            const alt = m.key.remoteJidAlt || m.key.participantAlt || null;
            if (alt && alt !== chatJid) {
                chatAlt = alt;
            } else if (chatJid.endsWith('@lid')) {
                chatAlt = store.getPn(chatJid);
            } else if (chatJid.endsWith('@s.whatsapp.net')) {
                chatAlt = store.getLid(chatJid);
            }
        }
        m.chat = chatJid;
        m.chatAlt = chatAlt && chatAlt !== chatJid ? chatAlt : null;
        m.sender = senderJid;

        if (m.key.participantAlt) m.senderAlt = m.key.participantAlt;
        else if (m.key.remoteJidAlt && !m.isGroup) m.senderAlt = m.key.remoteJidAlt;
        else m.senderAlt = null;

        if (!m.senderAlt && m.sender) {
            if (String(m.sender).endsWith('@lid')) m.senderAlt = store.getPn(m.sender);
            else if (String(m.sender).endsWith('@s.whatsapp.net')) m.senderAlt = store.getLid(m.sender);
        }

        if (m.sender && m.senderAlt) store.saveLidMapping(m.sender, m.senderAlt);
        if (rawJid && m.chatAlt) store.saveLidMapping(rawJid, m.chatAlt);

        const msgTimestamp = extractTimestampMs(m.messageTimestamp);
        if (msgTimestamp > 0) {
            const now = Date.now();
            const readyCutoff = Math.max(BOT_START_TIME, LAST_CONNECTED_AT) - CLOCK_SKEW_TOLERANCE_MS;
            if (msgTimestamp < readyCutoff || (now - msgTimestamp) > STALE_MESSAGE_MAX_AGE_MS) {
                if (m.key?.id) store.markMessageProcessed(m.chat, m.key.id, false);
                return;
            }
        }

        m.mtype = type;

        const content = m.message[type];
        m.msg = content;

        const contextInfo = content?.contextInfo || {};
        m.mentionedJid = contextInfo.mentionedJid || [];
        if (Array.isArray(m.mentionedJid) === false) m.mentionedJid = [];

        if (contextInfo?.quotedMessage) {
            const quotedMsg = contextInfo.quotedMessage;
            const quotedType = Object.keys(quotedMsg)[0];
            m.quoted = {
                key: {
                    remoteJid: m.chat,
                    fromMe: false,
                    id: contextInfo.stanzaId,
                    participant: contextInfo.participant
                },
                message: quotedMsg,
                mtype: quotedType,
                msg: quotedMsg[quotedType],
                sender: contextInfo.participant
            };
            m.quoted.text = typeof m.quoted.msg === 'string'
                ? m.quoted.msg
                : (m.quoted.msg?.text || m.quoted.msg?.caption || '');
        }

        m.reply = async (text, options = {}) => {
            const textStr = String(text || '').trim();
            if (!textStr && !options.image && !options.video && !options.document && !options.audio && !options.sticker) {
                return;
            }
            if (global.autotyping) {
                try {
                    await denn.sendPresenceUpdate('composing', m.chat);
                    const delay = Math.min(textStr.length * 25, 2500);
                    await new Promise(resolve => setTimeout(resolve, delay));
                } catch (_) {}
            }
            const payload = { text: textStr, ...options };
            if (options?.linkPreview) {
                return await denn.sendMessage(m.chat, payload, { quoted: m });
            }
            try {
                return await denn.sendMessage(m.chat, payload, { quoted: m });
            } catch (e1) {
                try {
                    return await denn.sendMessage(m.chat, payload);
                } catch (e2) {
                    let lastErr = e2;
                    if (textStr) {
                        try {
                            return await denn.sendMessage(m.chat, { text: textStr });
                        } catch (e3) {
                            lastErr = e3;
                        }
                    }
                    if (m.chatAlt && m.chatAlt !== m.chat) {
                        try {
                            return await denn.sendMessage(m.chatAlt, payload);
                        } catch (e4) {
                            lastErr = e4;
                            if (textStr) {
                                try {
                                    return await denn.sendMessage(m.chatAlt, { text: textStr });
                                } catch (e5) {
                                    lastErr = e5;
                                }
                            }
                        }
                    }
                    throw lastErr;
                }
            }
        };

        const safeDeliver = async (text) => {
            const textStr = String(text || '').trim();
            if (!textStr) return null;
            let lastErr = null;
            try {
                return await denn.sendMessage(m.chat, { text: textStr }, { quoted: m });
            } catch (e1) {
                lastErr = e1;
                try {
                    return await denn.sendMessage(m.chat, { text: textStr });
                } catch (e2) {
                    lastErr = e2;
                }
            }
            if (m.chatAlt && m.chatAlt !== m.chat) {
                try {
                    return await denn.sendMessage(m.chatAlt, { text: textStr });
                } catch (e3) {
                    lastErr = e3;
                }
            }
            if (!m.isGroup) {
                const fallbacks = [m.sender, m.senderAlt].filter((j) => j && j !== m.chat && j !== m.chatAlt);
                for (const jid of fallbacks) {
                    try {
                        return await denn.sendMessage(jid, { text: textStr });
                    } catch (e4) {
                        lastErr = e4;
                    }
                }
            }
            if (lastErr) throw lastErr;
            return null;
        };


        let body = '';
        switch (m.mtype) {
            case 'conversation':
                body = m.message.conversation || '';
                break;
            case 'imageMessage':
                body = m.message.imageMessage?.caption || '';
                break;
            case 'videoMessage':
                body = m.message.videoMessage?.caption || '';
                break;
            case 'extendedTextMessage':
                body = m.message.extendedTextMessage?.text || '';
                break;
            case 'stickerMessage':
                body = m.message.stickerMessage?.caption || '';
                break;
            case 'documentMessage':
                body = m.message.documentMessage?.caption || '';
                break;
            case 'audioMessage':
                body = '';
                break;
            case 'interactiveResponseMessage':
            case 'listResponseMessage':
            case 'buttonsResponseMessage':
            case 'templateButtonReplyMessage':
                body = parseInteractiveResponse(m);
                break;
            default:
                body = '';
        }

        const senderAliases = store.getAllAliases(m.sender, m.senderAlt);
        if (Array.isArray(global.db?.banned) && senderAliases.some((a) => global.db.banned.includes(a))) return;

        let botNumber = '';
        try {
            botNumber = await denn.decodeJid(denn.user.id);
        } catch (_) {
            botNumber = denn.user?.id || '';
        }

        const cleanJid = (jid) => jid ? String(jid).split(':')[0].split('@')[0] : '';

        const checkAdmin = async () => {
            if (!m.isGroup) return { isAdmin: false, isBotAdmin: false };
            try {
                let metadata = store.getGroupMetadata(m.chat, { maxAgeMs: 5 * 60 * 1000 });
                if (!metadata) {
                    metadata = await denn.groupMetadata(m.chat);
                }
                const participants = metadata?.participants || [];
                const botIdentities = new Set();
                if (denn.user?.id) botIdentities.add(cleanJid(denn.user.id));
                if (denn.user?.lid) botIdentities.add(cleanJid(denn.user.lid));
                if (denn.user?.phoneNumber) botIdentities.add(cleanJid(denn.user.phoneNumber));
                if (botNumber) botIdentities.add(cleanJid(botNumber));
                const senderIdentities = new Set();
                senderIdentities.add(cleanJid(m.sender));
                if (m.key?.participant) senderIdentities.add(cleanJid(m.key.participant));
                if (m.key?.participantAlt) senderIdentities.add(cleanJid(m.key.participantAlt));
                if (m.key?.participantPn) senderIdentities.add(cleanJid(m.key.participantPn));
                if (m.key?.remoteJidAlt) senderIdentities.add(cleanJid(m.key.remoteJidAlt));
                const matchIdentity = (p, identitySet) => {
                    const pIds = [
                        cleanJid(p.id),
                        p.lid ? cleanJid(p.lid) : null,
                        p.jid ? cleanJid(p.jid) : null,
                        p.phoneNumber ? cleanJid(p.phoneNumber) : null,
                    ].filter(Boolean);
                    return pIds.some(id => identitySet.has(id));
                };
                const senderPart = participants.find(p => matchIdentity(p, senderIdentities));
                const botPart = participants.find(p => matchIdentity(p, botIdentities));
                return {
                    isAdmin: senderPart?.admin === 'admin' || senderPart?.admin === 'superadmin',
                    isBotAdmin: botPart?.admin === 'admin' || botPart?.admin === 'superadmin'
                };
            } catch (e) {
                return { isAdmin: false, isBotAdmin: false };
            }
        };

        const resolvedPn = String(m.sender || '').endsWith('@s.whatsapp.net')
            ? m.sender
            : (String(m.senderAlt || '').endsWith('@s.whatsapp.net')
                ? m.senderAlt
                : (store.getPn(m.sender) || m.sender || ''));
        const senderNum = String(resolvedPn).split('@')[0].split(':')[0].replace(/\D/g, '');
        const botOwnerNum = String(global.owner);
        if (global.db && !Array.isArray(global.db.owners)) global.db.owners = [];
        const dynamicOwners = global.db?.owners || [];
        const isOwner = (senderNum && senderNum === botOwnerNum) || (senderNum && dynamicOwners.includes(senderNum)) || m.key.fromMe;
        const isPremium = isOwner || senderAliases.some((a) => checkPremium(a));

        // Blacklist: chat / grup / user — bot tidak respon sama sekali (kecuali owner)
        try {
            const blIds = [...new Set([m.chat, m.chatAlt, ...senderAliases].filter(Boolean))];
            if (!isOwner && blIds.some((j) => isBlacklisted(j))) return;
        } catch (_) {}

        if (m.isGroup && body && !isOwner) {
            const chatDb = global.db.chats?.[m.chat];
            if (chatDb && chatDb.antilink) {
                const linkRegex = /(https?:\/\/[^\s]+)|(wa\.me\/[^\s]+)|(chat\.whatsapp\.com\/[^\s]+)/gi;
                if (linkRegex.test(body)) {
                    const { isAdmin, isBotAdmin } = await checkAdmin();
                    if (!isAdmin && isBotAdmin) {
                        try {
                            await denn.sendMessage(m.chat, { delete: m.key });
                            await denn.sendMessage(m.chat, {
                                text: `⚠️ *ANTILINK DETEKSI*\n\n@${m.sender.split('@')[0]} pesan kamu dihapus karena mengandung link.`,
                                mentions: [m.sender]
                            });
                        } catch (e) {
                            console.error('[Antilink] Gagal hapus:', e.message);
                        }
                        return;
                    }
                }
            }
        }

        const prefixMatch = body ? body.match(/^[^a-zA-Z0-9\s]/) : null;
        const isCommand = !!prefixMatch;

        if (!isCommand && global.passiveListeners instanceof Map) {
            const listeners = [];
            if (global.passiveListeners.has(m.chat)) {
                listeners.push(global.passiveListeners.get(m.chat));
            }
            for (const [key, fn] of global.passiveListeners) {
                if (key.startsWith('*') && key !== m.chat) {
                    listeners.push(fn);
                }
            }
            for (const passive of listeners) {
                if (typeof passive === 'function') {
                    try {
                        const consumed = await passive(denn, m, body || '');
                        if (consumed === true) return;
                    } catch (err) {
                        console.error(chalk.red('[passiveListener]'), err.message);
                    }
                }
            }
        }

        if (!body || typeof body !== 'string' || !isCommand) {
            if (m.key?.id) store.markMessageProcessed(m.chat, m.key.id, false);
            return;
        }

        const prefix = prefixMatch[0];
        const args = body.slice(prefix.length).trim().split(/ +/);
        const command = args.shift()?.toLowerCase();
        if (!command) {
            if (m.key?.id) store.markMessageProcessed(m.chat, m.key.id, false);
            return;
        }
        const text = args.join(' ');

        if (global.db && global.db.public === false && !isOwner) return;

        if (global.randomreact && command) {
            try {
                const emojis = ['🔥', '⚡', '👍', '😂', '✨', '💀', '🤖', '👐', '❤️', '😎'];
                const randomEmoji = emojis[Math.floor(Math.random() * emojis.length)];
                if (Math.random() < 0.35) {
                    await denn.sendMessage(m.chat, { react: { text: randomEmoji, key: m.key } });
                }
            } catch (_) {}
        }

        const getTarget = () => {
            let target = m.mentionedJid?.[0] ||
                (m.quoted ? m.quoted.sender : null) ||
                (text ? text.replace(/[^0-9]/g, '') + '@s.whatsapp.net' : null);
            return target || null;
        };

        const mime = (m.quoted?.msg || m.quoted)?.mimetype || '';
        const qmsg = (m.quoted?.msg || m.quoted);

        const plugin = plugins.get(command);
        if (!plugin) {
            if (m.key?.id) store.markMessageProcessed(m.chat, m.key.id, false);
            return;
        }
        if (m.key?.id) {
            if (store.isMessageProcessed(m.chat, m.key.id, true)) return;
            store.markMessageProcessed(m.chat, m.key.id, true);
        }
        if (plugin) {
            if (plugin.category === 'jadibot' || plugin.jadibotOnly === true) {
                return;
            }
            if (plugin.groupOnly && !m.isGroup) {
                return await safeDeliver('❌ Fitur ini hanya bisa digunakan di dalam grup!');
            }

            if (plugin.category === 'rpg' && !isOwner) {
                const rpgUser = getRpgUser(m.sender);
                if (rpgUser.jailUntil && rpgUser.jailUntil > Date.now()) {
                    const bypassJail = ['tebus', 'bail', 'keluarpenjara'];
                    if (!bypassJail.includes(command)) {
                        const sisa = Math.ceil((rpgUser.jailUntil - Date.now()) / 60000);
                        return sendFakeQuoted(denn, m, `🚔 *Kamu sedang di penjara!*\n\nTunggu *${sisa} menit* lagi atau ketik \`${prefix}tebus\` untuk menyuap polisi (Rp 50.000).`);
                    }
                }
            }

            let isRegistered = senderAliases.map((a) => getUser(a)).find(Boolean) || null;
            if (!isRegistered) {
                try {
                    const d = senderNum || String(m.sender || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                    if (d) {
                        const all = getAllUsers() || {};
                        for (const k of Object.keys(all)) {
                            const kd = String(k).split('@')[0].split(':')[0].replace(/\D/g, '');
                            if (kd === d) { isRegistered = all[k]; break; }
                        }
                    }
                } catch (_) {}
            }
            const bypassCommands = ['daftar', 'register', 'ceksn', 'sn', 'serial', 'cekserial'];

            if (!isRegistered && !bypassCommands.includes(command) && !isOwner) {
                const denyMsg = [
                    '⚠️ *AKSES DITOLAK*',
                    '',
                    'Kamu belum terdaftar sebagai pengguna bot ini.',
                    'Silakan daftar terlebih dahulu dengan format:',
                    '',
                    '`' + prefix + 'daftar <nama> <umur>`',
                    '',
                    '_Contoh:_',
                    '`' + prefix + 'daftar Budi 20`'
                ].join('\n');
                try {
                    await safeDeliver(denyMsg);
                } catch (_) {
                    try {
                        await denn.sendMessage(m.chat, { text: denyMsg });
                    } catch (_) {
                        try {
                            if (m.chatAlt) await denn.sendMessage(m.chatAlt, { text: denyMsg });
                        } catch (_) {}
                    }
                }
                return;
            }

            console.log(
                chalk.white.bgCyan.bold(` ${global.namabot || 'Bot'} `),
                chalk.blue.bold(`Pesan dari:`),
                chalk.yellow(`${m.sender.split('@')[0]}`),
                chalk.blue.bold(`| Command:`),
                chalk.green(`${prefix}${command}`)
            );
            if (plugin.premium === true && !isPremium) {
                return await safeDeliver(
                    '🔒 *FITUR PREMIUM*\n\n' +
                    'Fitur ini hanya tersedia untuk pengguna *Premium*.\n' +
                    'Hubungi owner untuk upgrade akun.'
                );
            }
            if ((plugin.category === 'owner' || plugin.owner === true) && !isOwner) {
                return await safeDeliver(global.msg?.owner || '❌ Fitur ini khusus Owner!');
            }

            let timeoutId;
            try {
                const execFn = plugin.execute || plugin.run || plugin.handler;
                if (typeof execFn === 'function') {
                    const timeoutPromise = new Promise((_, reject) => {
                        timeoutId = setTimeout(() => reject(new Error('Timeout plugin (maks 60 detik)')), 60000);
                    });
                    await Promise.race([
                        execFn(denn, m, { args, text, prefix, command, isOwner, isPremium, mime, qmsg, checkAdmin, getTarget, botNumber }),
                        timeoutPromise
                    ]);
                }
            } catch (err) {
                console.error(chalk.red(`Error di plugin ${command}:`), err.message);
                try {
                    await m.reply(`❌ Terjadi error saat menjalankan fitur *${command}*.\n\n_Log Error:_\n${err.message}`);
                } catch (_) {}
            } finally {
                if (timeoutId) clearTimeout(timeoutId);
            }
        }
    } catch (e) {
        if (e?.message && !e.message.includes('Bad MAC')) {
            console.log(chalk.red('❌ [handler.js] Error:'), e.message);
        }
    }
};