import { sendFakeQuoted } from '../../lib/fakequoted.js'

function parseInvite(text) {
  const raw = String(text || '').trim()
  if (!raw) return null
  let code = raw
  const m1 = raw.match(/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]+)/i)
  if (m1) code = m1[1]
  code = code.split('?')[0].split('#')[0].trim()
  if (!code || code.length < 8) return null
  return code
}

export default {
  command: ['join', 'joingc'],
  category: 'owner',
  help: ['<link grup>'],
  owner: true,
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, global.msg?.owner || 'Khusus owner.', {
        title: 'Join',
        body: 'Denied'
      })
    }

    const code = parseInvite(text)
    if (!code) {
      return sendFakeQuoted(
        denn,
        m,
        `Format:\n\`${prefix}${command} https://chat.whatsapp.com/XXXX\`\natau\n\`${prefix}${command} XXXX\``,
        { title: 'Join Grup', body: 'Link dibutuhkan' }
      )
    }

    try {
      const res = await denn.groupAcceptInvite(code)
      const gid = typeof res === 'string' ? res : res?.gid || res?.id || '-'
      let name = '-'
      try {
        const meta = await denn.groupMetadata(gid)
        name = meta?.subject || '-'
      } catch (_) {}

      return sendFakeQuoted(
        denn,
        m,
        `*Berhasil join grup*\n\nNama: ${name}\nID: \`${gid}\``,
        { title: 'Join Grup', body: 'OK' }
      )
    } catch (e) {
      const msg = String(e?.message || e)
      let hint = ''
      if (/not-authorized|forbidden|401|403/i.test(msg)) {
        hint = '\n\nBot mungkin dibatasi / link reset / grup penuh.'
      } else if (/gone|404|not found|conflict/i.test(msg)) {
        hint = '\n\nLink tidak valid atau sudah diganti admin.'
      }
      return sendFakeQuoted(denn, m, `Gagal join: ${msg}${hint}`, {
        title: 'Join Grup',
        body: 'Error'
      })
    }
  }
}
