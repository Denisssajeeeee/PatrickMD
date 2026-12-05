/* * Name : Anti Badword
   * type : ESM
   * Creator: DennCode
   * Fitur: Tegur + hapus pesan yang mengandung kata kasar di grup
*/

import fs from 'fs'
import path from 'path'

// ─── DATABASE SEDERHANA (biar setting gak ilang pas restart) ───
const DB_PATH = path.join(process.cwd(), 'database', 'antibadword.json')

function loadDB() {
  try {
    if (!fs.existsSync(path.dirname(DB_PATH))) fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
    if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify({ chats: {}, warns: {} }, null, 2))
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
  } catch { return { chats: {}, warns: {} } }
}
function saveDB(data) {
  try { fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2)) } catch {}
}
let db = loadDB()

// ─── LIST KATA KASAR (bisa ditambah pake .antibadword add) ───
const DEFAULT_BADWORDS = [
  'anjing', 'anjg', 'anjir', 'bangsat', 'bangsad', 'babi', 'bab1',
  'kontol', 'kntol', 'k0ntol', 'memek', 'mmk', 'pepek', 'peler',
  'ngentot', 'ngentod', 'ngewe', 'tolol', 't0lol', 'goblok', 'goblog',
  'idiot', 'bego', 'begok', 'kampret', 'kampret', 'tai', 'taik', 'eek',
  'jancok', 'jancuk', 'jancok', 'asu', 'asw', 'bajingan', 'brengsek',
  'sialan', 'setan', 'iblis', 'lonte', 'pelacur', 'perek', 'kimak',
  'puki', 'pukimak', 'bodoh', 'dungu', 'keparat', 'sundal',
  'fuck', 'shit', 'bitch', 'bastard', 'dick', 'pussy', 'cock'
]

// Cek apakah teks mengandung badword (biar "anjirrr" / "a.n.j.i.n.g" tetep ke-detect)
function containsBadword(text, customWords = []) {
  if (!text) return null
  const allWords = [...DEFAULT_BADWORDS, ...customWords]
  // Normalisasi: huruf kecil, hapus simbol di tengah kata, misal a.n.j.i.n.g -> anjing
  const normalized = text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '') // hapus titik, dll
    .replace(/(.)\1{2,}/g, '$1$1') // anjiiirrr -> anjiirr

  for (const word of allWords) {
    // Pakai regex \b biar "tai" gak kena di kata "pantai"
    const pattern = new RegExp(`\\b${word}\\b`, 'i')
    if (pattern.test(normalized)) return word
    // Cek juga tanpa spasi, misal "anjinglo"
    if (normalized.includes(word)) {
      // Hindari false positive kata pendek kayak "tai", "asu", "mmk"
      if (word.length <= 3) continue
      return word
    }
  }
  return null
}

async function handleBadword(denn, m) {
  // Cuma di grup, bukan dari bot sendiri, bukan dari admin/owner
  if (!m.chat.endsWith('@g.us')) return false
  if (m.key.fromMe) return false
  if (!m.text && !m.msg?.caption) return false

  const chatId = m.chat
  const chatSetting = db.chats[chatId]
  if (!chatSetting || !chatSetting.enabled) return false

  const text = m.text || m.msg?.caption || ''
  if (!text) return false

  const found = containsBadword(text, chatSetting.customWords || [])
  if (!found) return false

  const sender = m.sender
  const senderName = m.pushName || sender.split('@')[0]

  // Cek admin / owner, biar admin gak kena tegur
  try {
    const groupMeta = await denn.groupMetadata(chatId)
    const isAdmin = groupMeta.participants.find(p => p.id === sender)?.admin
    const isBotAdmin = groupMeta.participants.find(p => p.id === denn.user.id)?.admin
    const isOwner = global.owner?.includes(sender.split('@')[0]) || sender === groupMeta.owner

    if (isAdmin || isOwner) return false

    // ─── HITUNG WARNING ───
    if (!db.warns[chatId]) db.warns[chatId] = {}
    if (!db.warns[chatId][sender]) db.warns[chatId][sender] = 0
    db.warns[chatId][sender] += 1
    const warnCount = db.warns[chatId][sender]
    saveDB(db)

    // ─── HAPUS PESAN KASAR ───
    try {
      await denn.sendMessage(chatId, { delete: m.key })
    } catch {}

    // ─── MODE: warn / kick / delete only ───
    const mode = chatSetting.mode || 'warn' // warn, kick, delete

    if (mode === 'delete') {
      await denn.sendMessage(chatId, { text: `⚠️ @${sender.split('@')[0]} Pesan mengandung kata kasar *"${found}"* telah dihapus.`, mentions: [sender] }, { quoted: m })
      return true
    }

    if (warnCount >= 3) {
      // Reset warn
      db.warns[chatId][sender] = 0
      saveDB(db)

      if (mode === 'kick' && isBotAdmin) {
        await denn.sendMessage(chatId, { text: `🚫 @${sender.split('@')[0]} sudah 3x kena tegur kata kasar, langsung KICK!`, mentions: [sender] })
        await denn.groupParticipantsUpdate(chatId, [sender], 'remove')
      } else {
        await denn.sendMessage(chatId, { text: `🚨 @${sender.split('@')[0]} sudah 3x kena tegur!\nKata terakhir: *"${found}"*\nAdmin tolong tindak lanjuti ya!`, mentions: [sender] })
      }
      return true
    }

    // ─── TEGUR BIASA ───
    const teguran = [
      `⚠️ *TEGURAN ${warnCount}/3* ⚠️\n\n@${sender.split('@')[0]} tolong jaga bahasanya ya!\nKata yang terdeteksi: *"${found}"*\nPesan kamu udah dihapus.\n\nKalo sampe 3x, kamu bakal di-kick dari grup!`,
      `Eh @${sender.split('@')[0]}, jangan kasar dong! 😤\nKata *"${found}"* gak boleh di sini.\nTeguran ke-${warnCount}/3 nih, hati-hati!`,
      `🚨 *BADWORD DETECTED!*\n\n@${sender.split('@')[0]} ketahuan ngomong *"${found}"*\nTeguran: ${warnCount}/3\nSisa ${3 - warnCount}x lagi langsung kick!`
    ]
    const randomTegur = teguran[Math.floor(Math.random() * teguran.length)]

    await denn.sendMessage(chatId, { text: randomTegur, mentions: [sender] }, { quoted: m })
    return true

  } catch (e) {
    console.log('[antibadword] error:', e.message)
    return false
  }
}

// ─── HOOK: Jalan otomatis tiap ada chat masuk ───
const beforeHook = async (denn, m) => {
  if (!m || m.key.fromMe) return false
  return await handleBadword(denn, m)
}

if (!global.passiveListeners) global.passiveListeners = new Map()
global.passiveListeners.set('*antibadword', beforeHook)

export default {
  command: ['antibadword', 'antibad', 'antikasar'],
  category: 'group',
  group: true,
  admin: true,
  botAdmin: true,
  execute: async (denn, m, { prefix, command, args, text }) => {
    const chatId = m.chat
    const action = (args[0] || '').toLowerCase()
    const rest = args.slice(1).join(' ').toLowerCase().trim()

    if (!db.chats[chatId]) db.chats[chatId] = { enabled: false, mode: 'warn', customWords: [] }

    // ─── LIAT STATUS ───
    if (!action || action === 'status' || action === 'cek') {
      const s = db.chats[chatId]
      const totalWarn = Object.keys(db.warns[chatId] || {}).length
      return m.reply(
        `🛡️ *ANTI BADWORD*\n\n` +
        `Status: ${s.enabled ? '✅ AKTIF' : '❌ NONAKTIF'}\n` +
        `Mode: ${s.mode.toUpperCase()} (warn/kick/delete)\n` +
        `Kata Custom: ${s.customWords.length ? s.customWords.join(', ') : '-'}\n` +
        `Total yang kena warn di grup ini: ${totalWarn} orang\n\n` +
        `*Cara Pakai:*\n` +
        `${prefix}${command} on - Aktifkan\n` +
        `${prefix}${command} off - Matikan\n` +
        `${prefix}${command} kick - Mode kick (3x warn = kick)\n` +
        `${prefix}${command} warn - Mode tegur doang\n` +
        `${prefix}${command} delete - Mode hapus doang\n` +
        `${prefix}${command} add <kata> - Tambah kata kasar\n` +
        `${prefix}${command} del <kata> - Hapus kata custom\n` +
        `${prefix}${command} resetwarn @tag - Reset warn user\n` +
        `${prefix}${command} listwarn - Liat daftar warn`
      )
    }

    // ─── ON / OFF ───
    if (action === 'on' || action === 'enable' || action === 'aktif') {
      db.chats[chatId].enabled = true
      saveDB(db)
      return m.reply(`✅ *Anti Badword AKTIF!*\n\nSekarang siapa pun yang ngomong kasar bakal ditegur + pesannya dihapus.\nMode saat ini: *${db.chats[chatId].mode.toUpperCase()}*`)
    }
    if (action === 'off' || action === 'disable' || action === 'mati') {
      db.chats[chatId].enabled = false
      saveDB(db)
      return m.reply(`❌ *Anti Badword NONAKTIF!*`)
    }

    // ─── GANTI MODE ───
    if (['warn', 'kick', 'delete'].includes(action)) {
      db.chats[chatId].mode = action
      saveDB(db)
      return m.reply(`✅ Mode Anti Badword diubah ke *${action.toUpperCase()}*\n\n${action === 'kick' ? '3x kena tegur = auto kick!' : action === 'warn' ? 'Cuma tegur + hapus pesan, gak kick.' : 'Cuma hapus pesan doang, tanpa tegur warn.'}`)
    }

    // ─── TAMBAH KATA ───
    if (action === 'add' && rest) {
      if (db.chats[chatId].customWords.includes(rest)) return m.reply(`Kata "${rest}" udah ada di list.`)
      db.chats[chatId].customWords.push(rest)
      saveDB(db)
      return m.reply(`✅ Kata *"${rest}"* ditambahkan ke list badword grup ini.`)
    }
    if (action === 'del' && rest) {
      db.chats[chatId].customWords = db.chats[chatId].customWords.filter(w => w !== rest)
      saveDB(db)
      return m.reply(`✅ Kata *"${rest}"* dihapus dari list.`)
    }

    // ─── RESET WARN ───
    if (action === 'resetwarn' || action === 'reset') {
      const target = m.mentionedJid?.[0]
      if (!target) return m.reply(`Tag orangnya!\nContoh: ${prefix}${command} resetwarn @budi`)
      if (db.warns[chatId]) delete db.warns[chatId][target]
      saveDB(db)
      return m.reply(`✅ Warn @${target.split('@')[0]} udah di-reset jadi 0.`, { mentions: [target] })
    }

    // ─── LIST WARN ───
    if (action === 'listwarn' || action === 'list') {
      const warns = db.warns[chatId] || {}
      if (!Object.keys(warns).length) return m.reply(`Belum ada yang kena warn di grup ini. Aman! ✅`)
      let txt = `📋 *DAFTAR WARN BADWORD*\n\n`
      for (const [jid, count] of Object.entries(warns)) {
        txt += `• @${jid.split('@')[0]} : ${count}/3 warn\n`
      }
      return denn.sendMessage(chatId, { text: txt, mentions: Object.keys(warns) }, { quoted: m })
    }

    return m.reply(`Perintah gak dikenal.\nKetik *${prefix}${command} status* buat liat cara pakai.`)
  }
}