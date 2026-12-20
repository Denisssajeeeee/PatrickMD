export default {
    command: ['owner', 'creator'],
    category: 'jadibot',
    execute: async (denn, m) => {
        const ownerNum = String(global.owner || '').replace(/[^0-9]/g, '');
        const namaOwner = global.namaowner || 'Owner';
        const namabot = global.namabot || 'Bot';

        if (!ownerNum) {
            return m.reply(`👑 *OWNER INFO*\n\nNama: ${namaOwner}\nNomor: -`);
        }

        const vcard = 'BEGIN:VCARD\n' +
            'VERSION:3.0\n' +
            `FN:${namaOwner}\n` +
            `ORG:${namabot}\n` +
            `TEL;type=CELL;type=VOICE;waid=${ownerNum}:+${ownerNum}\n` +
            'END:VCARD';

        await denn.sendMessage(m.chat, {
            contacts: {
                displayName: `${namaOwner}`,
                contacts: [{ vcard }]
            }
        }, { quoted: m });

        return m.reply(
            `👑 *OWNER INFO*\n\n` +
            `📛 *Nama:* ${namaOwner}\n` +
            `📱 *Nomor:* wa.me/${ownerNum}\n` +
            `🤖 *Bot:* ${namabot}`
        );
    }
};