import { spawn } from 'child_process'
import path from 'path'
import fs from 'fs'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const SESSIONS_DIR = path.join(process.cwd(), 'sessions', 'jadibot')
const RUNNER = path.join(process.cwd(), 'lib', 'jadibot-runner.js')

if (!fs.existsSync(SESSIONS_DIR)) fs.mkdirSync(SESSIONS_DIR, { recursive: true })

async function toQrPng(data) {
  try {
    const QRCode = (await import('qrcode')).default
    return await QRCode.toBuffer(data, { type: 'png', width: 512, margin: 2 })
  } catch (e) {
    throw new Error('Modul qrcode belum terpasang. Jalankan: npm i qrcode | ' + (e.message || e))
  }
}

function listActive() {
  if (!fs.existsSync(SESSIONS_DIR)) return []
  const files = fs.readdirSync(SESSIONS_DIR).filter((f) => f.endsWith('.pid'))
  const active = []
  for (const f of files) {
    const id = f.replace(/\.pid$/, '')
    let pid = 0
    try {
      pid = parseInt(fs.readFileSync(path.join(SESSIONS_DIR, f), 'utf8').trim(), 10) || 0
    } catch (_) {}
    let alive = false
    if (pid > 0) {
      try {
        process.kill(pid, 0)
        alive = true
      } catch (_) {}
    }
    if (alive) active.push({ id, pid })
    else {
      try { fs.unlinkSync(path.join(SESSIONS_DIR, f)) } catch (_) {}
    }
  }
  return active
}

function killSession(id) {
  const pidFile = path.join(SESSIONS_DIR, `${id}.pid`)
  if (!fs.existsSync(pidFile)) return false
  try {
    const pid = parseInt(fs.readFileSync(pidFile, 'utf8').trim(), 10) || 0
    if (pid > 0) {
      try { process.kill(pid, 'SIGTERM') } catch (_) {}
      setTimeout(() => { try { process.kill(pid, 'SIGKILL') } catch (_) {} }, 3000)
    }
    try { fs.unlinkSync(pidFile) } catch (_) {}
    return true
  } catch {
    return false
  }
}

function hasStoredSession(sessionDir) {
  const credsFile = path.join(sessionDir, 'creds.json')
  if (!fs.existsSync(credsFile)) return false
  try {
    const creds = JSON.parse(fs.readFileSync(credsFile, 'utf8'))
    return Boolean(creds?.me?.id)
  } catch {
    return false
  }
}

function spawnRunner(sessionId, mode, number = '') {
  if (!fs.existsSync(RUNNER)) {
    throw new Error('Runner tidak ditemukan: ' + RUNNER)
  }
  const logFile = path.join(SESSIONS_DIR, `${sessionId}.log`)
  try { if (fs.existsSync(logFile)) fs.unlinkSync(logFile) } catch (_) {}
  const out = fs.openSync(logFile, 'a')
  const args = [RUNNER, sessionId, mode]
  if (number) args.push(number)
  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    stdio: ['ignore', out, out],
    detached: true,
    env: { ...process.env, IS_JADIBOT: '1' }
  })
  child.unref()
  return { child, logFile, pid: child.pid }
}

export default {
  command: ['jadibot', 'stopjadibot', 'listjadibot', 'deljadibot'],
  category: 'main',
  premium: true,
  help: ['jadibot 628xxx'],
  execute: async (denn, m, { prefix, command, text, isOwner }) => {
    try {
      if (!isOwner) {
        return sendFakeQuoted(
          denn,
          m,
          'Fitur khusus owner.\n\nPastikan nomor owner di settings.js benar (bukan placeholder 628xxx).',
          { title: 'JadiBot', body: 'Denied' }
        )
      }

      if (process.env.IS_JADIBOT === '1') {
        return sendFakeQuoted(denn, m, 'Tidak bisa dari dalam jadibot. Pakai bot utama.', {
          title: 'JadiBot',
          body: 'Anti-recursion'
        })
      }

      const cmd = String(command || '').toLowerCase()
      const p = prefix || '.'

      if (cmd === 'listjadibot') {
        const active = listActive()
        if (!active.length) {
          return sendFakeQuoted(denn, m, 'Belum ada jadibot aktif.', {
            title: 'List JadiBot',
            body: 'Kosong'
          })
        }
        const lines = active.map((a, i) => `${i + 1}. \`${a.id}\` — PID ${a.pid}`)
        return sendFakeQuoted(
          denn,
          m,
          `*JadiBot Aktif (${active.length})*\n\n${lines.join('\n')}`,
          { title: 'List JadiBot', body: `${active.length} aktif` }
        )
      }

      if (cmd === 'stopjadibot') {
        const id = (text || '').trim()
        if (!id) {
          return sendFakeQuoted(
            denn,
            m,
            `Format: \`${p}stopjadibot <session_id>\`\nCek: \`${p}listjadibot\``,
            { title: 'Stop JadiBot' }
          )
        }
        const ok = killSession(id)
        if (!ok) {
          return sendFakeQuoted(denn, m, `Session \`${id}\` tidak ditemukan / sudah mati.`, {
            title: 'Stop JadiBot'
          })
        }
        return sendFakeQuoted(
          denn,
          m,
          `Session \`${id}\` dihentikan.\nHapus total: \`${p}deljadibot ${id}\``,
          { title: 'Stop JadiBot', body: 'stopped' }
        )
      }

      if (cmd === 'deljadibot') {
        const id = (text || '').trim()
        if (!id) {
          return sendFakeQuoted(denn, m, `Format: \`${p}deljadibot <session_id>\``, {
            title: 'Del JadiBot'
          })
        }
        killSession(id)
        try { fs.rmSync(path.join(SESSIONS_DIR, id), { recursive: true, force: true }) } catch (_) {}
        for (const ext of ['.log', '.pid', '.status.json']) {
          try { fs.unlinkSync(path.join(SESSIONS_DIR, id + ext)) } catch (_) {}
        }
        return sendFakeQuoted(denn, m, `Session \`${id}\` dihapus total.`, { title: 'Del JadiBot' })
      }

      if (cmd !== 'jadibot') return

      if (!fs.existsSync(RUNNER)) {
        return sendFakeQuoted(
          denn,
          m,
          `File runner tidak ada:\n\`${RUNNER}\``,
          { title: 'JadiBot', body: 'missing runner' }
        )
      }

      const targetRaw = (text || '').trim()

      if (targetRaw) {
        const resetFlag = /\b(reset|hapus|delete|clear)\b/i.test(targetRaw)
        const number = targetRaw.replace(/\D/g, '')
        if (number.length < 10 || number.length > 15) {
          return sendFakeQuoted(
            denn,
            m,
            `Nomor tidak valid.\n\`${p}jadibot 628xxxxxxxxxx\`\n\`${p}jadibot 628xxx reset\``,
            { title: 'JadiBot' }
          )
        }

        const active = listActive().find((a) => a.id === number)
        if (active) {
          return sendFakeQuoted(
            denn,
            m,
            `Nomor \`${number}\` sudah aktif (PID ${active.pid}).\nStop: \`${p}stopjadibot ${number}\``,
            { title: 'JadiBot' }
          )
        }

        const sessionDir = path.join(SESSIONS_DIR, number)
        const logFile = path.join(SESSIONS_DIR, `${number}.log`)

        if (resetFlag) {
          try { fs.rmSync(sessionDir, { recursive: true, force: true }) } catch (_) {}
          try { if (fs.existsSync(logFile)) fs.unlinkSync(logFile) } catch (_) {}
          await sendFakeQuoted(
            denn,
            m,
            `Sesi lama dihapus.\nNomor: \`${number}\`\nMemulai pairing...`,
            { title: 'JadiBot', body: 'reset' }
          )
        }

        try {
          if (!resetFlag && hasStoredSession(sessionDir)) {
            await sendFakeQuoted(
              denn,
              m,
              `Menyambungkan ulang sesi \`${number}\`...\nJika gagal: \`${p}jadibot ${number} reset\``,
              { title: 'JadiBot', body: 'reconnect' }
            )
            spawnRunner(number, 'reconnect', number)
            watchLog(denn, m, number, logFile, 'reconnect', p)
          } else {
            await sendFakeQuoted(
              denn,
              m,
              `Request pairing code...\nNomor: \`${number}\``,
              { title: 'JadiBot', body: 'pairing' }
            )
            spawnRunner(number, 'pairing', number)
            watchLog(denn, m, number, logFile, 'pairing', p)
          }
        } catch (e) {
          return sendFakeQuoted(denn, m, String(e.message || e), {
            title: 'JadiBot',
            body: 'spawn error'
          })
        }
        return
      }

      const sessionId = `qr_${Date.now()}`
      const logFile = path.join(SESSIONS_DIR, `${sessionId}.log`)
      try {
        await sendFakeQuoted(denn, m, `Menyiapkan QR code...\nSession: \`${sessionId}\``, {
          title: 'JadiBot',
          body: 'qr'
        })
        spawnRunner(sessionId, 'qr')
        watchLog(denn, m, sessionId, logFile, 'qr', p)
      } catch (e) {
        return sendFakeQuoted(denn, m, String(e.message || e), {
          title: 'JadiBot',
          body: 'spawn error'
        })
      }
    } catch (err) {
      try {
        await sendFakeQuoted(denn, m, `Error jadibot: ${err?.message || err}`, {
          title: 'JadiBot',
          body: 'error'
        })
      } catch (_) {
        try { await m.reply(`Error jadibot: ${err?.message || err}`) } catch (_) {}
      }
    }
  }
}

function watchLog(denn, m, sessionId, logFile, mode, prefix) {
  let qrSent = false
  let pairingSent = false
  let connectedSent = false
  let errorSent = false
  const start = Date.now()
  const MAX_WAIT = 120000

  const interval = setInterval(async () => {
    if (Date.now() - start > MAX_WAIT) {
      clearInterval(interval)
      if (!connectedSent) {
        await sendFakeQuoted(
          denn,
          m,
          `Timeout: \`${sessionId}\` tidak connect dalam 2 menit.\nCek: sessions/jadibot/${sessionId}.log`,
          { title: 'JadiBot', body: 'timeout' }
        ).catch(() => {})
      }
      return
    }

    if (!fs.existsSync(logFile)) return
    let content = ''
    try { content = fs.readFileSync(logFile, 'utf8') } catch { return }

    if (!qrSent && (mode === 'qr' || mode === 'reconnect')) {
      const match = content.match(/QR:([^\n]+)/)
      if (match) {
        qrSent = true
        try {
          const qrBuf = await toQrPng(match[1].trim())
          await denn.sendMessage(
            m.chat,
            {
              image: qrBuf,
              caption: `*SCAN QR*\n\nWA → Perangkat Tertaut → Tautkan Perangkat\n\nSession: \`${sessionId}\``,
              mentions: m.sender ? [m.sender] : undefined
            },
            { quoted: m }
          )
        } catch (e) {
          await sendFakeQuoted(
            denn,
            m,
            `QR siap, gagal jadi gambar:\n${e.message}`,
            { title: 'JadiBot' }
          ).catch(() => {})
        }
      }
    }

    if (!pairingSent && mode === 'pairing') {
      const match = content.match(/PAIRING_CODE:([A-Z0-9-]+)/i)
      if (match) {
        pairingSent = true
        await sendFakeQuoted(
          denn,
          m,
          `*KODE PAIRING*\n\n\`${match[1].trim()}\`\n\nWA → Perangkat Tertaut → nomor telepon\n\nSession: \`${sessionId}\``,
          { title: 'JadiBot Pairing', body: match[1] }
        ).catch(() => {})
      }
    }

    if (!connectedSent) {
      const match = content.match(/CONNECTED:([0-9]+)/)
      if (match) {
        connectedSent = true
        clearInterval(interval)
        await sendFakeQuoted(
          denn,
          m,
          `*JADIBOT AKTIF*\n\nNomor: \`${match[1]}\`\nSession: \`${sessionId}\`\n\nStop: \`${prefix}stopjadibot ${sessionId}\``,
          { title: 'JadiBot Aktif', body: match[1] }
        ).catch(() => {})
      }
    }

    if (!errorSent) {
      const match = content.match(/(LOGGED_OUT|TIMEOUT_CONNECT|START_ERR:[^\n]+|NOT_REGISTERED|PAIRING_ERROR:[^\n]+)/)
      if (match) {
        errorSent = true
        clearInterval(interval)
        const extra = match[1] === 'NOT_REGISTERED' ? `\n\nCoba: \`${prefix}jadibot ${sessionId} reset\`` : ''
        await sendFakeQuoted(denn, m, `JadiBot gagal\n\n${match[1]}${extra}`, {
          title: 'JadiBot',
          body: 'error'
        }).catch(() => {})
      }
    }
  }, 2000)

  setTimeout(() => clearInterval(interval), MAX_WAIT + 5000)
}
