import os from 'os';

export default {
    command: ['kecepatan'],
    category: 'jadibot',
    execute: async (denn, m) => {
        const start = process.hrtime.bigint();
        for (let i = 0; i < 1e6; i++) {}
        const end = process.hrtime.bigint();
        const ms = Number(end - start) / 1e6;
        const mem = process.memoryUsage();
        const rss = (mem.rss / 1024 / 1024).toFixed(2);
        const heap = (mem.heapUsed / 1024 / 1024).toFixed(2);

        return m.reply(
            `⚡ *SPEED TEST*\n\n` +
            `🔢 *Benchmark:* ${ms.toFixed(2)} ms\n` +
            `📊 *RSS:* ${rss} MB\n` +
            `🧠 *Heap:* ${heap} MB\n` +
            `⚙️ *CPU Cores:* ${os.cpus().length}`
        );
    }
};