/* * Name : Info Loker Indonesia
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const T_API = 30000;

const JOBSTREET_API = 'https://id.jobstreet.com/api/jobsearch/v5/search';
const GLINTS_API = 'https://glints.com/api/v2-alc/graphql';

const stripHtml = (html) => {
    if (!html) return '';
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
        .trim();
};

const truncate = (str, max = 180) => {
    if (!str) return '';
    const clean = String(str).trim();
    return clean.length > max ? clean.slice(0, max) + '...' : clean;
};

const formatDate = (iso) => {
    if (!iso) return '-';
    try {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return String(iso);
        return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (_) {
        return String(iso);
    }
};

const formatSalary = (s) => {
    if (!s) return null;
    if (typeof s === 'string') return s.trim();
    if (typeof s === 'object') {
        const min = s.min || s.minimum;
        const max = s.max || s.maximum;
        if (!min && !max) return null;
        const fmt = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
        if (min && max) return `${fmt(min)} - ${fmt(max)}`;
        if (min) return `Mulai ${fmt(min)}`;
        return `Hingga ${fmt(max)}`;
    }
    return null;
};
const normalizeJob = (raw, source) => {
    // Jobstreet
    if (source === 'jobstreet') {
        const id = raw.id || raw.jobId;
        const company = raw.company?.name || raw.companyName || raw.advertiser?.description || '-';
        return {
            id,
            title: raw.title || raw.jobTitle || 'Tanpa Judul',
            company,
            companyLogo: raw.company?.logo || raw.advertiser?.logoUrl || raw.companyLogo || null,
            location: raw.location || raw.jobLocation || raw.where || 'Indonesia',
            salary: formatSalary(raw.salary || raw.salaryLabel || raw.salaryText),
            type: raw.workType || raw.jobType || raw.type || null,
            postedAt: raw.listingDate || raw.postedAt || raw.date || null,
            description: stripHtml(raw.teaser || raw.jobShortDescription || raw.description || ''),
            url: raw.jobUrl || raw.url || (id ? `https://id.jobstreet.com/id/job/${id}` : null)
        };
    }

    if (source === 'glints') {
        const id = raw.id;
        return {
            id,
            title: raw.title || 'Tanpa Judul',
            company: raw.company?.name || raw.company?.brandName || '-',
            companyLogo: raw.company?.logo || null,
            location: raw.city?.name || raw.location?.name || 'Indonesia',
            salary: formatSalary(raw.salaryRange),
            type: raw.type || raw.employmentType || null,
            postedAt: raw.createdAt || raw.postedAt || null,
            description: stripHtml(raw.description || raw.shortDescription || ''),
            url: raw.jobUrl || raw.url || (id ? `https://glints.com/id/opportunities/jobs/${id}` : null)
        };
    }

    return null;
};
const searchJobstreet = async (query) => {
    const params = {
        siteKey: 'ID-Main',
        sourcesystem: 'houston',
        keywords: query,
        page: 1,
        pageSize: 5,
        locale: 'id-ID'
    };

    const res = await axios.get(JOBSTREET_API, {
        params,
        timeout: T_API,
        headers: {
            'User-Agent': UA,
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
            'Referer': 'https://id.jobstreet.com/',
            'Origin': 'https://id.jobstreet.com'
        },
        validateStatus: () => true
    });

    if (res.status !== 200) throw new Error(`Jobstreet HTTP ${res.status}`);

    const data = res.data;
    const list = data?.data || data?.jobs || data?.results || [];
    if (!Array.isArray(list) || list.length === 0) {
        throw new Error('Jobstreet tidak mengembalikan hasil');
    }

    return {
        total: data?.totalCount || data?.total || list.length,
        jobs: list.slice(0, 5).map(j => normalizeJob(j, 'jobstreet')).filter(Boolean)
    };
};

const GLINTS_QUERY = `query SearchJobs($keywords: String!, $country: String!, $limit: Int!, $offset: Int!) {
  opportunities(
    filters: { keywords: $keywords, countryCode: $country }
    first: $limit
    offset: $offset
  ) {
    edges {
      node {
        id
        title
        company { name brandName logo }
        city { name }
        salaryRange { min max currency }
        createdAt
        description
        jobUrl
      }
    }
  }
}`;

const searchGlints = async (query) => {
    const body = {
        operationName: 'SearchJobs',
        query: GLINTS_QUERY,
        variables: { keywords: query, country: 'ID', limit: 5, offset: 0 }
    };

    const res = await axios.post(GLINTS_API, body, {
        timeout: T_API,
        headers: {
            'User-Agent': UA,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Origin': 'https://glints.com',
            'Referer': 'https://glints.com/id/opportunities/jobs/explore'
        },
        validateStatus: () => true
    });

    if (res.status !== 200) throw new Error(`Glints HTTP ${res.status}`);

    const edges = res.data?.data?.opportunities?.edges || [];
    if (edges.length === 0) throw new Error('Glints tidak mengembalikan hasil');

    const jobs = edges.map(e => normalizeJob(e.node, 'glints')).filter(Boolean);
    return { total: jobs.length, jobs };
};

const formatJob = (job, index) => {
    const lines = [];
    lines.push(`*${index + 1}. ${job.title}*`);
    lines.push(`🏢 ${job.company}`);
    lines.push(`📍 ${job.location}`);
    if (job.salary) lines.push(`💰 ${job.salary}`);
    if (job.type) lines.push(`⏳ ${job.type}`);
    lines.push(`📅 ${formatDate(job.postedAt)}`);
    if (job.description) {
        lines.push(`\n📝 _${truncate(job.description, 150)}_`);
    }
    if (job.url) lines.push(`\n🔗 ${job.url}`);
    return lines.join('\n');
};

export default {
    command: ['infoloker', 'loker', 'carikerja'],
    category: 'search',
    execute: async (denn, m, { prefix, command, text }) => {
        const query = (text || '').trim();

        if (!query) {
            return sendFakeQuoted(denn, m,
                `💼 *INFO LOKER INDONESIA*\n\n` +
                `Mencari lowongan kerja dari Jobstreet & Glints.\n\n` +
                `📌 *Cara pakai:*\n\`${prefix}${command} <posisi>\`\n\n` +
                `📝 *Contoh:*\n` +
                `\`${prefix}${command} programmer\`\n` +
                `\`${prefix}${command} desain grafis\`\n` +
                `\`${prefix}${command} admin online\``,
                { title: 'Info Loker', body: 'Cari lowongan kerja' }
            );
        }

        const wait = await sendFakeQuoted(denn, m, `⏳ Mencari lowongan *${query}*...`, {
            title: 'Info Loker', body: 'Mengambil data dari Jobstreet/Glints'
        }).catch(() => null);

        let result = null;
        let source = '';

        // 1. Coba Jobstreet dulu
        try {
            result = await searchJobstreet(query);
            source = 'Jobstreet Indonesia';
        } catch (_) {
            // 2. Fallback ke Glints
            try {
                result = await searchGlints(query);
                source = 'Glints Indonesia';
            } catch (err) {
                if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
                return sendFakeQuoted(denn, m,
                    `❌ *GAGAL MENCARI LOKER*\n\n\`\`\`${err.message}\`\`\`\n\n` +
                    `_Coba lagi nanti atau gunakan kata kunci lain._`,
                    { title: 'Info Loker', body: 'Server error' }
                );
            }
        }

        if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

        if (!result || !result.jobs || result.jobs.length === 0) {
            return sendFakeQuoted(denn, m,
                `📭 Tidak ada lowongan ditemukan untuk *${query}*.`,
                { title: 'Info Loker', body: 'Hasil kosong' }
            );
        }

        const header =
            `💼 *HASIL LOKER: ${query.toUpperCase()}*\n` +
            `📊 Total: *${result.total}* lowongan ditemukan\n` +
            `🌐 Sumber: ${source}\n\n`;

        const body = result.jobs.map((j, i) => formatJob(j, i)).join('\n\n➖➖➖➖➖\n\n');
        const footer = result.total > result.jobs.length
            ? `\n\n_... dan ${result.total - result.jobs.length} lowongan lainnya_`
            : '';

        const fullText = header + body + footer;

        // Kirim logo perusahaan pertama kalau ada
        const firstLogo = result.jobs.find(j => j.companyLogo && /^https?:\/\//i.test(j.companyLogo))?.companyLogo;

        if (firstLogo) {
            try {
                await denn.sendMessage(m.chat, {
                    image: { url: String(firstLogo) },
                    caption: fullText
                }, { quoted: m });
                return;
            } catch (_) {}
        }

        if (fullText.length > 3800) {
            return denn.sendMessage(m.chat, {
                document: Buffer.from(fullText),
                mimetype: 'text/plain',
                fileName: `loker-${query.replace(/\s+/g, '-')}.txt`,
                caption: `💼 Hasil loker "${query}" (${result.total} lowongan, via ${source})`
            }, { quoted: m });
        }

        await sendFakeQuoted(denn, m, fullText, {
            title: 'Info Loker',
            body: `${result.total} lowongan • ${source}`
        });
    }
};