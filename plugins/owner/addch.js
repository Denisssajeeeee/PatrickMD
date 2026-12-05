import fs from 'fs'
import path from 'path'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const DB_PATH = path.join(process.cwd(), 'database', 'channel.json')

function loadDB() {
  try {
    if (!fs.existsSync(path.dirname(DB_PATH))) fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })
    if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify({ channels: [] }, null, 2))
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
  } catch {
    return { channels: [] }
  }
}

function saveDB(data) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2))
  } catch (_) {}
}

function normalizeUid(uid) {
  if (!uid) return null
  uid = String(uid).trim()
  if (!uid.includes('@')) uid = `${uid}@newsletter`
  if (!uid.endsWith('@newsletter')) return null
  return uid
}

export default {
  command: ['addch', 'listch', 'delch'],
  category: 'owner',
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return sendFakeQuoted(denn, m, '❌ Fitur ini khusus Owner!', {
        title: 'Akses Ditolak', body: 'Owner Only'
      })
    }

    const db = loadDB()

    if (command === 'listch') {
      if (db.channels.length === 0) {
        return sendFakeQuoted(denn, m, '📭 Belum ada channel tersimpan.', {
          title: 'List Channel', body: 'Kosong'
        })
      }
      let caption = `📋 *DAFTAR CHANNEL TERSIMPAN* (${db.channels.length})\n\n`
      db.channels.forEach((ch, i) => {
        caption += `${i + 1}. \`${ch.uid}\`\n`
        if (ch.name) caption += `   📛 ${ch.name}\n`
        caption += `   📅 ${new Date(ch.addedAt).toLocaleString('id-ID')}\n\n`
      })
      return sendFakeQuoted(denn, m, caption, {
        title: 'List Channel', body: 'Database Channel'
      })
    }

    if (command === 'delch') {
      const uid = normalizeUid(text)
      if (!uid) {
        return sendFakeQuoted(denn, m, `Format: \`${prefix}delch <uid_channel>\``, {
          title: 'Hapus Channel', body: 'Format Salah'
        })
      }
      const idx = db.channels.findIndex(c => c.uid === uid)
      if (idx === -1) {
        return sendFakeQuoted(denn, m, `❌ Channel \`${uid}\` tidak ada di database.`, {
          title: 'Hapus Channel', body: 'Tidak Ditemukan'
        })
      }
      db.channels.splice(idx, 1)
      saveDB(db)
      return sendFakeQuoted(denn, m, `✅ Channel \`${uid}\` dihapus dari database.`, {
        title: 'Hapus Channel', body: 'Sukses'
      })
    }

    const uid = normalizeUid(text)
    if (!uid) {
      return sendFakeQuoted(denn, m,
        `📥 *TAMBAH CHANNEL*\n\nMenyimpan UID Channel WhatsApp ke database agar bisa dipakai di \`${prefix}upch\`.\n\n📌 *Format:*\n\`${prefix}addch <uid_channel>\`\n\n📝 *Contoh:*\n\`${prefix}addch 120363417661721059@newsletter\``,
        { title: 'Tambah Channel', body: 'Bantuan' }
      )
    }

    if (db.channels.find(c => c.uid === uid)) {
      return sendFakeQuoted(denn, m, `⚠️ Channel \`${uid}\` sudah ada di database.`, {
        title: 'Tambah Channel', body: 'Sudah Ada'
      })
    }

    db.channels.push({
      uid,
      addedBy: m.sender,
      addedAt: Date.now()
    })
    saveDB(db)

    return sendFakeQuoted(denn, m,
      `✅ *Channel berhasil ditambahkan!*\n\n🆔 \`${uid}\`\n📊 Total: ${db.channels.length} channel tersimpan.\n\nGunakan \`${prefix}listch\` untuk melihat list.`,
      { title: 'Tambah Channel', body: 'Sukses' }
    )
  }
}