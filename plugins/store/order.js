import { createTransaksi, getProduk, formatRp } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['order', 'beli'],
  category: 'store',
  help: ['<id_produk>'],
  execute: async (denn, m, { prefix, command, args }) => {
    const id = (args[0] || '').trim()
    if (!id) {
      return sendFakeQuoted(denn, m,
        `Format: \`${prefix}${command} <id_produk>\`\nLihat produk: \`${prefix}produk\``,
        { title: 'Order' }
      )
    }
    const p = getProduk(id)
    if (!p) {
      return sendFakeQuoted(denn, m, `Produk \`${id}\` tidak ditemukan.`, { title: 'Order' })
    }
    if (p.stock === 0) {
      return sendFakeQuoted(denn, m, `Stok *${p.name}* habis.`, { title: 'Order' })
    }
    const note = args.slice(1).join(' ') || ''
    const trx = createTransaksi({
      buyer: m.sender,
      produkId: id,
      note,
      by: m.sender
    })
    return sendFakeQuoted(denn, m,
      `*ORDER DIBUAT*\n\n` +
      `Trx ID : \`${trx.id}\`\n` +
      `Produk : ${trx.produkName}\n` +
      `Harga  : ${formatRp(trx.price)}\n` +
      `Status : pending\n\n` +
      `Menunggu konfirmasi seller/owner.\n` +
      `Seller: \`${prefix}proses ${trx.id}\` → \`${prefix}done ${trx.id}\``,
      { title: 'Order', body: trx.id }
    )
  }
}
