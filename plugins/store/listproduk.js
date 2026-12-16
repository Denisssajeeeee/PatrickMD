import { getAllProduk, formatRp, resolveProdukImage } from '../../lib/storedb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
import { prepareWAMessageMedia, generateWAMessageFromContent } from '@rexxhayanasi/elaina-baileys'

function ownerWaMe() {
  const raw =
    global.owner?.[0] ||
    global.ownerNumber ||
    global.nomorowner ||
    (Array.isArray(global.owner) ? global.owner[0] : null) ||
    ''
  return String(raw).replace(/\D/g, '') || '6280000000000'
}

function buildRows(items, prefix) {
  return items.slice(0, 20).map((p) => ({
    header: p.name.slice(0, 24),
    title: formatRp(p.price),
    description: `Stok ${p.stock} · ID ${p.id}`.slice(0, 72),
    id: `${prefix}order ${p.id}`
  }))
}

async function sendSelectKatalog(denn, m, items, prefix) {
  if (!items.length) return false

  const sections = [
    {
      title: 'Daftar Produk',
      rows: buildRows(items, prefix)
    }
  ]

  let headerImage = null
  const firstWithImg = items.find((p) => resolveProdukImage(p))
  if (firstWithImg && typeof denn.waUploadToServer === 'function') {
    try {
      const buf = resolveProdukImage(firstWithImg)
      const media = await prepareWAMessageMedia(
        { image: buf },
        { upload: denn.waUploadToServer }
      )
      headerImage = media.imageMessage
    } catch (_) {}
  }

  const bodyText =
    `*KATALOG PRODUK*\n` +
    `Pilih produk dari menu di bawah.\n` +
    `_${items.length} produk tersedia_`

  try {
    const interactiveMessage = {
      body: { text: bodyText },
      footer: { text: `${global.namabot || 'PatrickMD'} Store` },
      nativeFlowMessage: {
        buttons: [
          {
            name: 'single_select',
            buttonParamsJson: JSON.stringify({
              title: 'Pilih Produk',
              sections
            })
          }
        ]
      }
    }

    if (headerImage) {
      interactiveMessage.header = {
        title: 'Store',
        hasMediaAttachment: true,
        imageMessage: headerImage
      }
    }

    const msg = generateWAMessageFromContent(
      m.chat,
      { viewOnceMessage: { message: { interactiveMessage } } },
      { userJid: denn.user?.id || denn.user?.lid }
    )
    await denn.relayMessage(m.chat, msg.message, { messageId: msg.key.id })
    return true
  } catch (_) {
    try {
      await denn.relayMessage(
        m.chat,
        {
          viewOnceMessage: {
            message: {
              interactiveMessage: {
                body: { text: bodyText },
                footer: { text: global.namabot || 'Store' },
                nativeFlowMessage: {
                  buttons: [
                    {
                      name: 'single_select',
                      buttonParamsJson: JSON.stringify({
                        title: 'Pilih Produk',
                        sections
                      })
                    }
                  ]
                }
              }
            }
          }
        },
        {}
      )
      return true
    } catch {
      return false
    }
  }
}

function textList(all, withPhoto, prefix) {
  let text = `*DAFTAR PRODUK*\n\n`
  for (const p of all) {
    text += `▸ *${p.name}*\n`
    text += `  ID   : \`${p.id}\`\n`
    text += `  Harga: ${formatRp(p.price)}\n`
    text += `  Stok : ${p.stock}\n`
    text += `  Info : ${p.desc || '-'}\n\n`
  }
  text += `_Total ${all.length} produk · ${withPhoto.length} berfoto_\n`
  text += `Order: \`${prefix}order <id>\`\n`
  text += `Owner: wa.me/${ownerWaMe()}`
  return text
}

export default {
  command: ['listproduk', 'produk', 'katalog', 'shop'],
  category: 'store',
  help: ['listproduk'],
  execute: async (denn, m, { prefix }) => {
    const all = Object.values(getAllProduk())
    if (!all.length) {
      return sendFakeQuoted(denn, m, 'Belum ada produk.\nOwner: `.addproduk` (reply foto)', {
        title: 'Store',
        body: 'Kosong'
      })
    }

    all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    const withPhoto = all.filter((p) => p.image && resolveProdukImage(p))
    const pref = prefix || '.'

    const ok = await sendSelectKatalog(denn, m, all, pref)
    if (ok) return

    return sendFakeQuoted(denn, m, textList(all, withPhoto, pref), {
      title: 'Store',
      body: `${all.length} produk`
    })
  }
}
