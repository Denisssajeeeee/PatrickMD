import { delSeller, isSeller } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['delseller', 'rmseller'],
  category: 'store',
  help: ['@user / 62xxx'],
  execute: async (denn, m, { prefix, command, args, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, 'Khusus owner.', { title: 'Del Seller' })
    }
    let target =
      m.mentionedJid?.[0] ||
      (m.quoted && m.quoted.sender) ||
      (args[0] ? args[0].replace(/\D/g, '') + '@s.whatsapp.net' : null)

    if (!target || target === '@s.whatsapp.net') {
      return sendFakeQuoted(denn, m, `Format: \`${prefix}${command} @user\` / nomor / reply`, {
        title: 'Del Seller'
      })
    }
    if (!isSeller(target)) {
      return sendFakeQuoted(denn, m, 'User bukan seller.', { title: 'Del Seller' })
    }
    delSeller(target)
    return sendFakeQuoted(denn, m, `Seller dihapus:\n\`${target}\``, {
      title: 'Del Seller', body: 'OK'
    })
  }
}
