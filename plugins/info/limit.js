import { getUser } from '../../lib/rpg.js'
import { isPremium } from '../../lib/premiumdb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['limit', 'ceklimit'],
  category: 'info',
  execute: async (denn, m) => {
    try {
      const user = getUser(m.sender)
      const prem = isPremium(m.sender)
      await sendFakeQuoted(denn, m,
`┌─ Limit ─┐
│ Sisa limit : ${user.limit ?? 0}
│ Premium    : ${prem ? 'Ya' : 'Tidak'}
└──────────`,
        { title: 'Limit', body: 'Status penggunaan' })
    } catch {
      await sendFakeQuoted(denn, m, 'Limit tidak tersedia / unlimited.', {
        title: 'Limit', body: 'Info'
      })
    }
  }
}
