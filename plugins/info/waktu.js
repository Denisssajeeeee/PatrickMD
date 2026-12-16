import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['waktu'],
  category: 'info',
  execute: async (denn, m) => {
    const fmt = (tz) => new Date().toLocaleString('id-ID', {
      timeZone: tz, weekday: 'long', year: 'numeric', month: 'long',
      day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).replace(/\./g, ':')
    await sendFakeQuoted(denn, m,
`┌─ Waktu ─┐
│ WIB  : ${fmt('Asia/Jakarta')}
│ WITA : ${fmt('Asia/Makassar')}
│ WIT  : ${fmt('Asia/Jayapura')}
└─────────`,
      { title: 'Waktu', body: 'Zona Indonesia' })
  }
}
