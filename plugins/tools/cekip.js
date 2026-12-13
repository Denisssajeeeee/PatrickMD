import axios from 'axios'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const T_API = 15000

async function queryIpApi(target) {
  try {
    const res = await axios.get(`http://ip-api.com/json/${encodeURIComponent(target)}`, {
      params: { fields: 'status,message,country,countryCode,region,regionName,city,zip,lat,lon,timezone,isp,org,as,query' },
      timeout: T_API,
      headers: { 'User-Agent': UA },
      validateStatus: () => true
    })
    const d = res.data
    if (res.status === 200 && d && d.status === 'success') {
      return { ok: true, source: 'ip-api.com', data: d }
    }
    return { ok: false }
  } catch {
    return { ok: false }
  }
}

async function queryIpWhois(target) {
  try {
    const res = await axios.get(`https://ipwhois.app/json/${encodeURIComponent(target)}`, {
      timeout: T_API,
      headers: { 'User-Agent': UA, 'Accept': 'application/json' },
      validateStatus: () => true
    })
    const d = res.data
    if (res.status === 200 && d && d.success !== false && d.ip) {
      return { ok: true, source: 'ipwhois.app', data: d }
    }
    return { ok: false }
  } catch {
    return { ok: false }
  }
}

function buildCaption(ip, data, source) {
  const lines = []
  lines.push(`🌐 *IP / DOMAIN CHECK*`)
  lines.push('')
  lines.push(`🎯 *Target:* ${ip}`)
  lines.push(`📡 *Sumber:* ${source}`)
  lines.push('')

  if (source === 'ip-api.com') {
    if (data.query) lines.push(`🖥️ *IP:* ${data.query}`)
    if (data.country) lines.push(`🌍 *Negara:* ${data.country} (${data.countryCode || '-'})`)
    if (data.regionName) lines.push(`🗺️ *Region:* ${data.regionName}${data.region ? ` [${data.region}]` : ''}`)
    if (data.city) lines.push(`🏙️ *Kota:* ${data.city}`)
    if (data.zip) lines.push(`📮 *Kode Pos:* ${data.zip}`)
    if (data.timezone) lines.push(`🕒 *Timezone:* ${data.timezone}`)
    if (data.isp) lines.push(`📶 *ISP:* ${data.isp}`)
    if (data.org) lines.push(`🏢 *Org:* ${data.org}`)
    if (data.as) lines.push(`🔗 *ASN:* ${data.as}`)
    if (data.lat != null && data.lon != null) lines.push(`📍 *Koordinat:* ${data.lat}, ${data.lon}`)
  } else {
    if (data.ip) lines.push(`🖥️ *IP:* ${data.ip}`)
    if (data.type) lines.push(`🔖 *Tipe:* ${data.type}`)
    if (data.country) lines.push(`🌍 *Negara:* ${data.country} (${data.country_code || '-'}) ${data.flag?.emoji || ''}`)
    if (data.region) lines.push(`🗺️ *Region:* ${data.region}${data.region_code ? ` [${data.region_code}]` : ''}`)
    if (data.city) lines.push(`🏙️ *Kota:* ${data.city}`)
    if (data.postal) lines.push(`📮 *Kode Pos:* ${data.postal}`)
    if (data.capital) lines.push(`🏛️ *Ibu Kota:* ${data.capital}`)
    if (data.calling_code) lines.push(`📞 *Kode Telepon:* +${data.calling_code}`)
    if (data.timezone?.id) lines.push(`🕒 *Timezone:* ${data.timezone.id} (${data.timezone.utc || '-'})`)
    if (data.connection?.isp) lines.push(`📶 *ISP:* ${data.connection.isp}`)
    if (data.connection?.org) lines.push(`🏢 *Org:* ${data.connection.org}`)
    if (data.connection?.asn) lines.push(`🔗 *ASN:* AS${data.connection.asn}`)
    if (data.connection?.domain) lines.push(`🌐 *Domain:* ${data.connection.domain}`)
    if (data.latitude != null && data.longitude != null) lines.push(`📍 *Koordinat:* ${data.latitude}, ${data.longitude}`)
    if (data.currency?.code) lines.push(`💱 *Mata Uang:* ${data.currency.code} (${data.currency.symbol || '-'})`)

    if (data.security) {
      const flags = []
      if (data.security.proxy) flags.push('Proxy')
      if (data.security.vpn) flags.push('VPN')
      if (data.security.tor) flags.push('Tor')
      if (data.security.hosting) flags.push('Hosting')
      if (flags.length > 0) {
        lines.push('')
        lines.push(`🛡️ *Keamanan:* ${flags.join(', ')}`)
      }
    }
  }

  return lines.join('\n')
}

export default {
  command: ['cekip', 'ipcheck', 'checkip', 'cekipdomain'],
  category: 'tools',
  execute: async (denn, m, { prefix, command, text }) => {
    const target = (text || '').trim().split(/\s+/)[0]

    if (!target) {
      return sendFakeQuoted(denn, m,
        `🌐 *CEK IP / DOMAIN*\n\nMelihat informasi lengkap tentang IP atau domain.\n\n📌 *Cara pakai:*\n\`${prefix}${command} <ip/domain>\`\n\n📝 *Contoh:*\n\`${prefix}${command} 8.8.8.8\`\n\`${prefix}${command} google.com\`\n\`${prefix}${command} github.com\``,
        { title: 'Cek IP', body: 'Cek informasi IP/Domain' }
      )
    }

    if (!/^[\w.-]+$/.test(target)) {
      return sendFakeQuoted(denn, m, '❌ Format target tidak valid. Gunakan IP (mis. `8.8.8.8`) atau domain (mis. `google.com`).', {
        title: 'Cek IP', body: 'Format salah'
      })
    }

    await sendFakeQuoted(denn, m, `⏳ Mengecek *${target}*...`, {
      title: 'Cek IP', body: 'Sedang memproses'
    })

    let result = await queryIpApi(target)
    if (!result.ok) {
      result = await queryIpWhois(target)
    }

    if (!result.ok) {
      return sendFakeQuoted(denn, m, '❌ Gagal mengecek IP/domain. Coba lagi nanti atau pastikan target valid.', {
        title: 'Cek IP', body: 'Gagal'
      })
    }

    const caption = buildCaption(target, result.data, result.source)

    await sendFakeQuoted(denn, m, caption, {
      title: 'IP Lookup',
      body: `Hasil untuk ${target}`
    })
  }
}