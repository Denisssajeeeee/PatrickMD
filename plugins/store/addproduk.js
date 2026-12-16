import { addProduk, isSeller } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
import { getBuffer } from '../../lib/helper.js'

export default {
  command: ['addproduk', 'addproduct'],
  category: 'store',
  help: ['Nama|harga|deskripsi|stok'],
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner && !isSeller(m.sender)) {
      return sendFakeQuoted(denn, m, 'Khusus owner / seller.', { title: 'Store', body: 'Denied' })
    }
    if (!text || !text.includes('|')) {
      return sendFakeQuoted(denn, m,
        `*TAMBAH PRODUK*\n\n` +
        `Format:\n\`${prefix}${command} Nama|harga|deskripsi|stok\`\n\n` +
        `Opsional: *reply foto* produk.\n\n` +
        `Contoh:\n\`${prefix}${command} Panel 1GB|10000|Server panel 1GB|50\``,
        { title: 'Add Produk', body: 'Format' }
      )
    }

    const [name, price, desc, stock] = text.split('|').map((s) => s.trim())
    if (!name || !price) {
      return sendFakeQuoted(denn, m, 'Nama dan harga wajib diisi.', { title: 'Add Produk' })
    }

    let imageBuf = null
    try {
      if (m.quoted && (m.quoted.mtype === 'imageMessage' || m.quoted.msg?.mimetype?.startsWith?.('image/'))) {
        imageBuf = await getBuffer(m.quoted.msg || m.quoted, 'image')
      } else if (m.mtype === 'imageMessage') {
        imageBuf = await getBuffer(m.msg, 'image')
      }
    } catch (_) {
      imageBuf = null
    }

    const item = addProduk({
      name,
      price,
      desc: desc || '-',
      stock: stock ?? 0,
      by: m.sender,
      image: imageBuf
    })

    const caption =
      `*Produk Ditambahkan*\n\n` +
      `ID    : \`${item.id}\`\n` +
      `Nama  : ${item.name}\n` +
      `Harga : Rp${item.price.toLocaleString('id-ID')}\n` +
      `Stok  : ${item.stock}\n` +
      `Desc  : ${item.desc}\n` +
      `Foto  : ${item.image ? 'Ya' : 'Tidak'}`

    if (imageBuf) {
      try {
        return await denn.sendMessage(m.chat, { image: imageBuf, caption }, { quoted: m })
      } catch (_) {}
    }
    return sendFakeQuoted(denn, m, caption, { title: 'Add Produk', body: item.id })
  }
}
