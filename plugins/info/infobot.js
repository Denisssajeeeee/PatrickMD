import { sendFakeQuoted } from '../../lib/fakequoted.js'
import { clockString } from '../../lib/helper.js'

export default {
  command: ['infobot', 'botinfo'],
  category: 'info',
  execute: async (denn, m, { prefix }) => {
    const text =
`┌─ Info Bot ─┐
│ Nama   : ${global.namabot || 'Bot'}
│ Owner  : ${global.namaowner || '-'}
│ Library: Baileys (Elaina)
│ Command: ${global.plugins?.size || 0}
│ Runtime: ${clockString(process.uptime() * 1000)}
│ Mode   : ${global.db?.public ? 'Public' : 'Self'}
│
│ Ketik ${prefix}menu untuk daftar fitur
└────────────`
    await sendFakeQuoted(denn, m, text, { title: 'Info Bot', body: global.namabot || 'Bot' })
  }
}
