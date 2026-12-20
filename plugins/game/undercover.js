import {
  getRoom,
  createRoom,
  joinRoom,
  leaveRoom,
  listPlayers,
  startGame,
  openVote,
  castVote,
  resolveVote,
  mrWhiteGuess,
  endRoom,
  roleLabel,
  TUTORIAL,
  MIN_PLAYERS
} from '../../lib/undercover.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const tag = (jid) => '@' + String(jid || '').split('@')[0].split(':')[0]

function resolveTarget(m, text) {
  if (m.mentionedJid?.length) return m.mentionedJid[0]
  if (m.quoted?.sender) return m.quoted.sender
  const num = String(text || '').replace(/\D/g, '')
  if (num.length >= 10) return num + '@s.whatsapp.net'
  return null
}

async function dmRole(denn, jid, room) {
  const role = room.roles[jid]
  const word = room.words[jid]
  let text =
    `*UNDERCOVER — Kartu Rahasia*\n\n` +
    `Peran: *${roleLabel(role)}*\n`
  if (role === 'mrwhite') {
    text += `Kata: *???*\n\nKamu tidak punya kata. Dengarkan deskripsi orang lain dan berbluff.`
  } else {
    text += `Kata: *${word}*\n\nDeskripsikan tanpa menyebut kata ini.`
  }
  text += `\n\n_Jangan kirim screenshot ke grup._`
  try {
    await denn.sendMessage(jid, { text })
    return true
  } catch {
    try {
      const alt = jid.includes('@lid')
        ? null
        : jid
      if (alt) await denn.sendMessage(alt, { text })
      return true
    } catch {
      return false
    }
  }
}

export default {
  command: ['undercover', 'uc'],
  category: 'game',
  help: ['undercover', 'undercover buat', 'undercover vote @user'],
  group: true,
  execute: async (denn, m, { prefix, command, text, args, isOwner }) => {
    if (!m.isGroup) {
      return sendFakeQuoted(denn, m, 'Fitur undercover hanya di *grup*.', {
        title: 'Undercover'
      })
    }

    const sub = (args[0] || '').toLowerCase()
    const rest = args.slice(1).join(' ').trim()
    const gid = m.chat
    const me = m.sender

    if (!sub || sub === 'tutorial' || sub === 'help' || sub === 'cara') {
      return sendFakeQuoted(denn, m, TUTORIAL.replace(/`\./g, '`' + (prefix || '.')), {
        title: 'Undercover',
        body: 'Tutorial'
      })
    }

    if (sub === 'rules' || sub === 'aturan') {
      return sendFakeQuoted(
        denn,
        m,
        `*Aturan singkat*\n\n` +
          `• Warga menang jika semua Undercover & Mr. White tereliminasi\n` +
          `• Tim penyusup menang jika jumlah warga ≤ undercover + Mr. White\n` +
          `• Mr. White yang tereliminasi boleh tebak kata warga (1x)\n` +
          `• Jangan sebut kata rahasia secara langsung`,
        { title: 'Undercover Rules' }
      )
    }

    if (sub === 'buat' || sub === 'create' || sub === 'new') {
      const r = createRoom(gid, me)
      if (!r.ok) return sendFakeQuoted(denn, m, r.error, { title: 'Undercover' })
      return sendFakeQuoted(
        denn,
        m,
        `*Room Undercover dibuat*\n\nHost: ${tag(me)}\n` +
          `Pemain lain ketik:\n\`${prefix}undercover join\`\n\n` +
          `Host mulai:\n\`${prefix}undercover start\`\n` +
          `_Min ${MIN_PLAYERS} pemain_`,
        { title: 'Undercover Lobby' }
      )
    }

    if (sub === 'join') {
      const r = joinRoom(gid, me)
      if (!r.ok) return sendFakeQuoted(denn, m, r.error, { title: 'Undercover' })
      return sendFakeQuoted(
        denn,
        m,
        `*Join berhasil*\n${tag(me)}\nPemain: *${r.count}*`,
        { title: 'Undercover' }
      )
    }

    if (sub === 'keluar' || sub === 'leave') {
      const r = leaveRoom(gid, me)
      if (!r.ok) return sendFakeQuoted(denn, m, r.error, { title: 'Undercover' })
      return sendFakeQuoted(denn, m, 'Kamu keluar dari lobby.', { title: 'Undercover' })
    }

    if (sub === 'players' || sub === 'list' || sub === 'pemain') {
      const ids = listPlayers(gid)
      if (!ids?.length) return sendFakeQuoted(denn, m, 'Belum ada room.', { title: 'Undercover' })
      const room = getRoom(gid)
      const lines = ids.map((id, i) => `${i + 1}. ${tag(id)}${id === room.host ? ' (host)' : ''}`)
      return denn.sendMessage(
        m.chat,
        {
          text: `*Pemain Undercover* (${ids.length})\nFase: ${room.phase}\n\n${lines.join('\n')}`,
          mentions: ids
        },
        { quoted: m }
      )
    }

    if (sub === 'start' || sub === 'mulai') {
      const r = startGame(gid, me)
      if (!r.ok) return sendFakeQuoted(denn, m, r.error, { title: 'Undercover' })

      const room = r.room
      let dmFail = 0
      for (const id of Object.keys(room.players)) {
        const ok = await dmRole(denn, id, room)
        if (!ok) dmFail++
      }

      const mentions = room.alive
      await denn.sendMessage(
        m.chat,
        {
          text:
            `*UNDERCOVER DIMULAI*\n\n` +
            `Ronde: ${room.round}\n` +
            `Pemain: ${room.alive.length}\n` +
            (dmFail ? `\n_Gagal DM ${dmFail} orang — pastikan pernah chat bot di private._\n` : '') +
            `\nDeskripsikan kata kalian bergiliran.\n` +
            `Lanjut vote: \`${prefix}undercover voting\``,
          mentions
        },
        { quoted: m }
      )
      return
    }

    if (sub === 'voting' || sub === 'buka') {
      const r = openVote(gid, me)
      if (!r.ok) return sendFakeQuoted(denn, m, r.error, { title: 'Undercover' })
      const alive = r.room.alive
      return denn.sendMessage(
        m.chat,
        {
          text:
            `*Voting dibuka*\n\n` +
            `Vote dengan:\n\`${prefix}undercover vote @user\`\n\n` +
            `Pemain hidup:\n` +
            alive.map((id, i) => `${i + 1}. ${tag(id)}`).join('\n') +
            `\n\nHost tutup cepat: \`${prefix}undercover tutup\``,
          mentions: alive
        },
        { quoted: m }
      )
    }

    if (sub === 'vote') {
      const target = resolveTarget(m, rest)
      if (!target) {
        return sendFakeQuoted(
          denn,
          m,
          `Format: \`${prefix}undercover vote @user\``,
          { title: 'Undercover Vote' }
        )
      }
      const r = castVote(gid, me, target)
      if (!r.ok) return sendFakeQuoted(denn, m, r.error, { title: 'Undercover' })

      await sendFakeQuoted(
        denn,
        m,
        `Vote tercatat (${r.voted}/${r.need})\n${tag(me)} → ${tag(target)}`,
        { title: 'Undercover Vote' }
      )

      if (r.voted >= r.need) {
        const res = resolveVote(gid)
        return announceVoteResult(denn, m, prefix, res)
      }
      return
    }

    if (sub === 'tutup' || sub === 'resolve') {
      const room = getRoom(gid)
      if (!room || room.phase !== 'vote') {
        return sendFakeQuoted(denn, m, 'Tidak ada voting aktif.', { title: 'Undercover' })
      }
      if (room.host !== me && !isOwner) {
        return sendFakeQuoted(denn, m, 'Hanya host/owner yang bisa tutup voting.', {
          title: 'Undercover'
        })
      }
      const res = resolveVote(gid)
      return announceVoteResult(denn, m, prefix, res)
    }

    if (sub === 'tebak' || sub === 'guess') {
      const guess = rest || text.replace(/^(tebak|guess)\s+/i, '').trim()
      if (!guess) {
        return sendFakeQuoted(denn, m, `Format: \`${prefix}undercover tebak <kata>\``, {
          title: 'Undercover'
        })
      }
      const r = mrWhiteGuess(gid, me, guess)
      if (!r.ok) return sendFakeQuoted(denn, m, r.error, { title: 'Undercover' })
      if (r.correct) {
        return sendFakeQuoted(
          denn,
          m,
          `*Mr. White BENAR!*\nKata warga: *${r.word}*\n\nPemenang: *Mr. White*`,
          { title: 'Undercover End' }
        )
      }
      return sendFakeQuoted(
        denn,
        m,
        `*Mr. White SALAH*\nTebakan: ${guess}\nKata yang benar: *${r.word}*\n\nPemenang: *Warga*`,
        { title: 'Undercover End' }
      )
    }

    if (sub === 'end' || sub === 'stop' || sub === 'batal') {
      const room = getRoom(gid)
      if (!room) return sendFakeQuoted(denn, m, 'Tidak ada room.', { title: 'Undercover' })
      if (room.host !== me && !isOwner) {
        return sendFakeQuoted(denn, m, 'Hanya host/owner yang bisa end.', { title: 'Undercover' })
      }
      endRoom(gid)
      return sendFakeQuoted(denn, m, 'Room undercover diakhiri.', { title: 'Undercover' })
    }

    return sendFakeQuoted(
      denn,
      m,
      `Subcommand tidak dikenal.\nKetik \`${prefix}undercover\` untuk tutorial.`,
      { title: 'Undercover' }
    )
  }
}

async function announceVoteResult(denn, m, prefix, res) {
  if (!res.ok) {
    return sendFakeQuoted(denn, m, res.error || 'Gagal resolve vote', { title: 'Undercover' })
  }
  if (res.tie) {
    return sendFakeQuoted(
      denn,
      m,
      `*Voting seri / tidak valid*\nLanjut diskusi ronde ${res.room.round}.\n\`${prefix}undercover voting\` lagi nanti.`,
      { title: 'Undercover' }
    )
  }

  const elim = res.eliminated
  const role = roleLabel(res.role)
  let text =
    `*Hasil voting*\n\n` +
    `Tereliminasi: ${tag(elim)}\n` +
    `Peran: *${role}*\n` +
    `(Kata rahasia tidak diumumkan)`

  if (res.needGuess) {
    text +=
      `\n\n*Mr. White* boleh tebak kata warga:\n` +
      `\`${prefix}undercover tebak <kata>\``
  } else if (res.win === 'civilian') {
    text += `\n\n*Warga menang!* Semua penyusup tumbang.`
    text += `\nKata warga: *${res.room.civilianWord}*`
    text += `\nKata undercover: *${res.room.undercoverWord}*`
  } else if (res.win === 'impostor') {
    text += `\n\n*Undercover / Mr. White menang!* Warga kalah jumlah.`
    text += `\nKata warga: *${res.room.civilianWord}*`
  } else {
    text += `\n\nSisa hidup: ${res.room.alive.length}\nLanjut deskripsi → \`${prefix}undercover voting\``
  }

  await denn.sendMessage(
    m.chat,
    { text, mentions: [elim, ...(res.room.alive || [])] },
    { quoted: m }
  )
}
