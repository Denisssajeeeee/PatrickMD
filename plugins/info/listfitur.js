import { sendFakeQuoted } from '../../lib/fakequoted.js'

export default {
  command: ['listfitur', 'listcmd'],
  category: 'info',
  execute: async (denn, m, { prefix, text }) => {
    const cats = {}
    global.plugins?.forEach((p) => {
      if (!p?.command || p.category === 'hidden') return
      const c = (p.category || 'other').toLowerCase()
      if (!cats[c]) cats[c] = []
      const cmd = Array.isArray(p.command) ? p.command[0] : p.command
      if (!cmd) return
      let mark = ''
      if (p.limit) mark += ' Ⓛ'
      if (p.premium) mark += ' Ⓟ'
      cats[c].push({ cmd, mark })
    })

    const q = (text || '').trim().toLowerCase()
    if (q && cats[q]) {
      const list = cats[q]
        .sort((a, b) => a.cmd.localeCompare(b.cmd))
        .map((x) => `  ◃ ${prefix}${x.cmd}${x.mark}`)
        .join('\n')
      return sendFakeQuoted(denn, m,
`【 ${q.toUpperCase()} 】

${list}

┌─ Keterangan ─┐
│ Ⓛ = Limit
│ Ⓟ = Premium
└──────────────`,
        { title: `List ${q}`, body: `${cats[q].length} fitur` })
    }

    let out = '┌─ Daftar Kategori ─┐\n'
    for (const [c, cmds] of Object.entries(cats).sort()) {
      out += `│ ${c.padEnd(12)} : ${cmds.length}\n`
    }
    out += `└───────────────────\n\nKetik ${prefix}listfitur <kategori>\nContoh: ${prefix}listfitur ai`
    await sendFakeQuoted(denn, m, out, { title: 'List Fitur', body: 'Kategori' })
  }
}
