/* * Name : Fake Free Fire Lobby
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios'
import { jereBaseUrl, jereApiKey } from '../../settings.js'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const T_API = 60000

function extractImageUrl(json) {
  if (!json) return null
  const candidates = [
    json.url,
    json.image,
    json.result && json.result.url,
    json.result && json.result.image,
    json.data && json.data.url,
    json.data && json.data.image,
    json.data && json.data.image_url,
    typeof json.result === 'string' ? json.result : null,
    typeof json.data === 'string' ? json.data : null
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && /^https?:\/\//i.test(c)) return c
  }
  return null
}

export default {
  command: ['fakeffsolo', 'fakelobbyff',],
  category: 'maker',
  execute: async (denn, m, { prefix, command, text }) => {
    const nama = (text || '').trim()

    if (!nama) {
      return sendFakeQuoted(denn, m,
        `🎮 *FAKE FREE FIRE LOBBY*\n\nBuat gambar lobby Free Fire palsu dengan namamu.\n\n📌 *Cara pakai:*\n\`${prefix}${command} <nama>\`\n\n📝 *Contoh:*\n\`${prefix}${command} Denn\`\n\`${prefix}${command} PatrickStar\``,
        { title: 'Fake FF Lobby', body: 'Masukkan nama untuk lobby' }
      )
    }

    if (nama.length > 20) {
      return sendFakeQuoted(denn, m, '❌ Nama terlalu panjang. Maksimal 20 karakter.', {
        title: 'Fake FF Lobby', body: 'Nama terlalu panjang'
      })
    }

    await sendFakeQuoted(denn, m, `⏳ Membuat lobby Free Fire untuk *${nama}*...`, {
      title: 'Fake FF Lobby', body: 'Sedang memproses'
    })

    try {
      const url = `${jereBaseUrl}/api/maker/fakelobbyff?apikey=${jereApiKey}&nama=${encodeURIComponent(nama)}`

      const res = await axios.get(url, {
        timeout: T_API,
        headers: {
          'User-Agent': UA,
          'Accept': 'application/json, image/*, */*'
        },
        responseType: 'arraybuffer',
        validateStatus: () => true
      })

      if (res.status !== 200) {
        let errText = ''
        try {
          const j = JSON.parse(Buffer.from(res.data).toString('utf-8'))
          errText = j.message || j.error || j.msg || JSON.stringify(j).slice(0, 200)
        } catch (_) {
          errText = Buffer.from(res.data).toString('utf-8').slice(0, 200)
        }
        throw new Error('HTTP ' + res.status + ' → ' + (errText || '(body kosong)'))
      }

      const contentType = String(res.headers['content-type'] || '').toLowerCase()
      const raw = Buffer.from(res.data)

      if (contentType.includes('application/json')) {
        const json = JSON.parse(raw.toString('utf-8'))
        if (json && json.status === false) {
          throw new Error(json.message || json.error || 'API mengembalikan status gagal')
        }
        const imgUrl = extractImageUrl(json)
        if (!imgUrl) {
          throw new Error('URL gambar tidak ditemukan di respons API')
        }
        await denn.sendMessage(m.chat, {
          image: { url: imgUrl },
          caption: `✅ *Fake FF Lobby berhasil dibuat!*\n\n🎮 Nama: *${nama}*`
        }, { quoted: m })
      } else if (contentType.includes('image')) {
        if (raw.length < 100) {
          throw new Error('Buffer gambar terlalu kecil (' + raw.length + ' byte)')
        }
        await denn.sendMessage(m.chat, {
          image: raw,
          caption: `✅ *Fake FF Lobby berhasil dibuat!*\n\n🎮 Nama: *${nama}*`
        }, { quoted: m })
      } else {
        throw new Error('Content-type tidak dikenali: ' + contentType)
      }

      await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})

    } catch (err) {
      await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
      await sendFakeQuoted(denn, m,
        '❌ Gagal membuat Fake FF Lobby\n\n_' + err.message + '_',
        { title: 'Fake FF Lobby', body: 'Error' }
      )
    }
  }
}