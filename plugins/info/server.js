import os from 'os'
import { generateWAMessageFromContent } from '@rexxhayanasi/elaina-baileys'
import { clockString, formatSize } from '../../lib/helper.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const CHANNEL_INVITE = '0029Vb8vySGAYlUMLcZVFT3d'
let channelCache = null

const getChannelInfo = async (denn) => {
  if (channelCache && Date.now() - channelCache.ts < 3600000) return channelCache
  try {
    const meta = await denn.newsletterMetadata('invite', CHANNEL_INVITE)
    if (meta?.id) {
      channelCache = {
        jid: meta.id,
        name: meta.name || global.namabot || 'PatrickMD',
        ts: Date.now()
      }
      return channelCache
    }
  } catch (_) {}
  if (global.idch && String(global.idch).endsWith('@newsletter')) {
    return {
      jid: global.idch,
      name: global.namabot || 'PatrickMD',
      ts: Date.now()
    }
  }
  throw new Error('channel unavailable')
}

function loadAvgText() {
  try {
    const la = os.loadavg()
    return la.map((n) => n.toFixed(2)).join(' / ')
  } catch {
    return '-'
  }
}

function cpuInfo() {
  const cpus = os.cpus() || []
  if (!cpus.length) return { model: '-', cores: 0, speed: '-' }
  const model = cpus[0].model?.replace(/\s+/g, ' ').trim() || '-'
  const speed = cpus[0].speed ? `${cpus[0].speed} MHz` : '-'
  return { model, cores: cpus.length, speed }
}

function buildServerText() {
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const usedMem = totalMem - freeMem
  const memPct = totalMem ? ((usedMem / totalMem) * 100).toFixed(1) : '0'
  const cpu = cpuInfo()
  const procUp = clockString(process.uptime() * 1000)
  const osUp = clockString(os.uptime() * 1000)
  const heap = process.memoryUsage()

  return (
    `┌─ *SERVER INFO* ─┐\n` +
    `│ 🏷️ Bot      : ${global.namabot || 'Bot'}\n` +
    `│ 👑 Owner    : ${global.namaowner || '-'}\n` +
    `│ ⚡ Plugins  : ${global.plugins?.size || 0}\n` +
    `│ 🌐 Mode     : ${global.db?.public ? 'Public' : 'Self'}\n` +
    `│\n` +
    `│ 💻 Platform : ${os.platform()} (${os.type()})\n` +
    `│ 🏗️ Arch     : ${os.arch()}\n` +
    `│ 🖥️ Hostname : ${os.hostname()}\n` +
    `│ 🟢 Node     : ${process.version}\n` +
    `│ 🧩 PID      : ${process.pid}\n` +
    `│\n` +
    `│ 🧠 CPU      : ${cpu.model}\n` +
    `│ 🔢 Cores    : ${cpu.cores} · ${cpu.speed}\n` +
    `│ 📊 LoadAvg  : ${loadAvgText()}\n` +
    `│\n` +
    `│ 💾 RAM      : ${formatSize(usedMem)} / ${formatSize(totalMem)} (${memPct}%)\n` +
    `│ 🆓 Free     : ${formatSize(freeMem)}\n` +
    `│ 📦 Heap     : ${formatSize(heap.heapUsed)} / ${formatSize(heap.heapTotal)}\n` +
    `│ 📚 RSS      : ${formatSize(heap.rss)}\n` +
    `│\n` +
    `│ ⏱️ Runtime  : ${procUp}\n` +
    `│ 🕐 OS Up    : ${osUp}\n` +
    `└──────────────`
  )
}

export default {
  command: ['server', 'serverinfo', 'sysinfo'],
  category: 'info',
  help: ['server'],
  execute: async (denn, m, { prefix }) => {
    const text = buildServerText()
    const speedCmd = `${prefix || '.'}speed`

    try {
      const channel = await getChannelInfo(denn)

      const interactiveMessage = {
        body: { text },
        footer: { text: `${global.namabot || 'PatrickMD'} · Server` },
        nativeFlowMessage: {
          buttons: [
            {
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({
                display_text: '⚡ Cek Kecepatan',
                id: speedCmd
              })
            }
          ]
        },
        contextInfo: {
          forwardingScore: 999999,
          isForwarded: true,
          forwardedNewsletterMessageInfo: {
            newsletterJid: channel.jid,
            newsletterName: channel.name,
            serverMessageId: Math.floor(Date.now() / 1000) % 1000000000
          }
        }
      }

      await denn.relayMessage(
        m.chat,
        {
          viewOnceMessage: {
            message: { interactiveMessage }
          }
        },
        {}
      )
      return
    } catch (_) {}

    try {
      const channel = await getChannelInfo(denn)
      const msg = generateWAMessageFromContent(
        m.chat,
        {
          extendedTextMessage: {
            text: text + `\n\n_Ketik ${speedCmd} untuk cek kecepatan_`,
            contextInfo: {
              forwardingScore: 999999,
              isForwarded: true,
              forwardedNewsletterMessageInfo: {
                newsletterJid: channel.jid,
                newsletterName: channel.name,
                serverMessageId: Math.floor(Date.now() / 1000) % 1000000000
              }
            }
          }
        },
        { userJid: denn.user?.id || denn.user?.lid }
      )
      await denn.relayMessage(m.chat, msg.message, { messageId: msg.key.id })
      return
    } catch (_) {}

    await sendFakeQuoted(
      denn,
      m,
      text + `\n\nKetik \`${speedCmd}\` untuk cek kecepatan.`,
      { title: 'Server Info', body: global.namabot || 'System' }
    )
  }
}
