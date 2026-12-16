/* * Name : Bot Status
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import os from 'os';
import { generateWAMessageFromContent } from '@rexxhayanasi/elaina-baileys';
import { clockString, formatSize } from '../../lib/helper.js';
const CHANNEL_INVITE = '0029Vb8vySGAYlUMLcZVFT3d';
let channelCache = null;
const getChannelInfo = async (denn) => {
    if (channelCache && Date.now() - channelCache.ts < 3600000) {
        return channelCache;
    }

    try {
        const meta = await denn.newsletterMetadata('invite', CHANNEL_INVITE);
        if (meta?.id) {
            channelCache = {
                jid: meta.id,
                name: meta.name || 'PatrickMD',
                ts: Date.now()
            };
            return channelCache;
        }
    } catch (_) {}

    if (global.idch && global.idch.endsWith('@newsletter')) {
        return {
            jid: global.idch,
            name: global.namabot || 'PatrickMD',
            ts: Date.now()
        };
    }

    throw new Error('Gagal ambil info channel');
};

export default {
    command: ['botstat', 'statbot'],
    category: 'info',
    execute: async (denn, m) => {
        const up = clockString(process.uptime() * 1000);
        const ram = `${formatSize(os.totalmem() - os.freemem())} / ${formatSize(os.totalmem())}`;

        const text =
`┌─ *BOT STATUS* ─┐
│ 🏷️ Nama    : ${global.namabot || 'Bot'}
│ 👑 Owner   : ${global.namaowner || '-'}
│ ⚡ Command  : ${global.plugins?.size || 0}
│ ⏱️ Runtime : ${up}
│ 💻 Platform: ${os.platform()}
│ 🟢 Node    : ${process.version}
│ 🧠 RAM     : ${ram}
│ 🌐 Mode    : ${global.db?.public ? 'Public' : 'Self'}
└──────────────`;

        try {
            const channel = await getChannelInfo(denn);

            const msg = generateWAMessageFromContent(
                m.chat,
                {
                    extendedTextMessage: {
                        text,
                        contextInfo: {
                            forwardingScore: 999,
                            isForwarded: true,
                            forwardedNewsletterMessageInfo: {
                                newsletterJid: channel.jid,
                                newsletterName: channel.name,
                                serverMessageId: Math.floor(Date.now() / 1000) % 1000000000
                            }
                        }
                    }
                },
                {
                    userJid: denn.user?.id || denn.user?.lid
                }
            );

            await denn.relayMessage(m.chat, msg.message, {
                messageId: msg.key.id
            });

        } catch (_) {
            const { sendFakeQuoted } = await import('../../lib/fakequoted.js');
            await sendFakeQuoted(denn, m, text, {
                title: 'Bot Status',
                body: global.namabot || 'Info'
            });
        }
    }
};