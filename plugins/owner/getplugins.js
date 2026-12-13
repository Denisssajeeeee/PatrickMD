/**
 * getplugins / gp — daftar & baca source plugin (owner)
 * AIRich table/code jika tersedia, fallback teks
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const ROOT = path.resolve(path.dirname(__filename), '../..')
const PLUGINS_DIR = path.join(ROOT, 'plugins')

function walkJs(dir, base = dir) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith('.') || name === 'node_modules') continue
    const full = path.join(dir, name)
    let st
    try {
      st = fs.statSync(full)
    } catch {
      continue
    }
    if (st.isDirectory()) {
      out.push(...walkJs(full, base))
    } else if (name.endsWith('.js')) {
      out.push({
        file: path.relative(base, full).replace(/\\/g, '/'),
        full
      })
    }
  }
  return out
}

function parseMeta(source, rel) {
  let command = '-'
  let category = '-'
  let owner = false

  // PatrickMD: export default { command: [...], category: '...' }
  const cmdArr = source.match(/command\s*:\s*\[([^\]]+)\]/)
  if (cmdArr) {
    command = cmdArr[1]
      .split(',')
      .map((s) => s.replace(/['"`]/g, '').trim())
      .filter(Boolean)
      .map((c) => `.${c}`)
      .join(', ')
  } else {
    // handler.command = /^(a|b)$/i
    const cmdRe = source.match(/handler\.command\s*=\s*\/\^?\(?([^)/]+)/)
    if (cmdRe) {
      command = cmdRe[1]
        .split('|')
        .map((s) => `.${s.trim().replace(/[\\^$]/g, '')}`)
        .join(', ')
    }
  }

  const cat =
    source.match(/category\s*:\s*['"`]([^'"`]+)['"`]/) ||
    source.match(/handler\.tags\s*=\s*\[\s*['"`]([^'"`]+)/)
  if (cat) category = cat[1]

  owner =
    /owner\s*:\s*true/.test(source) ||
    /handler\.owner\s*=\s*true/.test(source)

  return { file: rel, command, category, owner }
}

async function tryAIRich(denn) {
  try {
    const mod = await import('@rexxhayanasi/elaina-baileys')
    const AIRich = mod.AIRich || mod.default?.AIRich
    if (typeof AIRich === 'function') return new AIRich(denn)
  } catch (_) {}
  try {
    const mod = await import('../../lib/messagebuilder.js')
    const AIRich = mod.AIRich
    if (typeof AIRich === 'function') return new AIRich(denn)
  } catch (_) {}
  return null
}

export default {
  command: ['getplugins', 'listplugins', 'gp', 'getplugin'],
  category: 'owner',
  help: ['gp', 'gp nama-plugin'],
  owner: true,
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    if (!isOwner) {
      return denn.sendMessage(m.chat, { text: 'Khusus owner.' }, { quoted: m })
    }

    const all = walkJs(PLUGINS_DIR).sort((a, b) => a.file.localeCompare(b.file))
    const requested = (text || '').trim().split(/\s+/)[0]

    // Detail satu plugin
    if (requested) {
      const name = path.basename(requested).replace(/\.js$/i, '')
      const hit =
        all.find((p) => p.file === requested || p.file === `${name}.js`) ||
        all.find((p) => path.basename(p.file, '.js') === name) ||
        all.find((p) => p.file.toLowerCase().includes(name.toLowerCase()))

      if (!hit) {
        return denn.sendMessage(
          m.chat,
          {
            text: `Plugin *${requested}* tidak ditemukan.\nKetik \`${prefix}gp\` untuk daftar.`
          },
          { quoted: m }
        )
      }

      let source = fs.readFileSync(hit.full, 'utf8')
      const header = '/* PatrickMD · getplugins */\n'
      source = header + source

      const rich = await tryAIRich(denn)
      if (rich) {
        try {
          if (typeof rich.addText === 'function') rich.addText(`*${hit.file}*`)
          if (typeof rich.addCode === 'function') rich.addCode('javascript', source)
          else if (typeof rich.addText === 'function') {
            rich.addText('```javascript\n' + source.slice(0, 12000) + '\n```')
          }
          if (typeof rich.send === 'function') {
            return await rich.send(m.chat, { quoted: m, bypassDownload: true })
          }
        } catch (_) {}
      }

      // Fallback: potong jika terlalu panjang
      const max = 3500
      if (source.length > max) {
        source = source.slice(0, max) + '\n\n/* ... dipotong ... */'
      }
      return denn.sendMessage(
        m.chat,
        { text: `*${hit.file}*\n\n\`\`\`js\n${source}\n\`\`\`` },
        { quoted: m }
      )
    }

    // Daftar semua
    const rows = all.map((p) => {
      let meta = { file: p.file, command: '-', category: '-' }
      try {
        meta = parseMeta(fs.readFileSync(p.full, 'utf8'), p.file)
      } catch (_) {}
      return meta
    })

    const rich = await tryAIRich(denn)
    if (rich) {
      try {
        if (typeof rich.addText === 'function') {
          rich.addText(`*Daftar Plugin* (${rows.length})`)
        }
        if (typeof rich.addTable === 'function') {
          rich.addTable([
            ['Command', 'File', 'Kategori'],
            ...rows.map((r) => [r.command, r.file, r.category])
          ])
        } else if (typeof rich.addText === 'function') {
          rich.addText(
            rows
              .map((r) => `• ${r.command} → \`${r.file}\` [${r.category}]`)
              .join('\n')
          )
        }
        if (typeof rich.send === 'function') {
          return await rich.send(m.chat, { quoted: m, bypassDownload: true })
        }
      } catch (_) {}
    }

    const lines = rows.map(
      (r) => `• ${r.command}\n  \`${r.file}\` · ${r.category}`
    )
    const body =
      `*Daftar Plugin* (${rows.length})\n\n` +
      lines.join('\n') +
      `\n\nDetail: \`${prefix}gp nama-file\``

    // WhatsApp limit ~4096 — potong aman
    if (body.length > 3800) {
      const half = lines.slice(0, Math.ceil(lines.length / 2)).join('\n')
      await denn.sendMessage(
        m.chat,
        {
          text:
            `*Daftar Plugin* (${rows.length}) — 1/2\n\n` +
            half +
            `\n\n\`${prefix}gp nama\` untuk source`
        },
        { quoted: m }
      )
      return denn.sendMessage(
        m.chat,
        {
          text:
            `*Daftar Plugin* — 2/2\n\n` +
            lines.slice(Math.ceil(lines.length / 2)).join('\n')
        },
        { quoted: m }
      )
    }

    return denn.sendMessage(m.chat, { text: body }, { quoted: m })
  }
}
