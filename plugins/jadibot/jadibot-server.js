import os from 'os';

const formatUptime = (sec) => {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return `${d}d ${h}h ${m}m ${s}s`;
};

export default {
    command: ['serverinfo'],
    category: 'jadibot',
    execute: async (denn, m) => {
        const totalMem = (os.totalmem() / 1024 / 1024 / 1024).toFixed(2);
        const freeMem = (os.freemem() / 1024 / 1024 / 1024).toFixed(2);
        const usedMem = (os.totalmem() - os.freemem()) / 1024 / 1024 / 1024;
        const procMem = (process.memoryUsage().rss / 1024 / 1024).toFixed(2);
        const cpus = os.cpus();
        const cpuModel = cpus[0]?.model || 'Unknown';

        return m.reply(
            `🖥️ *SERVER INFO*\n\n` +
            `💻 *OS:* ${os.platform()} ${os.release()} (${os.arch()})\n` +
            `⚙️ *CPU:* ${cpuModel} (${cpus.length} core)\n` +
            `🧠 *RAM Sistem:* ${usedMem.toFixed(2)} GB / ${totalMem} GB\n` +
            `🟢 *RAM Kosong:* ${freeMem} GB\n` +
            `📦 *RAM Bot:* ${procMem} MB\n` +
            `⏱️ *Uptime:* ${formatUptime(process.uptime())}\n` +
            `🟢 *NodeJS:* ${process.version}`
        );
    }
};