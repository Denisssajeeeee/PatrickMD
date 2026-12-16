import axios from 'axios'
import { parsePhoneNumber } from 'libphonenumber-js'

const OWNER_JID = `${global.owner}@s.whatsapp.net`

async function getPlatform(jid) {
  try {
    const res = await axios.get(`https://apiii-xrina.my.id/tools/device-info?jid=${encodeURIComponent(jid)}`, { timeout: 5000 })
    if (res.data && res.data.data) {
      return `${res.data.data.platform || 'Unknown'} (${res.data.data.device || 'Unknown'})`
    }
  } catch (_) {}
  return 'Tidak terdeteksi'
}

export async function onCall(denn, calls) {
  for (const call of calls) {
    if (call.status !== 'offer' && call.status !== 'ringing') continue
    if (call.isGroup) continue

    const callerJid = call.from
    const phoneNumber = callerJid.split('@')[0]
    
    let country = 'Tidak diketahui'
    let region = 'Tidak diketahui'
    let timezone = 'Tidak diketahui'
    let city = 'Tidak diketahui'
    let formattedNumber = phoneNumber

    try {
      const parsed = parsePhoneNumber(`+${phoneNumber}`)
      if (parsed) {
        country = parsed.country || 'Tidak diketahui'
        formattedNumber = parsed.formatInternational()
        region = parsed.countryCallingCode ? `+${parsed.countryCallingCode}` : '-'
        
        const timezones = parsed.getTimezones() || []
        timezone = timezones.length > 0 ? timezones[0] : 'Tidak diketahui'
        
        try {
          const geo = await parsed.getGeolocation()
          city = geo?.city || 'Tidak diketahui'
        } catch (_) {}
      }
    } catch (_) {}

    const platform = await getPlatform(callerJid)
    const type = call.isVideo ? 'Video Call' : 'Voice Call'
    const status = call.status === 'offer' ? 'Panggilan Masuk' : 'Panggilan Keluar'

    const report = `📞 *INFORMASI PANGGILAN*\n\n` +
      `📱 *Nomor:* ${formattedNumber}\n` +
      `🌍 *Negara:* ${country}\n` +
      `🗺️ *Wilayah:* ${region}\n` +
      `🕒 *Zona Waktu:* ${timezone}\n` +
      `🏙️ *Kota:* ${city}\n` +
      `💻 *Platform:* ${platform}\n` +
      `📞 *Tipe:* ${type}\n` +
      `📊 *Status:* ${status}\n` +
      `🆔 *JID:* ${callerJid}\n` +
      `⏰ *Waktu:* ${new Date().toLocaleString('id-ID')}`

    try {
      await denn.sendMessage(OWNER_JID, { text: report })
    } catch (e) {
      console.error('[CallNotifier] Gagal mengirim laporan ke owner:', e.message)
    }
  }
}