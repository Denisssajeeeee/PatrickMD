/* * Name : Tes Fitur - FIXED
   * type : ESM
   * Creator: DennCode
*/

import fs from 'fs'
import path from 'path'

function scanPlugins(dir, results = []) {
  try {
    const files = fs.readdirSync(dir, { withFileTypes: true })
    for (const f of files) {
      const full = path.join(dir, f.name)
      if (f.isDirectory()) scanPlugins(full, results)
      else if (f.name.endsWith('.js')) results.push(full)
    }
  } catch {}
  return results
}

function extractInfo(content) {
  const cmdMatch = content.match(/command\s*:\s*\[([^\]]+)\]/s)
  const catMatch = content.match(/category\s*:\s*['"]([^'"]+)['"]/)
  const nameMatch = content.match(/Name\s*:\s*(.+)/i)
  let commands = []
  if (cmdMatch) {
    commands = cmdMatch[1].split(',').map(s => s.trim().replace(/['"`]/g, '')).filter(Boolean)
  }
  return {
    commands,
    category: catMatch ? catMatch[1] : 'tidak diketahui',
    name: nameMatch ? nameMatch[1].trim() : null,
    hasExecute: /execute\s*:/.test(content),
    hasHook: /passiveListeners|groupParticipantsUpdate|beforeHook|welcomeHook/.test(content),
    hasExportDefault: /export default/.test(content)
  }
}

export default {
  command: ['tesfitur', 'getdebug', 'cekfitur', 'checkplugin'],
  category: 'owner',
  owner: true,
  execute: async (denn, m, { prefix, command, args, text, isOwner }) => {
    if (!isOwner) {
      return m.reply(global.msg?.owner || '❌ Fitur ini khusus Owner!')
    }
    const query = (args[0] || text || '').trim().toLowerCase()
    if (!query) {
      return m.reply(`🧪 *TES FITUR*\n\nFormat: \`${prefix}${command} <nama command / nama file>\`\nContoh: \`${prefix}${command} setgoodbye\``)
    }

    await m.reply(`⏳ Ngetes fitur *${query}*...`)

    const pluginsDir = path.join(process.cwd(), 'plugins')
    const allFiles = scanPlugins(pluginsDir)

    let found = null
    for (const file of allFiles) {
      const fileName = path.basename(file, '.js').toLowerCase()
      const content = fs.readFileSync(file, 'utf8')
      const info = extractInfo(content)
      const isMatch =
        fileName === query ||
        fileName.includes(query) ||
        info.commands.some(c => c.toLowerCase() === query)
      if (isMatch) { found = { file, fileName: path.basename(file), relative: path.relative(process.cwd(), file), content, info }; break }
    }

    if (!found) {
      return m.reply(`❌ *FITUR TIDAK DITEMUKAN*\n\nNama Fitur: ${query}\nFile: Tidak ditemukan di folder plugins/\nTotal file plugin: ${allFiles.length}`)
    }

    const { file, relative, info, content } = found
    const fileSize = (fs.statSync(file).size / 1024).toFixed(2)

    // ─── FIX 1: Deteksi Database yang bener ───
    // Dulu: cuma cek 'database/' -> gagal kalo pake path.join('database', ...)
    // Sekarang: cek 'database' + 'DB_PATH' + 'welcome.json' + 'loadDB'
    let needsDB = 'Tidak butuh database'
    if (content.includes('database') || content.includes('DB_PATH') || content.includes('welcome.json') || content.includes('loadDB') || content.includes('.json')) {
      needsDB = '✅ Butuh file database (welcome.json)'
    }

    // ─── FIX 2: Deteksi Hook yang bener ───
    // Kalo file ini setgoodbye / delwelcome, hook-nya nebeng di setwelcome.js
    let hookStatus = '❌ TIDAK (hanya jalan kalo dipanggil manual)'
    let hookNote = ''
    if (info.hasHook) {
      hookStatus = '✅ YA (ada passiveListeners / hook di file ini)'
    } else if (['setgoodbye', 'delwelcome', 'setwelcome'].includes(query) || found.fileName.includes('welcome') || found.fileName.includes('goodbye')) {
      // Cek apakah file setwelcome.js ada dan punya hook
      const setwelcomePath = path.join(pluginsDir, 'group', 'setwelcome.js')
      if (fs.existsSync(setwelcomePath)) {
        const swContent = fs.readFileSync(setwelcomePath, 'utf8')
        if (/passiveListeners|groupParticipantsUpdate|welcomeHook/.test(swContent)) {
          hookStatus = '✅ YA (nebeng hook dari setwelcome.js)'
          hookNote = '\n⚠️ *Catatan:* Hook welcome ada di `setwelcome.js`, jadi file ini wajib bareng `setwelcome.js` biar auto-jalan.'
        }
      }
    }

    let syntaxStatus = '✅ Aman'
    if (!info.hasExportDefault) syntaxStatus = '❌ GAGAL - Tidak ada `export default`!'
    else if (!info.hasExecute && !info.hasHook) syntaxStatus = '⚠️ WARNING - Tidak ada `execute` / hook'
    else if (!info.commands.length) syntaxStatus = '⚠️ WARNING - Tidak ada `command: [...]`'

    const needsLib = (content.match(/from\s+['"]\.\.\/\.\.\/lib\/([^'"]+)['"]/g) || []).map(s => s.split('/').pop().replace(/['"]/g, ''))
    let libStatus = 'Tidak butuh file lib'
    if (needsLib.length) {
      const missing = needsLib.filter(lib => !fs.existsSync(path.join(process.cwd(), 'lib', lib)))
      libStatus = missing.length ? `❌ LIB HILANG: ${missing.join(', ')}` : `✅ Semua lib ada: ${needsLib.join(', ')}`
    }

    const result =
      `╭───「 🧪 *HASIL TES FITUR* 」───╮\n\n` +
      `🏷️ *Nama Fitur:* ${info.name || found.fileName}\n` +
      `📁 *File:* ${relative}\n` +
      `📦 *Ukuran File:* ${fileSize} KB\n` +
      `📂 *Kategori:* ${info.category}\n` +
      `⌨️ *Command Digunakan:* ${info.commands.length ? info.commands.map(c => `.${c}`).join(', ') : 'Tidak ada'}\n` +
      `▶️ *Cara Panggil:* \`${prefix}${info.commands[0] || query}\`\n` +
      `🔌 *Hook / Auto-Jalan:* ${hookStatus}\n` +
      `💾 *Database:* ${needsDB}\n` +
      `📚 *Lib:* ${libStatus}\n` +
      `🔍 *Syntax:* ${syntaxStatus}\n\n` +
      `╰─────────────────\n\n` +
      `*Kesimpulan:* ${syntaxStatus.includes('❌') || libStatus.includes('❌') ? '❌ FITUR BERPOTENSI GAGAL!' : '✅ FITUR SIAP DIPAKE!'}${hookNote}`

    await m.reply(result)
  }
}