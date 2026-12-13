import os from 'os';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { prepareWAMessageMedia, generateMessageIDV2 } from '@rexxhayanasi/elaina-baileys';
import { clockString, formatSize } from '../../lib/helper.js';
import { sendFakeQuoted, sendExtendedLinkPreview } from '../../lib/fakequoted.js';

const MENU_CDN_TTL_MS = 6 * 60 * 60 * 1000;

let cachedMenuVideoBuf = null;
let cachedMenuAudioBuf = null;
let cachedCdnVideoMsg = null;
let cachedCdnVideoAt = 0;
let cdnUploadInFlight = null;

async function getCachedMenuVideoBuffer() {
  if (cachedMenuVideoBuf) return cachedMenuVideoBuf;
  const raw = await getMediaBuffer('media/menu.mp4');
  if (raw) cachedMenuVideoBuf = raw;
  return cachedMenuVideoBuf;
}

async function getCachedMenuAudioBuffer() {
  if (cachedMenuAudioBuf) return cachedMenuAudioBuf;
  const audioPath = path.join(process.cwd(), 'media/audio.mp3');
  if (fs.existsSync(audioPath)) {
    try {
      cachedMenuAudioBuf = fs.readFileSync(audioPath);
    } catch {}
  }
  return cachedMenuAudioBuf;
}

async function getMenuCdnVideoMessage(denn, rawVideo, forceRefresh = false) {
  if (!forceRefresh && cachedCdnVideoMsg && (Date.now() - cachedCdnVideoAt) < MENU_CDN_TTL_MS) {
    return cachedCdnVideoMsg;
  }
  if (forceRefresh) {
    cachedCdnVideoMsg = null;
    cachedCdnVideoAt = 0;
  }
  if (cdnUploadInFlight) return cdnUploadInFlight;

  cdnUploadInFlight = (async () => {
    const media = await prepareWAMessageMedia(
      { video: rawVideo, gifPlayback: true },
      { upload: denn.waUploadToServer }
    );
    if (media?.videoMessage) {
      cachedCdnVideoMsg = media.videoMessage;
      cachedCdnVideoAt = Date.now();
    }
    return media?.videoMessage || null;
  })();

  try {
    return await cdnUploadInFlight;
  } finally {
    cdnUploadInFlight = null;
  }
}

async function getMediaBuffer(source) {
  if (!source) return null;
  try {
    if (typeof source === 'string' && !source.startsWith('http')) {
      const fullPath = path.resolve(process.cwd(), source);
      if (fs.existsSync(fullPath)) return fs.readFileSync(fullPath);
    }
    if (typeof source === 'string' && source.startsWith('http')) {
      const res = await axios.get(source, {
        responseType: 'arraybuffer',
        timeout: 10000,
        maxContentLength: 20 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const buf = Buffer.from(res.data || []);
      return buf.length > 100 ? buf : null;
    }
  } catch {}
  return null;
}

function getTimeInZone(timeZone) {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).format(new Date()).replace(/\./g, ':');
  } catch {
    return '--:--:--';
  }
}

export default {
  command: ['menu', 'help'],
  category: 'main',
  execute: async (denn, m, { prefix, isOwner, text }) => {
    try {
      const uptime = clockString(process.uptime() * 1000);
      const tanggal = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const totalFitur = global.plugins ? global.plugins.size : 0;
      const ram = `${formatSize(os.totalmem() - os.freemem())} / ${formatSize(os.totalmem())}`;
      const platform = os.platform();
      const status = isOwner ? '👑 Owner' : '👤 User';

      const jamWIB = getTimeInZone('Asia/Jakarta');
      const jamWITA = getTimeInZone('Asia/Makassar');
      const jamWIT = getTimeInZone('Asia/Jayapura');

      const categorized = {};
      if (global.plugins) {
        global.plugins.forEach((plugin) => {
          if (!plugin || !plugin.command) return;
          if (plugin.category === 'hidden') return;
          const cat = (plugin.category || 'other').toLowerCase();
          const cmds = Array.isArray(plugin.command) ? plugin.command : [plugin.command];
          const validCmds = cmds.filter(c => typeof c === 'string' && c.trim() !== '');
          if (validCmds.length === 0) return;
          const mainCmd = validCmds[0];
          if (!categorized[cat]) categorized[cat] = new Map();
          const helpArr = Array.isArray(plugin.help)
            ? plugin.help.filter((h) => typeof h === 'string' && h.trim())
            : (typeof plugin.help === 'string' && plugin.help.trim() ? [plugin.help] : []);
          const helpText = helpArr[0] || '';
          if (!categorized[cat].has(mainCmd)) {
            categorized[cat].set(mainCmd, {
              premium: Boolean(plugin.premium),
              limit: Boolean(plugin.limit),
              help: helpText
            });
          } else {
            const prev = categorized[cat].get(mainCmd);
            categorized[cat].set(mainCmd, {
              premium: prev.premium || Boolean(plugin.premium),
              limit: prev.limit || Boolean(plugin.limit),
              help: prev.help || helpText
            });
          }
        });
      }

      const categoryOrder = [
        'main', 'ai', 'downloader', 'maker', 'sticker', 'tools', 'convert',
        'group', 'owner', 'panel', 'store', 'info', 'search', 'stalker', 'anime',
        'islamic', 'comic', 'movie', 'anonymous', 'game', 'rpg', 'fun', 'rich', 'other'
      ];

      const categoryTitles = {
        main: 'MAIN MENU', ai: 'ARTIFICIAL INTELLIGENCE', downloader: 'DOWNLOADER',
        maker: 'MAKER', sticker: 'STICKER MAKER', tools: 'TOOLS & CONVERT',
        convert: 'CONVERTER', group: 'GROUP MENU', owner: 'OWNER MENU',
        panel: 'PANEL MENU', store: 'STORE / TOKO', info: 'INFORMASI', search: 'PENCARIAN',
        stalker: 'SOCIAL STALKER', anime: 'ANIME', islamic: 'ISLAMIC',
        game: 'GAME', rpg: 'RPG & EKONOMI', fun: 'FUN & ISENG',
        rich: 'RICH INTERACTIVE', anonymous: 'ANONYMOUS', comic: 'COMIC / KOMIK', movie: 'MOVIE', other: 'LAINNYA'
      };

      const categoryEmojis = {
        main: '⚙️', ai: '🤖', downloader: '📥', maker: '🎨', sticker: '🎭',
        tools: '🛠️', convert: '💾', group: '👥', owner: '👑', panel: '💻', store: '🛒',
        info: 'ℹ️', search: '🔎', stalker: '🔍', anime: '🌸', islamic: '🕌',
        game: '🕹️', rpg: '🎮', fun: '🎉', rich: '💰', anonymous: '🕵️',
        comic: '📖', movie: '🎬', other: '📦'
      };

      const filterCat = (text || '').trim().toLowerCase();

      if (filterCat && categorized[filterCat]) {
        const title = categoryTitles[filterCat] || filterCat.toUpperCase();
        const emoji = categoryEmojis[filterCat] || '📦';
        const sortedCmds = Array.from(categorized[filterCat].keys()).sort();

        let cmdList = '';
        for (const cmd of sortedCmds) {
          const flags = categorized[filterCat].get(cmd) || {};
          let mark = '';
          if (flags.limit) mark += ' Ⓛ';
          if (flags.premium) mark += ' Ⓟ';
          const helpShow = flags.help ? ` — ${flags.help}` : '';
          cmdList += `  ◃ ${prefix}${cmd}${mark}${helpShow}\n`;
        }

        const body = `【 ${emoji} *${title}* 】\n\n${cmdList}\n_Total: ${sortedCmds.length} fitur._\n\n┌─ Keterangan ─┐\n│ Ⓛ = Limit\n│ Ⓟ = Premium\n└──────────────\n┌─ Status reaction ─┐\n│ ✅ = Selesai\n│ ⏳ = Memproses\n│ ❌ = Gagal\n└───────────────────\n\n_Ketik \`${prefix}menu\` untuk kembali ke daftar kategori._`;

        return sendFakeQuoted(denn, m, body, {
          title: `Menu ${title}`,
          body: `${sortedCmds.length} fitur tersedia`
        });
      }

      if (filterCat && !categorized[filterCat]) {
        return sendFakeQuoted(denn, m,
          `❌ Kategori *${filterCat}* tidak ditemukan.\n\nSilakan ketik *${prefix}menu* untuk melihat daftar kategori.`,
          { title: 'Menu', body: 'Kategori tidak ditemukan' }
        );
      }

      const menuText = `
┌─ [ 👤 *USER INFO* ]
│ ◈ Nama   : ${m.pushName || 'User'}
│ ◈ Status : ${status}
│ ◈ Mode   : ${global.db?.public ? '🌐 PUBLIC' : '🔒 SELF'}
└──────────────

┌─ [ 🖥️ *SISTEM INFO* ]
│ ◈ WIB    : ${jamWIB}
│ ◈ WITA   : ${jamWITA}
│ ◈ WIT    : ${jamWIT}
│ ◈ Tanggal: ${tanggal}
│ ◈ Uptime : ${uptime}
│ ◈ OS     : ${platform}
│ ◈ RAM    : ${ram}
│ ◈ Fitur  : ${totalFitur} Command
└──────────────

┌─ Keterangan ─┐
│ Ⓛ = Limit
│ Ⓟ = Premium
└──────────────
┌─ Status reaction ─┐
│ ✅ = Selesai
│ ⏳ = Memproses
│ ❌ = Gagal
└───────────────────

_Klik tombol di bawah untuk memilih kategori menu._
`.trim();

      const makeRow = (cat) => {
        const title = categoryTitles[cat] || cat;
        const emoji = categoryEmojis[cat] || '📦';
        const count = categorized[cat] ? categorized[cat].size : 0;
        return {
          title: `${emoji} ${title.substring(0, 24)}`,
          description: `${count} fitur tersedia`,
          id: `${prefix}menu ${cat}`
        };
      };

      const validCats = categoryOrder.filter(c => categorized[c] && categorized[c].size > 0);
      const coreCats = validCats.filter(c => ['main','ai','downloader','maker','sticker','tools','convert','group','owner','panel'].includes(c));
      const infoCats = validCats.filter(c => ['info','search','stalker','anime','islamic','comic','movie','anonymous'].includes(c));
      const funCats = validCats.filter(c => ['game','rpg','fun','rich','other'].includes(c));

      const sections = [];
      if (coreCats.length > 0) sections.push({ title: '📂 Kategori Utama', rows: coreCats.map(makeRow) });
      if (infoCats.length > 0) sections.push({ title: '🔎 Info & Pencarian', rows: infoCats.map(makeRow) });
      if (funCats.length > 0) sections.push({ title: '🎮 Game & Hiburan', rows: funCats.map(makeRow) });

      let sent = false;
      const rawVideo = await getCachedMenuVideoBuffer();

      if (rawVideo) {
        const relayInteractiveMenu = async (forceRefresh = false) => {
          const videoMessage = await getMenuCdnVideoMessage(denn, rawVideo, forceRefresh);
          if (!videoMessage) throw new Error('Failed to prepare menu video media');

          const interactiveMessage = {
            body: { text: menuText },
            footer: { text: `✦ Powered by ©${global.namaowner} ✦` },
            header: {
              title: '',
              subtitle: '',
              hasMediaAttachment: true,
              videoMessage
            },
            nativeFlowMessage: {
              buttons: [{
                name: 'single_select',
                buttonParamsJson: JSON.stringify({
                  title: '📋 Buka Menu',
                  sections: sections
                })
              }]
            }
          };

          const messageId = generateMessageIDV2(denn.user?.id);
          await denn.relayMessage(
            m.chat,
            {
              viewOnceMessage: {
                message: {
                  messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2
                  },
                  interactiveMessage
                }
              }
            },
            {
              messageId,
              additionalNodes: [
                {
                  tag: 'biz',
                  attrs: {},
                  content: [
                    {
                      tag: 'interactive',
                      attrs: { type: 'native_flow', v: '1' },
                      content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
                    }
                  ]
                }
              ]
            }
          );
        };

        try {
          await relayInteractiveMenu(false);
          sent = true;
        } catch (_) {
          // Cached CDN token may have expired; invalidate once and retry cleanly.
          try {
            await relayInteractiveMenu(true);
            sent = true;
          } catch (_) {
            sent = false;
          }
        }
      }

      if (!sent) {
        await sendExtendedLinkPreview(denn, m.chat, menuText, {
          title: global.namabot || 'Bot',
          body: `Fitur: ${totalFitur} | Uptime: ${uptime}`,
          thumbnailUrl: global.thumbnail,
          quoted: m
        });

        await new Promise(r => setTimeout(r, 700));

        await denn.sendMessage(m.chat, {
          text: `📋 *DAFTAR KATEGORI MENU*\n\nSilakan pilih kategori dari daftar di bawah ini.`,
          footer: `✦ Powered by ©${global.namaowner} ✦`,
          title: 'Pilih Kategori Menu',
          buttonText: '📋 Buka Menu',
          sections: sections
        }, { quoted: m });
      }

      const audioBuffer = await getCachedMenuAudioBuffer();
      if (audioBuffer) {
        try {
          await new Promise(resolve => setTimeout(resolve, 3000));
          await denn.sendMessage(m.chat, {
            audio: audioBuffer,
            mimetype: 'audio/mp4',
            ptt: false
          }, { quoted: m }).catch(() => {});
        } catch (_) {}
      }

    } catch (error) {
      console.error('[MENU ERROR]', error);
      m.reply('❌ Terjadi kesalahan saat memuat menu.');
    }
  }
};