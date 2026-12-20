import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const JADIBOT_PLUGIN_DIR = path.join(__dirname, '..', 'plugins', 'jadibot')

const plugins = new Map()

const BODY_TYPES = [
  'conversation',
  'extendedTextMessage',
  'imageMessage',
  'videoMessage',
  'documentMessage',
  'buttonsResponseMessage',
  'templateButtonReplyMessage',
  'listResponseMessage',
  'interactiveResponseMessage'
]

async function loadJadibotPlugins() {
  if (!fs.existsSync(JADIBOT_PLUGIN_DIR)) {
    fs.mkdirSync(JADIBOT_PLUGIN_DIR, { recursive: true })
    return
  }
  const files = fs.readdirSync(JADIBOT_PLUGIN_DIR, { withFileTypes: true })
  for (const file of files) {
    if (file.isDirectory() || !file.name.endsWith('.js') || file.name.startsWith('_')) continue
    const fullPath = path.join(JADIBOT_PLUGIN_DIR, file.name)
    try {
      const pluginUrl = pathToFileURL(fullPath).href + `?update=${Date.now()}`
      const mod = await import(pluginUrl)
      const plugin = mod.default
      if (plugin && plugin.command) {
        const cmds = Array.isArray(plugin.command) ? plugin.command : [plugin.command]
        for (const cmd of cmds) {
          if (typeof cmd === 'string' && cmd.trim()) {
            plugins.set(cmd.toLowerCase().trim(), plugin)
          }
        }
      }
    } catch (err) {
      console.error(`[Jadibot Plugin] Gagal load ${file.name}:`, err.message)
    }
  }
  console.log(`[Jadibot] ${plugins.size} command loaded`)
}

export const jadibotPluginsReady = loadJadibotPlugins()

function unwrapMessage(msg) {
  if (!msg || typeof msg !== 'object') return msg
  const wrap = [
    'ephemeralMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'documentWithCaptionMessage',
    'templateMessage'
  ]
  for (const w of wrap) {
    if (msg[w]?.message) return unwrapMessage(msg[w].message)
  }
  return msg
}

function extractBody(msg, type) {
  if (!msg) return ''
  switch (type) {
    case 'conversation':
      return msg.conversation || ''
    case 'extendedTextMessage':
      return msg.extendedTextMessage?.text || ''
    case 'imageMessage':
      return msg.imageMessage?.caption || ''
    case 'videoMessage':
      return msg.videoMessage?.caption || ''
    case 'documentMessage':
      return msg.documentMessage?.caption || ''
    case 'buttonsResponseMessage':
      return (
        msg.buttonsResponseMessage?.selectedButtonId ||
        msg.buttonsResponseMessage?.selectedDisplayText ||
        ''
      )
    case 'templateButtonReplyMessage':
      return (
        msg.templateButtonReplyMessage?.selectedId ||
        msg.templateButtonReplyMessage?.selectedDisplayText ||
        ''
      )
    case 'listResponseMessage':
      return (
        msg.listResponseMessage?.singleSelectReply?.selectedRowId ||
        msg.listResponseMessage?.title ||
        ''
      )
    case 'interactiveResponseMessage': {
      try {
        const raw = msg.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
        if (raw) {
          const j = JSON.parse(raw)
          return j?.id || j?.selectedId || j?.title || ''
        }
      } catch (_) {}
      return ''
    }
    default:
      return ''
  }
}

export const jadibotHandler = async (sock, m) => {
  try {
    if (!m?.message) return

    m.message = unwrapMessage(m.message)

    const keys = Object.keys(m.message || {}).filter(
      (k) => k !== 'senderKeyDistributionMessage' && k !== 'messageContextInfo' && k !== 'messageSecret'
    )
    if (!keys.length) return

    let type = BODY_TYPES.find((t) => keys.includes(t)) || keys[0]
    m.mtype = type

    const chatJid = m.key.remoteJid || ''
    if (!chatJid || chatJid === 'status@broadcast' || chatJid.endsWith('@newsletter')) return

    m.chat = chatJid
    m.isGroup = chatJid.endsWith('@g.us')
    m.sender = m.isGroup
      ? m.key.participant || m.key.participantAlt || m.participant || chatJid
      : m.key.remoteJidAlt || m.key.participantAlt || chatJid
    m.fromMe = Boolean(m.key.fromMe)
    m.pushName = m.pushName || 'User'

    const content = m.message[type]
    m.msg = content
    const contextInfo = content?.contextInfo || {}
    m.mentionedJid = contextInfo.mentionedJid || []

    if (contextInfo?.quotedMessage) {
      const quotedMsg = unwrapMessage(contextInfo.quotedMessage)
      const quotedType = Object.keys(quotedMsg || {})[0]
      m.quoted = {
        key: {
          remoteJid: m.chat,
          fromMe: false,
          id: contextInfo.stanzaId,
          participant: contextInfo.participant
        },
        message: quotedMsg,
        mtype: quotedType,
        msg: quotedMsg?.[quotedType],
        sender: contextInfo.participant
      }
      m.quoted.text =
        typeof m.quoted.msg === 'string'
          ? m.quoted.msg
          : m.quoted.msg?.text || m.quoted.msg?.caption || ''
    }

    m.reply = async (text, options = {}) => {
      const textStr = String(text ?? '').trim()
      if (!textStr && !options.image && !options.video && !options.document && !options.audio) return
      const payload = { ...options }
      if (textStr && !payload.text && !payload.caption) payload.text = textStr
      try {
        return await sock.sendMessage(m.chat, payload, { quoted: m })
      } catch (_) {
        try {
          return await sock.sendMessage(m.chat, payload)
        } catch (_) {}
      }
    }

    let body = extractBody(m.message, type)
    if (!body || typeof body !== 'string') return
    body = body.trim()
    if (!body) return

    const prefixMatch = body.match(/^[^a-zA-Z0-9\s]+/)
    if (!prefixMatch) return

    const prefix = prefixMatch[0]
    const args = body.slice(prefix.length).trim().split(/\s+/)
    const command = (args.shift() || '').toLowerCase()
    if (!command) return

    const plugin = plugins.get(command)
    if (!plugin) return

    const execFn = plugin.execute || plugin.run || plugin.handler
    if (typeof execFn !== 'function') return

    await execFn(sock, m, {
      args,
      text: args.join(' '),
      prefix,
      command,
      isOwner: true,
      isJadibot: true,
      isPremium: true,
      plugins
    })
  } catch (err) {
    if (!err?.message?.includes('Bad MAC')) {
      console.error('[Jadibot Handler]', err?.message || err)
    }
  }
}

export default jadibotHandler
