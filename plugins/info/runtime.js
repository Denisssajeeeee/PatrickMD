import { clockString } from '../../lib/helper.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['runtime'],
  category: 'info',
  execute: async (denn, m) => {
    const up = clockString(process.uptime() * 1000)
    await sendFakeQuoted(denn, m,
`┌─ Runtime ─┐
│ Bot aktif selama
│ ${up}
└───────────`,
      { title: 'Runtime', body: 'Uptime bot' })
  }
}
