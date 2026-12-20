export default {
    command: ['ping'],
    category: 'jadibot',
    execute: async (denn, m) => {
        const start = Date.now();
        const text = `🏓 *Pong!*\n\n⏱️ *Latency:* ${Date.now() - start} ms`;
        return m.reply(text);
    }
};