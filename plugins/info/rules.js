import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['rules', 'peraturan'],
  category: 'info',
  execute: async (denn, m) => {
    await sendFakeQuoted(denn, m,
`┌─ Rules Bot ─┐
│ 1. Jangan spam command
│ 2. Jangan kirim konten terlarang
│ 3. Hormati owner & admin
│ 4. Bot bisa off sewaktu-waktu
│ 5. Gunakan fitur dengan bijak
│
│ Melanggar = ban / block
└─────────────`,
      { title: 'Rules', body: 'Peraturan penggunaan' })
  }
}
