import { delProduk, getProduk, isSeller } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['delproduk', 'rmproduk'],
  category: 'store',
  help: [' <id>'],
  execute: async (denn, m, { prefix, command, args, isOwner }) => {
    if (!isOwner && !isSeller(m.sender)) {
      return sendFakeQuoted(denn, m, 'Khusus owner / seller.', { title: 'Store', body: 'Denied' })
    }
    const id = (args[0] || '').trim()
    if (!id) {
      return sendFakeQuoted(denn, m, `Format: \`${prefix}${command} <id_produk>\``, {
        title: 'Del Produk'
      })
    }
    const old = getProduk(id)
    if (!old) {
      return sendFakeQuoted(denn, m, `Produk \`${id}\` tidak ditemukan.`, { title: 'Del Produk' })
    }
    delProduk(id)
    return sendFakeQuoted(denn, m,
      `*Produk Dihapus*\n\nID: \`${id}\`\nNama: ${old.name}\nFoto: ${old.image ? 'dihapus' : '-'}`,
      { title: 'Del Produk', body: id }
    )
  }
}
