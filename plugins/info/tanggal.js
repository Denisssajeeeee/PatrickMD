import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['tanggal'],
  category: 'info',
  execute: async (denn, m) => {
    const now = new Date()
    const tgl = now.toLocaleDateString('id-ID', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    })
    await sendFakeQuoted(denn, m,
`┌─ Tanggal ─┐
│ ${tgl}
└───────────`,
      { title: 'Tanggal', body: 'Hari ini' })
  }
}
