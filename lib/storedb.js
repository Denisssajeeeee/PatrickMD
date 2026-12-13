/**
 * Store DB — SQLite (node:sqlite WAL) primary, JSON fallback
 * Tables: produk, seller, transaksi
 * Auto-migrate from database/*_store.json
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DB_DIR = path.join(ROOT, 'database')
const MEDIA = path.join(DB_DIR, 'store_media')
const SQLITE_PATH = path.join(DB_DIR, 'store.db')

const JSON_FILES = {
  produk: path.join(DB_DIR, 'produk_store.json'),
  seller: path.join(DB_DIR, 'seller_store.json'),
  transaksi: path.join(DB_DIR, 'transaksi_store.json')
}

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true })
if (!fs.existsSync(MEDIA)) fs.mkdirSync(MEDIA, { recursive: true })

let driver = 'json'
let db = null
let stmts = null
let produkMem = {}
let sellerMem = {}
let transaksiMem = {}

function loadJson(file, fallback) {
  try {
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf8').trim()
      if (raw) return JSON.parse(raw)
    }
  } catch (_) {}
  return fallback
}

function saveJson(file, data) {
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2))
  fs.renameSync(tmp, file)
}

function init() {
  try {
    const sqlite = require('node:sqlite')
    const DatabaseSync = sqlite.DatabaseSync
    if (typeof DatabaseSync !== 'function') throw new Error('DatabaseSync unavailable')

    db = new DatabaseSync(SQLITE_PATH)
    try {
      db.exec('PRAGMA journal_mode = WAL;')
      db.exec('PRAGMA synchronous = NORMAL;')
    } catch (_) {}

    db.exec(`
      CREATE TABLE IF NOT EXISTS produk (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        price REAL DEFAULT 0,
        "desc" TEXT DEFAULT '-',
        stock INTEGER DEFAULT 0,
        image TEXT,
        createdAt INTEGER,
        createdBy TEXT
      );
      CREATE TABLE IF NOT EXISTS seller (
        jid TEXT PRIMARY KEY,
        addedAt INTEGER,
        addedBy TEXT
      );
      CREATE TABLE IF NOT EXISTS transaksi (
        id TEXT PRIMARY KEY,
        produkId TEXT,
        produkName TEXT,
        price REAL DEFAULT 0,
        buyer TEXT,
        status TEXT DEFAULT 'pending',
        note TEXT DEFAULT '',
        createdAt INTEGER,
        updatedAt INTEGER,
        createdBy TEXT
      );
    `)

    stmts = {
      produkAll: db.prepare('SELECT * FROM produk ORDER BY createdAt DESC'),
      produkGet: db.prepare('SELECT * FROM produk WHERE id = ?'),
      produkIns: db.prepare(
        `INSERT INTO produk (id, name, price, "desc", stock, image, createdAt, createdBy)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ),
      produkDel: db.prepare('DELETE FROM produk WHERE id = ?'),
      produkDec: db.prepare(
        'UPDATE produk SET stock = stock - 1 WHERE id = ? AND stock > 0'
      ),
      sellerAll: db.prepare('SELECT * FROM seller'),
      sellerGet: db.prepare('SELECT * FROM seller WHERE jid = ?'),
      sellerIns: db.prepare(
        'INSERT OR REPLACE INTO seller (jid, addedAt, addedBy) VALUES (?, ?, ?)'
      ),
      sellerDel: db.prepare('DELETE FROM seller WHERE jid = ?'),
      trxGet: db.prepare('SELECT * FROM transaksi WHERE id = ?'),
      trxAll: db.prepare('SELECT * FROM transaksi ORDER BY createdAt DESC'),
      trxByStatus: db.prepare(
        'SELECT * FROM transaksi WHERE status = ? ORDER BY createdAt DESC'
      ),
      trxIns: db.prepare(
        `INSERT INTO transaksi
         (id, produkId, produkName, price, buyer, status, note, createdAt, updatedAt, createdBy)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ),
      trxUpStatus: db.prepare(
        'UPDATE transaksi SET status = ?, updatedAt = ? WHERE id = ?'
      )
    }

    driver = 'node:sqlite'
    migrateFromJson()
  } catch (_) {
    driver = 'json'
    db = null
    stmts = null
    produkMem = loadJson(JSON_FILES.produk, {})
    sellerMem = loadJson(JSON_FILES.seller, {})
    transaksiMem = loadJson(JSON_FILES.transaksi, {})
  }
}

function migrateFromJson() {
  if (driver !== 'node:sqlite' || !db || !stmts) return
  try {
    const pCount = db.prepare('SELECT COUNT(*) AS c FROM produk').get()?.c || 0
    if (pCount === 0 && fs.existsSync(JSON_FILES.produk)) {
      for (const item of Object.values(loadJson(JSON_FILES.produk, {}))) {
        if (!item?.id) continue
        try {
          stmts.produkIns.run(
            item.id,
            item.name || '-',
            Number(item.price) || 0,
            item.desc || '-',
            Number(item.stock) || 0,
            item.image || null,
            item.createdAt || Date.now(),
            item.createdBy || null
          )
        } catch (_) {}
      }
    }

    const sCount = db.prepare('SELECT COUNT(*) AS c FROM seller').get()?.c || 0
    if (sCount === 0 && fs.existsSync(JSON_FILES.seller)) {
      for (const [jid, v] of Object.entries(loadJson(JSON_FILES.seller, {}))) {
        try {
          stmts.sellerIns.run(jid, v?.addedAt || Date.now(), v?.addedBy || null)
        } catch (_) {}
      }
    }

    const tCount = db.prepare('SELECT COUNT(*) AS c FROM transaksi').get()?.c || 0
    if (tCount === 0 && fs.existsSync(JSON_FILES.transaksi)) {
      for (const item of Object.values(loadJson(JSON_FILES.transaksi, {}))) {
        if (!item?.id) continue
        try {
          stmts.trxIns.run(
            item.id,
            item.produkId || null,
            item.produkName || null,
            Number(item.price) || 0,
            item.buyer || null,
            item.status || 'pending',
            item.note || '',
            item.createdAt || Date.now(),
            item.updatedAt || Date.now(),
            item.createdBy || null
          )
        } catch (_) {}
      }
    }
  } catch (_) {}
}

init()

function rowToProduk(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    price: Number(row.price) || 0,
    desc: row.desc ?? '-',
    stock: Number(row.stock) || 0,
    image: row.image || null,
    createdAt: row.createdAt || 0,
    createdBy: row.createdBy || null
  }
}

function rowToTrx(row) {
  if (!row) return null
  return {
    id: row.id,
    produkId: row.produkId,
    produkName: row.produkName,
    price: Number(row.price) || 0,
    buyer: row.buyer,
    status: row.status,
    note: row.note || '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    createdBy: row.createdBy
  }
}

export function getDriver() {
  return driver
}

export function mediaDir() {
  return MEDIA
}

export function getAllProduk() {
  if (driver === 'node:sqlite' && stmts) {
    const map = {}
    for (const r of stmts.produkAll.all() || []) {
      const p = rowToProduk(r)
      map[p.id] = p
    }
    return map
  }
  return produkMem
}

export function getProduk(id) {
  if (driver === 'node:sqlite' && stmts) return rowToProduk(stmts.produkGet.get(id))
  return produkMem[id] || null
}

export function addProduk({ name, price, desc, stock, by, image }) {
  const id =
    'P' +
    Date.now().toString(36).toUpperCase() +
    Math.random().toString(36).slice(2, 5).toUpperCase()

  let imageRel = null
  if (image && Buffer.isBuffer(image) && image.length > 100) {
    const imagePath = path.join(MEDIA, `${id}.jpg`)
    fs.writeFileSync(imagePath, image)
    imageRel = path.relative(ROOT, imagePath)
  }

  const item = {
    id,
    name: String(name).trim(),
    price: Number(price) || 0,
    desc: String(desc || '-').trim(),
    stock: Number.isFinite(Number(stock)) ? Number(stock) : 0,
    image: imageRel,
    createdAt: Date.now(),
    createdBy: by || null
  }

  if (driver === 'node:sqlite' && stmts) {
    stmts.produkIns.run(
      item.id,
      item.name,
      item.price,
      item.desc,
      item.stock,
      item.image,
      item.createdAt,
      item.createdBy
    )
    return item
  }

  produkMem[id] = item
  saveJson(JSON_FILES.produk, produkMem)
  return item
}

export function delProduk(id) {
  const old = getProduk(id)
  if (!old) return false
  if (old.image) {
    const full = path.isAbsolute(old.image) ? old.image : path.join(ROOT, old.image)
    try {
      if (fs.existsSync(full)) fs.unlinkSync(full)
    } catch (_) {}
  }
  if (driver === 'node:sqlite' && stmts) {
    stmts.produkDel.run(id)
    return true
  }
  delete produkMem[id]
  saveJson(JSON_FILES.produk, produkMem)
  return true
}

export function resolveProdukImage(item) {
  if (!item?.image) return null
  const full = path.isAbsolute(item.image) ? item.image : path.join(ROOT, item.image)
  if (!fs.existsSync(full)) return null
  try {
    return fs.readFileSync(full)
  } catch {
    return null
  }
}

export function isSeller(jid) {
  if (!jid) return false
  const digits = String(jid).replace(/\D/g, '')
  if (driver === 'node:sqlite' && stmts) {
    if (stmts.sellerGet.get(jid)) return true
    for (const row of stmts.sellerAll.all() || []) {
      if (String(row.jid).replace(/\D/g, '') === digits && digits.length >= 8) return true
    }
    return false
  }
  if (sellerMem[jid]) return true
  for (const k of Object.keys(sellerMem)) {
    if (String(k).replace(/\D/g, '') === digits && digits.length >= 8) return true
  }
  return false
}

export function addSeller(jid, by = null) {
  if (!jid) return false
  const key = String(jid).includes('@') ? jid : jid.replace(/\D/g, '') + '@s.whatsapp.net'
  const addedAt = Date.now()
  if (driver === 'node:sqlite' && stmts) {
    stmts.sellerIns.run(key, addedAt, by || null)
    return true
  }
  sellerMem[key] = { addedAt, addedBy: by }
  saveJson(JSON_FILES.seller, sellerMem)
  return true
}

export function delSeller(jid) {
  if (!jid) return false
  const digits = String(jid).replace(/\D/g, '')
  let ok = false
  if (driver === 'node:sqlite' && stmts) {
    for (const row of stmts.sellerAll.all() || []) {
      if (row.jid === jid || String(row.jid).replace(/\D/g, '') === digits) {
        stmts.sellerDel.run(row.jid)
        ok = true
      }
    }
    return ok
  }
  for (const k of Object.keys(sellerMem)) {
    if (k === jid || String(k).replace(/\D/g, '') === digits) {
      delete sellerMem[k]
      ok = true
    }
  }
  if (ok) saveJson(JSON_FILES.seller, sellerMem)
  return ok
}

export function listSeller() {
  if (driver === 'node:sqlite' && stmts) {
    const map = {}
    for (const row of stmts.sellerAll.all() || []) {
      map[row.jid] = { addedAt: row.addedAt, addedBy: row.addedBy }
    }
    return map
  }
  return sellerMem
}

export function createTransaksi({ buyer, produkId, note, by }) {
  const p = getProduk(produkId)
  if (!p) return null
  const id =
    'T' +
    Date.now().toString(36).toUpperCase() +
    Math.random().toString(36).slice(2, 4).toUpperCase()
  const item = {
    id,
    produkId,
    produkName: p.name,
    price: p.price,
    buyer: buyer || null,
    status: 'pending',
    note: note || '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    createdBy: by || null
  }
  if (driver === 'node:sqlite' && stmts) {
    stmts.trxIns.run(
      item.id,
      item.produkId,
      item.produkName,
      item.price,
      item.buyer,
      item.status,
      item.note,
      item.createdAt,
      item.updatedAt,
      item.createdBy
    )
    return item
  }
  transaksiMem[id] = item
  saveJson(JSON_FILES.transaksi, transaksiMem)
  return item
}

export function setTransaksiStatus(id, status) {
  if (driver === 'node:sqlite' && stmts) {
    const cur = stmts.trxGet.get(id)
    if (!cur) return null
    const updatedAt = Date.now()
    stmts.trxUpStatus.run(status, updatedAt, id)
    return rowToTrx({ ...cur, status, updatedAt })
  }
  if (!transaksiMem[id]) return null
  transaksiMem[id].status = status
  transaksiMem[id].updatedAt = Date.now()
  saveJson(JSON_FILES.transaksi, transaksiMem)
  return transaksiMem[id]
}

export function getTransaksi(id) {
  if (driver === 'node:sqlite' && stmts) return rowToTrx(stmts.trxGet.get(id))
  return transaksiMem[id] || null
}

export function listTransaksi(filterStatus) {
  if (driver === 'node:sqlite' && stmts) {
    const rows = filterStatus ? stmts.trxByStatus.all(filterStatus) : stmts.trxAll.all()
    return (rows || []).map(rowToTrx)
  }
  const all = Object.values(transaksiMem)
  if (!filterStatus) return all
  return all.filter((t) => t.status === filterStatus)
}

export function formatRp(n) {
  return 'Rp' + Number(n || 0).toLocaleString('id-ID')
}

export function decStock(produkId) {
  if (driver === 'node:sqlite' && stmts) {
    stmts.produkDec.run(produkId)
    return true
  }
  if (!produkMem[produkId]) return false
  if (produkMem[produkId].stock > 0) {
    produkMem[produkId].stock -= 1
    saveJson(JSON_FILES.produk, produkMem)
  }
  return true
}

export default {
  getDriver,
  mediaDir,
  getAllProduk,
  getProduk,
  addProduk,
  delProduk,
  resolveProdukImage,
  isSeller,
  addSeller,
  delSeller,
  listSeller,
  createTransaksi,
  setTransaksiStatus,
  getTransaksi,
  listTransaksi,
  formatRp,
  decStock
}
