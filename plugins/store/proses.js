import { getTransaksi, setTransaksiStatus, isSeller } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['proses', 'process'],
  category: 'store',
  help: ['<id_trx>'],
  execute: async (denn, m, { prefix, command, args, isOwner }) => {
    if (!isOwner && !isSeller(m.sender)) {
      return sendFakeQuoted(denn, m, 'Khusus owner / seller.', { title: 'Store' })
    }
    const id = (args[0] || '').trim()
    if (!id) {
      return sendFakeQuoted(denn, m, `Format: \`${prefix}${command} <id_transaksi>\``, { title: 'Proses' })
    }
    const trx = getTransaksi(id)
    if (!trx) {
      return sendFakeQuoted(denn, m, `Transaksi \`${id}\` tidak ada.`, { title: 'Proses' })
    }
    const updated = setTransaksiStatus(id, 'proses')
    try {
      if (trx.buyer) {
        await denn.sendMessage(trx.buyer, {
          text: `📦 *Update Order*\n\nID: \`${id}\`\nProduk: ${trx.produkName}\nStatus: *PROSES*`
        })
      }
    } catch (_) {}
    return sendFakeQuoted(denn, m,
      `*Status → PROSES*\n\nTrx: \`${updated.id}\`\nProduk: ${updated.produkName}`,
      { title: 'Proses', body: id }
    )
  }
}
