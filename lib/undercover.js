import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const WORDS_PATH = path.join(__dirname, '..', 'database', 'undercover_words.json')
const STATE_PATH = path.join(__dirname, '..', 'database', 'undercover_state.json')

const MIN_PLAYERS = 3
const MAX_PLAYERS = 12

/** @type {Map<string, object>} */
const rooms = new Map()

function loadWords() {
  try {
    const raw = JSON.parse(fs.readFileSync(WORDS_PATH, 'utf8'))
    if (Array.isArray(raw) && raw.length) return raw
  } catch (_) {}
  return [['kucing', 'harimau'], ['kopi', 'teh']]
}

function persist() {
  try {
    const obj = {}
    for (const [k, v] of rooms) obj[k] = v
    fs.writeFileSync(STATE_PATH, JSON.stringify(obj, null, 2))
  } catch (_) {}
}

function loadState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return
    const obj = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'))
    for (const [k, v] of Object.entries(obj || {})) rooms.set(k, v)
  } catch (_) {}
}

loadState()

export function getRoom(gid) {
  return rooms.get(gid) || null
}

export function deleteRoom(gid) {
  rooms.delete(gid)
  persist()
}

function pickPair() {
  const words = loadWords()
  return words[Math.floor(Math.random() * words.length)]
}

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function assignRoles(playerIds) {
  const n = playerIds.length
  const ids = shuffle(playerIds)
  const roles = {}
  let undercoverCount = 1
  if (n >= 8) undercoverCount = 2
  if (n >= 11) undercoverCount = 3

  let i = 0
  roles[ids[i++]] = 'mrwhite'
  for (let u = 0; u < undercoverCount && i < n; u++) {
    roles[ids[i++]] = 'undercover'
  }
  while (i < n) roles[ids[i++]] = 'civilian'
  return roles
}

export function createRoom(gid, host) {
  if (rooms.has(gid) && rooms.get(gid).phase !== 'ended') {
    return { ok: false, error: 'Sudah ada room undercover di grup ini. Ketik *undercover end* dulu.' }
  }
  const room = {
    gid,
    host,
    phase: 'lobby',
    players: { [host]: { joinAt: Date.now() } },
    roles: {},
    words: {},
    civilianWord: null,
    undercoverWord: null,
    alive: [],
    votes: {},
    round: 0,
    createdAt: Date.now()
  }
  rooms.set(gid, room)
  persist()
  return { ok: true, room }
}

export function joinRoom(gid, jid) {
  const room = rooms.get(gid)
  if (!room) return { ok: false, error: 'Belum ada room. Ketik *undercover buat*' }
  if (room.phase !== 'lobby') return { ok: false, error: 'Game sudah berjalan, tidak bisa join.' }
  if (room.players[jid]) return { ok: false, error: 'Kamu sudah join.' }
  if (Object.keys(room.players).length >= MAX_PLAYERS) {
    return { ok: false, error: `Room penuh (max ${MAX_PLAYERS}).` }
  }
  room.players[jid] = { joinAt: Date.now() }
  persist()
  return { ok: true, room, count: Object.keys(room.players).length }
}

export function leaveRoom(gid, jid) {
  const room = rooms.get(gid)
  if (!room || room.phase !== 'lobby') return { ok: false, error: 'Tidak bisa keluar saat ini.' }
  if (!room.players[jid]) return { ok: false, error: 'Kamu belum join.' }
  delete room.players[jid]
  if (!Object.keys(room.players).length) {
    rooms.delete(gid)
  } else if (room.host === jid) {
    room.host = Object.keys(room.players)[0]
  }
  persist()
  return { ok: true, room }
}

export function listPlayers(gid) {
  const room = rooms.get(gid)
  if (!room) return null
  return Object.keys(room.players)
}

export function startGame(gid, by) {
  const room = rooms.get(gid)
  if (!room) return { ok: false, error: 'Belum ada room.' }
  if (room.phase !== 'lobby') return { ok: false, error: 'Game sudah dimulai.' }
  if (room.host !== by) return { ok: false, error: 'Hanya host yang bisa start.' }
  const ids = Object.keys(room.players)
  if (ids.length < MIN_PLAYERS) {
    return { ok: false, error: `Minimal ${MIN_PLAYERS} pemain. Sekarang: ${ids.length}` }
  }

  const [civilianWord, undercoverWord] = pickPair()
  const roles = assignRoles(ids)
  const words = {}
  for (const id of ids) {
    if (roles[id] === 'civilian') words[id] = civilianWord
    else if (roles[id] === 'undercover') words[id] = undercoverWord
    else words[id] = null
  }

  room.phase = 'discuss'
  room.roles = roles
  room.words = words
  room.civilianWord = civilianWord
  room.undercoverWord = undercoverWord
  room.alive = [...ids]
  room.votes = {}
  room.round = 1
  persist()
  return { ok: true, room }
}

export function openVote(gid, by) {
  const room = rooms.get(gid)
  if (!room) return { ok: false, error: 'Tidak ada room.' }
  if (room.phase !== 'discuss' && room.phase !== 'vote') {
    return { ok: false, error: 'Belum saatnya vote.' }
  }
  if (!room.alive.includes(by) && room.host !== by) {
    return { ok: false, error: 'Hanya pemain hidup / host.' }
  }
  room.phase = 'vote'
  room.votes = {}
  persist()
  return { ok: true, room }
}

export function castVote(gid, voter, target) {
  const room = rooms.get(gid)
  if (!room) return { ok: false, error: 'Tidak ada room.' }
  if (room.phase !== 'vote') return { ok: false, error: 'Fase vote belum dibuka. Ketik *undercover voting*' }
  if (!room.alive.includes(voter)) return { ok: false, error: 'Kamu sudah tereliminasi / bukan pemain.' }
  if (!room.alive.includes(target)) return { ok: false, error: 'Target tidak valid / sudah keluar.' }
  if (voter === target) return { ok: false, error: 'Tidak bisa vote diri sendiri.' }
  room.votes[voter] = target
  persist()
  return { ok: true, room, voted: Object.keys(room.votes).length, need: room.alive.length }
}

export function resolveVote(gid) {
  const room = rooms.get(gid)
  if (!room || room.phase !== 'vote') return { ok: false, error: 'Tidak dalam fase vote.' }

  const tally = {}
  for (const t of Object.values(room.votes)) {
    tally[t] = (tally[t] || 0) + 1
  }
  let max = 0
  let eliminated = null
  let tie = false
  for (const [id, c] of Object.entries(tally)) {
    if (c > max) {
      max = c
      eliminated = id
      tie = false
    } else if (c === max) {
      tie = true
    }
  }

  if (!eliminated || tie || max === 0) {
    room.phase = 'discuss'
    room.votes = {}
    room.round += 1
    persist()
    return { ok: true, tie: true, room }
  }

  room.alive = room.alive.filter((id) => id !== eliminated)
  const role = room.roles[eliminated]
  room.votes = {}
  room.round += 1

  let win = null
  const aliveRoles = room.alive.map((id) => room.roles[id])
  const ucLeft = aliveRoles.filter((r) => r === 'undercover').length
  const mwLeft = aliveRoles.filter((r) => r === 'mrwhite').length
  const civLeft = aliveRoles.filter((r) => r === 'civilian').length

  if (ucLeft === 0 && mwLeft === 0) win = 'civilian'
  else if (civLeft <= ucLeft + mwLeft) win = 'impostor'

  if (role === 'mrwhite' && !win) {
    room.phase = 'mw_guess'
    room.mwPlayer = eliminated
    persist()
    return { ok: true, eliminated, role, needGuess: true, room }
  }

  if (win) {
    room.phase = 'ended'
    room.winner = win
    persist()
    return { ok: true, eliminated, role, win, room }
  }

  room.phase = 'discuss'
  persist()
  return { ok: true, eliminated, role, room }
}

export function mrWhiteGuess(gid, jid, guess) {
  const room = rooms.get(gid)
  if (!room || room.phase !== 'mw_guess') return { ok: false, error: 'Bukan fase tebak Mr. White.' }
  if (room.mwPlayer !== jid) return { ok: false, error: 'Hanya Mr. White yang baru tereliminasi.' }
  const ok =
    String(guess || '')
      .trim()
      .toLowerCase() === String(room.civilianWord).toLowerCase()
  room.phase = 'ended'
  room.winner = ok ? 'mrwhite' : 'civilian'
  persist()
  return { ok: true, correct: ok, word: room.civilianWord, room }
}

export function endRoom(gid) {
  const room = rooms.get(gid)
  if (!room) return { ok: false, error: 'Tidak ada room.' }
  rooms.delete(gid)
  persist()
  return { ok: true, room }
}

export function roleLabel(role) {
  if (role === 'civilian') return 'Warga'
  if (role === 'undercover') return 'Undercover'
  if (role === 'mrwhite') return 'Mr. White'
  return role
}

export const TUTORIAL = `
*UNDERCOVER — Tutorial*

Game deduksi kata di grup. Jangan bocorkan kata rahasia!

*Peran*
• *Warga* — dapat kata yang sama. Cari undercover & Mr. White
• *Undercover* — dapat kata *mirip tapi beda*. Menyamar
• *Mr. White* — *tidak dapat kata*. Bluff; kalau ketahuan boleh tebak kata warga

*Cara main*
1. \`.undercover buat\` — buka room (jadi host)
2. Pemain: \`.undercover join\`
3. Host: \`.undercover start\` (min ${MIN_PLAYERS} orang)
4. Bot *DM* kata/peran ke tiap pemain
5. Deskripsikan kata di grup *tanpa bilang katanya*
6. \`.undercover voting\` — buka voting
7. \`.undercover vote @user\` — pilih yang dicurigai
8. Setelah semua vote / host tutup: eliminasi
9. Mr. White tereliminasi → \`.undercover tebak <kata>\`

*Command*
• undercover / undercover tutorial
• undercover buat | join | keluar | players
• undercover start | voting | vote @user
• undercover tebak <kata> | end | rules

_Minimal ${MIN_PLAYERS} pemain · kata Bahasa Indonesia_
`.trim()

export default {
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
  MIN_PLAYERS,
  MAX_PLAYERS
}
