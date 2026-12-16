export default {
    command: ['restart'],
    category: 'owner',
    execute: async (denn, m, { isOwner }) => {
        if (!isOwner) return m.reply(global.msg.owner)
        await m.reply('🔄 Merestart bot...')
        if (typeof global.gracefulShutdown === 'function') {
            await global.gracefulShutdown(0)
        } else {
            process.exit(0)
        }
    }
};