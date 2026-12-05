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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
            await loadPlugins(fullPath);
        } else if (file.name.endsWith('.js') && !file.name.startsWith('_')) {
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
        m.chatAlt = null;
        if (!chatJid.endsWith('@g.us') && !chatJid.endsWith('@newsletter')) {
            const alt = m.key.remoteJidAlt || m.key.participantAlt || null;
            if (chatJid.endsWith('@lid') && alt && String(alt).endsWith('@s.whatsapp.net')) {
                m.chatAlt = chatJid;
                chatJid = alt;
            } else if (alt && alt !== chatJid) {
                m.chatAlt = alt;
            }
        }
        m.chat = chatJid;
        m.sender = senderJid;
        if (m.key.participantAlt) m.senderAlt = m.key.participantAlt;
        else if (m.key.remoteJidAlt && !String(rawJid).endsWith('@g.us')) m.senderAlt = m.key.remoteJidAlt;
        else m.senderAlt = null;
        if (m.sender && String(m.sender).endsWith('@lid') && m.senderAlt && String(m.senderAlt).endsWith('@s.whatsapp.net')) {
        } else if (m.key.remoteJidAlt && String(m.key.remoteJidAlt).endsWith('@s.whatsapp.net') && !m.senderAlt) {
            m.senderAlt = m.key.remoteJidAlt;
        }
        m.isGroup = m.chat.endsWith('@g.us');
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
            const targets = [m.chat];
            if (m.chatAlt && m.chatAlt !== m.chat) targets.push(m.chatAlt);
            let lastErr;
            for (const jid of targets) {
                try {
                    return await denn.sendMessage(jid, payload, { quoted: m });
                } catch (e1) {
                    lastErr = e1;
                    try {
                        return await denn.sendMessage(jid, payload);
                    } catch (e2) {
                        lastErr = e2;
                        try {
                            return await denn.sendMessage(jid, { text: textStr });
                        } catch (e3) {
                            lastErr = e3;
                        }
                    }
                }
            }
            throw lastErr;
        };

        const safeDeliver = async (text) => {
            const textStr = String(text || '').trim();
            if (!textStr) return null;
            const targets = [];
            if (m.chat) targets.push(m.chat);
            if (m.chatAlt && m.chatAlt !== m.chat) targets.push(m.chatAlt);
            if (!m.isGroup) {
                if (m.sender && !targets.includes(m.sender)) targets.push(m.sender);
                if (m.senderAlt && !targets.includes(m.senderAlt)) targets.push(m.senderAlt);
            }
            let lastErr = null;
            for (const jid of targets) {
                try {
                    return await denn.sendMessage(jid, { text: textStr });
                } catch (e) {
                    lastErr = e;
                }
            }
            try {
                return await denn.sendMessage(m.chat, { text: textStr }, { quoted: m });
            } catch (e) {
                lastErr = e;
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

        if (Array.isArray(global.db?.banned) && global.db.banned.includes(m.sender)) return;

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
                const metadata = await denn.groupMetadata(m.chat);
                const participants = metadata.participants || [];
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

        const senderNum = m.sender.split('@')[0];
        const botOwnerNum = String(global.owner);
        if (global.db && !Array.isArray(global.db.owners)) global.db.owners = [];
        const dynamicOwners = global.db?.owners || [];
        const isOwner = (senderNum === botOwnerNum) || dynamicOwners.includes(senderNum) || m.key.fromMe;
        const isPremium = isOwner || checkPremium(m.sender) || (m.senderAlt && checkPremium(m.senderAlt));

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

        if (!body || typeof body !== 'string') return;
        if (!isCommand) return;

        const prefix = prefixMatch[0];
        const args = body.slice(prefix.length).trim().split(/ +/);
        const command = args.shift()?.toLowerCase();
        if (!command) return;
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
        if (plugin) {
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

            let isRegistered = getUser(m.sender) || (m.senderAlt && getUser(m.senderAlt));
            if (!isRegistered) {
                try {
                    const d = String(m.sender || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                    if (d) {
                        const all = getAllUsers() || {};
                        for (const k of Object.keys(all)) {
                            const kd = String(k).split('@')[0].split(':')[0].replace(/\D/g, '');
                            if (kd === d) { isRegistered = all[k]; break; }
                        }
                    }
                } catch (_) {}
            }
            const bypassCommands = ['daftar', 'register'];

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

            try {
                const execFn = plugin.execute || plugin.run || plugin.handler;
                if (typeof execFn === 'function') {
                    const timeoutPromise = new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('Timeout plugin (maks 60 detik)')), 60000)
                    );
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
            }
        }
    } catch (e) {
        if (e?.message && !e.message.includes('Bad MAC')) {
            console.log(chalk.red('❌ [handler.js] Error:'), e.message);
        }
    }
};