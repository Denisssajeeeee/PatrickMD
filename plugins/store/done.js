import { getTransaksi, setTransaksiStatus, isSeller, getProduk, getAllProduk } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
import fs from 'node:fs'
import path from 'node:path'

export default {
  command: ['done', 'selesai'],
  category: 'store',
  help: ['<id_trx>'],
  execute: async (denn, m, { prefix, command, args, isOwner }) => {
    if (!isOwner && !isSeller(m.sender)) {
      return sendFakeQuoted(denn, m, 'Khusus owner / seller.', { title: 'Store' })
    }
    const id = (args[0] || '').trim()
    if (!id) {
      return sendFakeQuoted(denn, m, `Format: \`${prefix}${command} <id_transaksi>\``, { title: 'Done' })
    }
    const trx = getTransaksi(id)
    if (!trx) {
      return sendFakeQuoted(denn, m, `Transaksi \`${id}\` tidak ada.`, { title: 'Done' })
    }
    const updated = setTransaksiStatus(id, 'done')

    // kurangi stok jika ada
    try {
      const dbPath = path.join(process.cwd(), 'database', 'produk_store.json')
      const all = getAllProduk()
      if (all[trx.produkId] && all[trx.produkId].stock > 0) {
        all[trx.produkId].stock -= 1
        fs.writeFileSync(dbPath, JSON.stringify(all, null, 2))
      }
    } catch (_) {}

    try {
      if (trx.buyer) {
        await denn.sendMessage(trx.buyer, {
          text: `✅ *Order Selesai*\n\nID: \`${id}\`\nProduk: ${trx.produkName}\nStatus: *DONE*\n\nTerima kasih!`
        })
      }
    } catch (_) {}

    return sendFakeQuoted(denn, m,
      `*Status → DONE*\n\nTrx: \`${updated.id}\`\nProduk: ${updated.produkName}`,
      { title: 'Done', body: id }
    )
  }
}
