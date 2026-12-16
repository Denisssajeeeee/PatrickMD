import axios from 'axios'
import { sendFakeQuoted } from '../../lib/fakequoted.js'
const T_API = 30000
const XRINA_BASE = 'https://apiii-xrina.my.id/ai/claude-ai'

const CLAUDE_PERSONA = `You are Claude, an AI assistant created by Anthropic to be helpful, harmless, and honest. Answer in the same language as the user (default: Indonesian). Be concise, accurate, and friendly.`

async function askXrina(prompt, useProxy = false) {
  try {
    let targetUrl = XRINA_BASE
    if (useProxy) {
      targetUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(`${XRINA_BASE}?prompt=${encodeURIComponent(prompt)}`)}`
    } else {
      targetUrl = `${XRINA_BASE}?prompt=${encodeURIComponent(prompt)}`
    }

    const res = await axios.get(targetUrl, {
      timeout: 20000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9,id;q=0.8'
      },
      validateStatus: () => true
    })

    let json = res.data
    if (typeof json === 'string') {
      try { json = JSON.parse(json) } catch (_) {}
    }

    if (res.status === 200 && json?.data?.response) {
      return {
        ok: true,
        source: useProxy ? 'xrina (via proxy)' : 'xrina',
        model: json.data.model || 'Claude',
        answer: String(json.data.response).trim()
      }
    }
    
    return { ok: false, status: res.status }
  } catch (err) {
    return { ok: false, error: err.message }
  }
}

async function askPollinations(prompt) {
  try {
    const res = await axios.post('https://text.pollinations.ai/openai', {
      model: 'openai',
      messages: [
        { role: 'system', content: CLAUDE_PERSONA },
        { role: 'user', content: prompt }
      ],
      referrer: 'PatrickMD'
    }, {
      timeout: T_API,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      },
      validateStatus: () => true
    })

    const content = res.data?.choices?.[0]?.message?.content
    if (res.status === 200 && content) {
      return {
        ok: true,
        source: 'pollinations',
        model: 'GPT-4o (Claude Persona)',
        answer: String(content).trim()
      }
    }
    return { ok: false, status: res.status }
  } catch (err) {
    return { ok: false, error: err.message }
  }
}

export default {
  command: ['claude', 'claudeai', 'tanyaclaude'],
  category: 'ai',
  premium: true,
  execute: async (denn, m, { prefix, command, text }) => {
    const prompt = (text || '').trim()

    if (!prompt) {
      return sendFakeQuoted(denn, m,
        `🤖 *CLAUDE AI*\n\nTanyakan apa saja.\n\n📌 *Cara pakai:*\n\`${prefix}${command} <pertanyaan>\`\n\n📝 *Contoh:*\n\`${prefix}${command} siapa kamu\``,
        { title: 'Claude AI', body: 'Tanya apa saja' }
      )
    }

    await sendFakeQuoted(denn, m, `⏳ Sedang berpikir...`, {
      title: 'Claude AI',
      body: 'Memproses pertanyaan'
    })

    let result = await askXrina(prompt, false)
    
    if (!result.ok) {
      result = await askXrina(prompt, true)
    }

    if (!result.ok) {
      result = await askPollinations(prompt)
    }

    if (!result.ok) {
      const detail = result.error || `HTTP ${result.status || '?'}`
      return sendFakeQuoted(denn, m, '❌ Gagal menghubungi AI\n\n_' + detail + '_', {
        title: 'AI Error',
        body: 'Semua endpoint gagal'
      })
    }

    await sendFakeQuoted(denn, m, result.answer, {
      title: result.model,
      body: `Sumber: ${result.source}`
    })
  }
}