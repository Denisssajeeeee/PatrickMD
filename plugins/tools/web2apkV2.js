import axios from 'axios'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const T_API = 180000

function extractDownloadUrl(json) {
  if (!json) return null
  const candidates = [
    json.url,
    json.download,
    json.download_url,
    json.result && json.result.url,
    json.result && json.result.download,
    json.data && json.data.url,
    json.data && json.data.download,
    typeof json.result === 'string' ? json.result : null,
    typeof json.data === 'string' ? json.data : null
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && /^https?:\/\//i.test(c)) return c
  }
  return null
}

export default {
  command: ['web2apk', 'buatapk'],
  category: 'tools',
  premium: true,
  execute: async (denn, m, { prefix, command, text }) => {
    const input = (text || '').trim()

    if (!input) {
      return sendFakeQuoted(denn, m,
        `📱 *WEB TO APK*\n\nMengubah website menjadi aplikasi Android (APK).\n\n📌 *Cara pakai:*\n\`${prefix}${command} <url> | <nama_aplikasi>\`\n\n📝 *Contoh:*\n\`${prefix}${command} google.com | Google App\`\n\`${prefix}${command} patrickmd.vercel.app | Patrick MD\``,
        { title: 'Web to APK', body: 'Ubah website jadi APK' }
      )
    }

    let url = ''
    let appName = ''

    if (input.includes('|')) {
      const parts = input.split('|').map(s => s.trim())
      url = parts[0]
      appName = parts[1] || 'Patrick App'
    } else {
      const parts = input.split(' ')
      url = parts[0]
      appName = parts.slice(1).join(' ') || 'Patrick App'
    }

    if (!/^https?:\/\//i.test(url)) {
      url = 'https://' + url
    }

    try {
      new URL(url)
    } catch {
      return sendFakeQuoted(denn, m, '❌ URL tidak valid. Pastikan format URL benar (contoh: google.com).', {
        title: 'Web to APK', body: 'URL Salah'
      })
    }

    await sendFakeQuoted(denn, m, `⏳ Sedang membangun APK untuk *${appName}*...\n\n_Proses ini bisa memakan waktu 1-3 menit. Mohon tunggu._`, {
      title: 'Web to APK', body: 'Sedang di-build'
    })

    try {
      const res = await axios.get('https://apiii-xrina.my.id/tools/web2apk-v1', {
        params: {
          url: url,
          appName: appName
        },
        timeout: T_API,
        headers: {
          'User-Agent': UA,
          'Accept': 'application/json, application/vnd.android.package-archive, */*'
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
        
        const downloadUrl = extractDownloadUrl(json)
        if (!downloadUrl) {
          throw new Error('Link download APK tidak ditemukan di response')
        }

        await sendFakeQuoted(denn, m, `✅ *Berhasil Membangun APK!*\n\n📱 *Nama:* ${appName}\n🌐 *URL:* ${url}\n\n🔗 *Link Download:*\n${downloadUrl}`, {
          title: 'Web to APK', body: 'Build Sukses'
        })
        
      } else if (contentType.includes('apk') || contentType.includes('octet-stream') || contentType.includes('zip')) {
        if (raw.length < 100) {
          throw new Error('File APK yang diterima tidak valid (terlalu kecil)')
        }
        
        await denn.sendMessage(m.chat, {
          document: raw,
          mimetype: 'application/vnd.android.package-archive',
          fileName: `${appName.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.apk`,
          caption: `✅ *Berhasil Membangun APK!*\n\n📱 *Nama:* ${appName}\n🌐 *URL:* ${url}`
        }, { quoted: m })
        
      } else {
        throw new Error('Format file tidak dikenali dari server')
      }

    } catch (err) {
      const msg = (err && err.message) ? err.message : 'Unknown error'
      await sendFakeQuoted(denn, m, '❌ Gagal membuat APK\n\n_' + msg + '_', {
        title: 'Web to APK', body: 'Terjadi kesalahan'
      })
    }
  }
}