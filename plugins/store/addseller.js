import { addSeller, isSeller } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['addseller', 'addsellerstore'],
  category: 'store',
  help: ['@user / 62xxx'],
  execute: async (denn, m, { prefix, command, args, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, 'Khusus owner.', { title: 'Add Seller' })
    }
    let target =
      m.mentionedJid?.[0] ||
      (m.quoted && m.quoted.sender) ||
      (args[0] ? args[0].replace(/\D/g, '') + '@s.whatsapp.net' : null)

    if (!target || target === '@s.whatsapp.net') {
      return sendFakeQuoted(denn, m,
        `Format:\n\`${prefix}${command} @user\`\n\`${prefix}${command} 628xxx\`\nAtau reply pesan user.`,
        { title: 'Add Seller' }
      )
    }
    if (isSeller(target)) {
      return sendFakeQuoted(denn, m, 'User sudah terdaftar seller.', { title: 'Add Seller' })
    }
    addSeller(target, m.sender)
    return sendFakeQuoted(denn, m,
      `*Seller Ditambahkan*\n\n\`${target}\`\nSekarang bisa akses fitur store (addproduk, proses, done, uptesti).`,
      { title: 'Add Seller', body: 'OK' }
    )
  }
}
