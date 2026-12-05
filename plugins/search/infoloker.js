/* * Name : Info Loker 19jt
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/
import axios from 'axios'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

const KALIBRR_API = 'https://www.kalibrr.com/kjs/job_board/search'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const T_API = 30000

function stripHtml(html) {
  if (!html) return ''
  return String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function truncate(str, max = 180) {
  if (!str) return ''
  const clean = String(str).trim()
  return clean.length > max ? clean.slice(0, max) + '...' : clean
}

function formatLocation(job) {
  const addr = job.google_location?.address_components
  const parts = []
  if (addr?.city) parts.push(addr.city)
  if (addr?.region) parts.push(addr.region)
  if (addr?.country) parts.push(addr.country)
  if (job.is_work_from_home) parts.push('Remote')
  return parts.length > 0 ? parts.join(', ') : 'Tidak disebutkan'
}

function formatDate(iso) {
  if (!iso) return '-'
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return String(iso)
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return String(iso)
  }
}

function buildJobUrl(job) {
  const code = job.company?.code || 'x'
  const id = job.id
  const slug = job.slug || ''
  return slug
    ? `https://www.kalibrr.com/c/${code}/jobs/${id}/${slug}`
    : `https://www.kalibrr.com/c/${code}/jobs/${id}`
}

function formatJob(job, index) {
  const lines = []
  lines.push(`*${index + 1}. ${job.name || 'Tanpa Judul'}*`)
  lines.push(`🏢 ${job.company?.name || '-'}`)
  lines.push(`📍 ${formatLocation(job)}`)
  if (job.tenure) lines.push(`⏳ ${job.tenure}`)
  if (job.function) lines.push(`💼 ${job.function}`)
  if (job.industry) lines.push(`🏭 ${job.industry}`)
  lines.push(`📅 Diposting: ${formatDate(job.activation_date || job.created_at)}`)

  const desc = stripHtml(job.description)
  const qual = stripHtml(job.qualifications)
  if (desc) lines.push(`\n📝 *Deskripsi:*\n_${truncate(desc, 150)}_`)
  if (qual) lines.push(`📋 *Kualifikasi:*\n_${truncate(qual, 150)}_`)

  lines.push(`\n🔗 ${buildJobUrl(job)}`)
  return lines.join('\n')
}

async function searchKalibrr(query) {
  const url = new URL(KALIBRR_API)
  url.searchParams.set('limit', '5')
  url.searchParams.set('offset', '0')
  url.searchParams.set('text', query)

  const res = await axios.get(url.toString(), {
    timeout: T_API,
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*',
      'Origin': 'https://www.kalibrr.com',
      'Referer': 'https://www.kalibrr.com/'
    },
    validateStatus: () => true
  })

  if (res.status !== 200) {
    throw new Error(`HTTP ${res.status}`)
  }

  const data = res.data
  if (!data || !Array.isArray(data.jobs)) {
    throw new Error('Struktur respons API tidak dikenali.')
  }

  return {
    total: data.count || data.jobs.length,
    jobs: data.jobs
  }
}

export default {
  command: ['infoloker', 'loker', 'carikerja'],
  category: 'search',
  execute: async (denn, m, { prefix, command, text }) => {
    const query = (text || '').trim()

    if (!query) {
      return sendFakeQuoted(denn, m,
        `💼 *INFO LOKER*\n\nMencari lowongan kerja berdasarkan kata kunci.\n\n📌 *Cara pakai:*\n\`${prefix}${command} <posisi>\`\n\n📝 *Contoh:*\n\`${prefix}${command} programmer\`\n\`${prefix}${command} desain grafis\`\n\`${prefix}${command} admin online\``,
        { title: 'Info Loker', body: 'Cari lowongan kerja' }
      )
    }

    await sendFakeQuoted(denn, m, `⏳ Mencari lowongan *${query}*...`, {
      title: 'Info Loker',
      body: 'Sedang mengambil data'
    })

    try {
      const { total, jobs } = await searchKalibrr(query)

      if (jobs.length === 0) {
        return sendFakeQuoted(denn, m, `📭 Tidak ada lowongan ditemukan untuk *${query}*.`, {
          title: 'Info Loker', body: 'Hasil kosong'
        })
      }

      const maxShow = 3
      const shown = jobs.slice(0, maxShow)
      const header = `💼 *HASIL PENCARIAN LOKER: ${query.toUpperCase()}*\n` +
        `📊 Total: *${total}* lowongan ditemukan\n\n`
      const footer = jobs.length > maxShow ? `\n\n_... dan ${jobs.length - maxShow} lowongan lainnya_` : ''

      const caption = header + shown.map((j, i) => formatJob(j, i)).join('\n\n➖➖➖➖➖\n\n') + footer

      const firstLogo = shown.find(j => j.company?.logo && /^https?:\/\//i.test(j.company.logo))?.company.logo

      if (firstLogo) {
        try {
          await denn.sendMessage(m.chat, {
            image: { url: String(firstLogo) },
            caption
          }, { quoted: m })
          return
        } catch (_) {}
      }

      await sendFakeQuoted(denn, m, caption, {
        title: 'Info Loker',
        body: `Hasil untuk ${query}`
      })

    } catch (err) {
      const msg = (err && err.message) ? err.message : 'Unknown error'
      await sendFakeQuoted(denn, m, '❌ Gagal mencari lowongan\n\n_' + msg + '_', {
        title: 'Info Loker',
        body: 'Terjadi kesalahan pada API publik'
      })
    }
  }
}