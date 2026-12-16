import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['owner', 'creator'],
  category: 'info',
  execute: async (denn, m) => {
    const owner = String(global.owner || '').replace(/\D/g, '')
    const name = global.namaowner || 'Owner'
    await sendFakeQuoted(denn, m,
`┌─ Owner ─┐
│ Nama : ${name}
│ WA   : ${owner ? '+' + owner : '-'}
└─────────`,
      { title: 'Owner', body: name })
    if (owner) {
      const vcard = `BEGIN:VCARD\nVERSION:3.0\nFN:${name}\nTEL;type=CELL;type=VOICE;waid=${owner}:+${owner}\nEND:VCARD`
      await denn.sendMessage(m.chat, {
        contacts: { displayName: name, contacts: [{ vcard }] }
      }, { quoted: m }).catch(() => {})
    }
  }
}
