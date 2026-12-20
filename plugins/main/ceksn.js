import { getUser, getAllUsers } from '../../lib/userdb.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const fmtDate = (d) => {
  if (!d) return '-'
  try {
    const date = new Date(d)
    if (isNaN(date.getTime())) return String(d)
    return date.toLocaleString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return String(d)
  }
}

const cleanNum = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '')

function findUser(...candidates) {
  const all = getAllUsers() || {}
  for (const target of candidates) {
    if (!target) continue
    const direct = getUser(target)
    if (direct) return { user: direct, jid: target }
  }
  const nums = candidates
    .map((t) => cleanNum(t))
    .filter((n) => n && n.length >= 8)
  for (const [k, u] of Object.entries(all)) {
    const kn = cleanNum(k)
    if (nums.includes(kn)) return { user: u, jid: k }
    if (u?.serial && candidates.some((c) => String(c).toLowerCase() === String(u.serial).toLowerCase())) {
      return { user: u, jid: k }
    }
  }
  for (const [k, u] of Object.entries(all)) {
    if (!u?.serial) continue
    for (const c of candidates) {
      if (c && String(c).toUpperCase() === String(u.serial).toUpperCase()) {
        return { user: u, jid: k }
      }
    }
  }
  return null
}

function getTargets(m, text) {
  const list = []
  if (m.mentionedJid?.length) list.push(m.mentionedJid[0])
  if (m.quoted?.sender) list.push(m.quoted.sender)
  if (text) {
    const t = text.trim()
    if (/^PATRICK-/i.test(t)) list.push(t)
    const num = t.replace(/\D/g, '')
    if (num.length >= 10) list.push(num + '@s.whatsapp.net')
  }
  list.push(m.sender, m.senderAlt, m.key?.participantAlt, m.key?.remoteJidAlt)
  return [...new Set(list.filter(Boolean))]
}

export default {
  command: ['ceksn', 'sn', 'serial', 'cekserial'],
  category: 'main',
  help: ['ceksn @user'],
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    const input = (text || '').trim()
    const low = input.toLowerCase()

    if (low === 'all' || low === 'semua') {
      if (!isOwner) {
        return sendFakeQuoted(denn, m, 'Khusus owner.', { title: 'Cek SN', body: 'Denied' })
      }
      const all = getAllUsers() || {}
      const entries = Object.entries(all)
      if (!entries.length) {
        return sendFakeQuoted(denn, m, 'Belum ada user terdaftar.', { title: 'Cek SN' })
      }
      const seen = new Set()
      const lines = [`*SEMUA SERIAL*`, '']
      let n = 0
      for (const [jid, u] of entries) {
        const key = u.serial || cleanNum(jid)
        if (seen.has(key)) continue
        seen.add(key)
        n++
        if (n > 30) continue
        lines.push(`${n}. *${u.name || '-'}* — ${cleanNum(jid) || jid}`)
        lines.push(`   SN: \`${u.serial || '-'}\``)
        lines.push(`   ${fmtDate(u.registeredAt)}`, '')
      }
      if (seen.size > 30) lines.push(`_... ${seen.size - 30} lainnya_`)
      return denn.sendMessage(m.chat, { text: lines.join('\n') }, { quoted: m })
    }

    const targets = getTargets(m, input)
    const hit = findUser(...targets)

    if (!hit) {
      return sendFakeQuoted(
        denn,
        m,
        `Data tidak ditemukan.\n\n` +
          `Kalau belum daftar:\n\`${prefix}daftar <nama> <umur>\`\n\n` +
          `Atau cek SN: \`${prefix}ceksn PATRICK-XXX-YYY\``,
        { title: 'Cek SN', body: 'Tidak ditemukan' }
      )
    }

    const { user, jid } = hit
    const lines = [
      `*SERIAL NUMBER*`,
      '',
      `Nama   : ${user.name || '-'}`,
      `Nomor  : ${cleanNum(jid) || cleanNum(m.sender) || '-'}`,
      `Umur   : ${user.age ?? '-'}`,
      `Serial : \`${user.serial || '-'}\``,
      `Daftar : ${fmtDate(user.registeredAt)}`
    ]
    return denn.sendMessage(m.chat, { text: lines.join('\n') }, { quoted: m })
  }
}
