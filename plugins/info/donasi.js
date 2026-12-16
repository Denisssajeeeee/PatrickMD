import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['donate', 'donasi'],
  category: 'info',
  description: 'Info donasi',
  execute: async (denn, m) => {
    const saweriaUrl = global.saweriaUrl || '-'
    const botName = global.namabot || 'PatrickMD'
    if (saweriaUrl === '-') {
      return sendFakeQuoted(denn, m, 'Link donasi belum disetting oleh owner.', {
        title: 'Donasi', body: 'Belum tersedia'
      })
    }
    const text =
`┌─ Donasi ─┐
│ Dukung *${botName}* agar tetap aktif.
│
│ Link:
│ ${saweriaUrl}
│
│ Cara:
│ 1. Buka link di atas
│ 2. Isi nominal
│ 3. Selesaikan pembayaran
│
│ Terima kasih atas dukungannya.
└──────────`
    await sendFakeQuoted(denn, m, text, { title: 'Donasi', body: 'Support bot' })
  }
}
