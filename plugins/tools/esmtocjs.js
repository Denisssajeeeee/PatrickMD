import { sendFakeQuoted } from '../../lib/fakequoted.js'

function extractCode(text, quoted) {
  let raw = (quoted ? quoted.text : text) || ''
  raw = raw.trim()
  const match = raw.match(/```(?:javascript|js)?\n([\s\S]*?)```/)
  if (match) return match[1].trim()
  return raw
}

function convertEsmToCjs(code) {
  let result = code

  result = result.replace(/import\s+\*\s+as\s+([\w$]+)\s+from\s+['"`]([^'"`]+)['"`]/g, "const $1 = require('$2')")
  result = result.replace(/import\s+\{([^}]+)\}\s+from\s+['"`]([^'"`]+)['"`]/g, "const {$1} = require('$2')")
  result = result.replace(/import\s+([\w$]+)\s+from\s+['"`]([^'"`]+)['"`]/g, "const $1 = require('$2')")

  result = result.replace(/export\s+default\s+/g, 'module.exports = ')
  result = result.replace(/export\s+const\s+([\w$]+)\s*=\s*/g, 'exports.$1 = ')
  result = result.replace(/export\s+let\s+([\w$]+)\s*=\s*/g, 'exports.$1 = ')
  result = result.replace(/export\s+var\s+([\w$]+)\s*=\s*/g, 'exports.$1 = ')
  result = result.replace(/export\s+function\s+([\w$]+)/g, 'exports.$1 = function $1')
  result = result.replace(/export\s+class\s+([\w$]+)/g, 'exports.$1 = class $1')

  return result
}

export default {
  command: ['esmtocjs', 'esm2cjs'],
  category: 'tools',
  execute: async (denn, m, { prefix, command, text }) => {
    const code = extractCode(text, m.quoted)

    if (!code || code.length < 5) {
      return sendFakeQuoted(denn, m,
        `🔄 *ESM TO CJS CONVERTER*\n\nKonversi kode ES Modules (import) ke CommonJS (require).\n\n📌 *Cara pakai:*\n1. Reply pesan yang berisi kode ESM.\n2. Atau ketik: \`${prefix}${command} <kode>\`\n\n📝 *Contoh:*\n\`${prefix}${command} import fs from 'fs'\``,
        { title: 'ESM to CJS', body: 'Konversi kode ke CJS' }
      )
    }

    try {
      const converted = convertEsmToCjs(code)

      if (converted.length > 3000) {
        const buffer = Buffer.from(converted, 'utf-8')
        await denn.sendMessage(m.chat, {
          document: buffer,
          mimetype: 'application/javascript',
          fileName: `converted_${Date.now()}.js`,
          caption: '✅ *Berhasil dikonversi ke CJS*'
        }, { quoted: m })
      } else {
        await m.reply(`✅ *Berhasil dikonversi ke CJS:*\n\n\`\`\`javascript\n${converted}\n\`\`\``)
      }

    } catch (err) {
      await sendFakeQuoted(denn, m, '❌ Gagal mengonversi kode\n\n_' + err.message + '_', {
        title: 'ESM to CJS',
        body: 'Terjadi kesalahan'
      })
    }
  }
}