import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['speed', 'speedtest'],
  category: 'info',
  execute: async (denn, m) => {
    const t = Date.now()
    const latency = Date.now() - t
    await sendFakeQuoted(denn, m,
`┌─ Speed ─┐
│ Latency : ${latency} ms
│ Runtime : ${Math.floor(process.uptime())}s
└─────────`,
      { title: 'Speed', body: 'Response time' })
  }
}
