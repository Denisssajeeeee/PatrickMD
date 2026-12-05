
import { sendFakeQuoted } from '../../lib/fakequoted.js'

function extractCode(text, quoted) {
  let raw = (quoted ? quoted.text : text) || ''
  raw = raw.trim()
  const match = raw.match(/```(?:javascript|js)?\n([\s\S]*?)```/)
  if (match) return match[1].trim()
  return raw
}

function convertCjsToEsm(code) {
  let result = code

  result = result.replace(/(?:const|let|var)\s+([\w\s{},]+)\s*=\s*require\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g, (match, p1, p2) => {
    const cleanP1 = p1.trim()
    if (cleanP1.startsWith('{')) {
      return `import ${cleanP1} from '${p2}'`
    }
    return `import ${cleanP1} from '${p2}'`
  })

  result = result.replace(/module\.exports\s*=\s*/g, 'export default ')
  result = result.replace(/exports\.([\w$]+)\s*=\s*/g, 'export const $1 = ')
  result = result.replace(/module\.exports\.([\w$]+)\s*=\s*/g, 'export const $1 = ')

  return result
}

export default {
  command: ['cjstoesm', 'cjs2esm'],
  category: 'tools',
  execute: async (denn, m, { prefix, command, text }) => {
    const code = extractCode(text, m.quoted)

    if (!code || code.length < 5) {
      return sendFakeQuoted(denn, m,
        `🔄 *CJS TO ESM CONVERTER*\n\nKonversi kode CommonJS (require) ke ES Modules (import).\n\n📌 *Cara pakai:*\n1. Reply pesan yang berisi kode CJS.\n2. Atau ketik: \`${prefix}${command} <kode>\`\n\n📝 *Contoh:*\n\`${prefix}${command} const fs = require('fs')\``,
        { title: 'CJS to ESM', body: 'Konversi kode ke ESM' }
      )
    }

    try {
      const converted = convertCjsToEsm(code)

      if (converted.length > 3000) {
        const buffer = Buffer.from(converted, 'utf-8')
        await denn.sendMessage(m.chat, {
          document: buffer,
          mimetype: 'application/javascript',
          fileName: `converted_${Date.now()}.js`,
          caption: '✅ *Berhasil dikonversi ke ESM*'
        }, { quoted: m })
      } else {
        await m.reply(`✅ *Berhasil dikonversi ke ESM:*\n\n\`\`\`javascript\n${converted}\n\`\`\``)
      }

    } catch (err) {
      await sendFakeQuoted(denn, m, '❌ Gagal mengonversi kode\n\n_' + err.message + '_', {
        title: 'CJS to ESM',
        body: 'Terjadi kesalahan'
      })
    }
  }
}