import os from 'os';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { spawn } from 'child_process';
import { prepareWAMessageMedia } from '@rexxhayanasi/elaina-baileys';
import { clockString, formatSize } from '../../lib/helper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const TMP_DIR = path.join(process.cwd(), 'temp');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

function processThumbnail(buffer, size = 300) {
  return new Promise((resolve) => {
    if (!buffer || buffer.length < 100) return resolve(null);
    const tmpIn = path.join(TMP_DIR, `thumb_in_${Date.now()}.jpg`);
    const tmpOut = path.join(TMP_DIR, `thumb_out_${Date.now()}.jpg`);
    try { fs.writeFileSync(tmpIn, buffer); } catch { return resolve(buffer); }
    const ff = spawn('ffmpeg', [
      '-y', '-i', tmpIn,
      '-vf', `crop='min(iw,ih)':'min(iw,ih)',scale=${size}:${size}:flags=lanczos`,
      '-q:v', '5', '-frames:v', '1', '-f', 'mjpeg', tmpOut
    ]);
    ff.on('close', (code) => {
      try { fs.unlinkSync(tmpIn); } catch {}
      if (code !== 0) {
        try { fs.unlinkSync(tmpOut); } catch {}
        return resolve(null);
      }
      try {
        const out = fs.readFileSync(tmpOut);
        fs.unlinkSync(tmpOut);
        if (out.length < 5000 || out.length > 150 * 1024) return resolve(null);
        if (out[0] !== 0xFF || out[1] !== 0xD8) return resolve(null);
        resolve(out);
      } catch { resolve(null); }
    });
    ff.on('error', () => {
      try { fs.unlinkSync(tmpIn); } catch {}
      resolve(null);
    });
  });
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
          if (!categorized[cat]) categorized[cat] = new Set();
          categorized[cat].add(mainCmd);
        });
      }

      const categoryOrder = [
        'main', 'ai', 'downloader', 'maker', 'sticker', 'tools', 'convert',
        'group', 'owner', 'panel', 'info', 'search', 'stalker', 'anime',
        'islamic', 'movie', 'anonymous', 'game', 'rpg', 'fun', 'rich', 'other'
      ];

      const categoryTitles = {
        main: 'MAIN MENU', ai: 'ARTIFICIAL INTELLIGENCE', downloader: 'DOWNLOADER',
        maker: 'MAKER', sticker: 'STICKER MAKER', tools: 'TOOLS & CONVERT',
        convert: 'CONVERTER', group: 'GROUP MENU', owner: 'OWNER MENU',
        panel: 'PANEL MENU', info: 'INFORMASI', search: 'PENCARIAN',
        stalker: 'SOCIAL STALKER', anime: 'ANIME', islamic: 'ISLAMIC',
        game: 'GAME', rpg: 'RPG & EKONOMI', fun: 'FUN & ISENG',
        rich: 'RICH INTERACTIVE', anonymous: 'ANONYMOUS', movie: 'MOVIE', other: 'LAINNYA'
      };

      const categoryEmojis = {
        main: '⚙️', ai: '🤖', downloader: '📥', maker: '🎨', sticker: '🎭',
        tools: '🛠️', convert: '💾', group: '👥', owner: '👑', panel: '💻',
        info: 'ℹ️', search: '🔎', stalker: '🔍', anime: '🌸', islamic: '🕌',
        game: '🕹️', rpg: '🎮', fun: '🎉', rich: '💰', anonymous: '🕵️',
        movie: '🎬', other: '📦'
      };

      const filterCat = (text || '').trim().toLowerCase();

      if (filterCat && categorized[filterCat]) {
        const title = categoryTitles[filterCat] || filterCat.toUpperCase();
        const emoji = categoryEmojis[filterCat] || '📦';
        const sortedCmds = Array.from(categorized[filterCat]).sort();

        let cmdList = '';
        for (const cmd of sortedCmds) {
          cmdList += `  ◃ ${prefix}${cmd}\n`;
        }

        const body = `【 ${emoji} *${title}* 】\n\n${cmdList}\n_Total: ${sortedCmds.length} fitur._\n\n_Ketik \`${prefix}menu\` untuk kembali ke daftar kategori._`;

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
      const infoCats = validCats.filter(c => ['info','search','stalker','anime','islamic','movie','anonymous'].includes(c));
      const funCats = validCats.filter(c => ['game','rpg','fun','rich','other'].includes(c));

      const sections = [];
      if (coreCats.length > 0) sections.push({ title: '📂 Kategori Utama', rows: coreCats.map(makeRow) });
      if (infoCats.length > 0) sections.push({ title: '🔎 Info & Pencarian', rows: infoCats.map(makeRow) });
      if (funCats.length > 0) sections.push({ title: '🎮 Game & Hiburan', rows: funCats.map(makeRow) });

      let sent = false;
      const rawVideo = await getMediaBuffer('media/menu.mp4');

      if (rawVideo) {
        try {
          const media = await prepareWAMessageMedia(
            { video: rawVideo, gifPlayback: true },
            { upload: denn.waUploadToServer }
          );

          const interactiveMessage = {
            body: { text: menuText },
            footer: { text: `✦ Powered by ©${global.namaowner} ✦` },
            header: {
              title: '',
              subtitle: '',
              hasMediaAttachment: true,
              videoMessage: media.videoMessage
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

          await denn.relayMessage(m.chat, {
            viewOnceMessage: {
              message: { interactiveMessage }
            }
          }, {});
          sent = true;
        } catch (_) {
          sent = false;
        }
      }

      if (!sent) {
        try {
          const rawThumb = await getMediaBuffer(global.thumbnail);
          const thumbBuffer = rawThumb ? await processThumbnail(rawThumb, 300) : null;

          const msgContent = {
            caption: menuText,
            contextInfo: {
              externalAdReply: {
                title: global.namabot || 'Bot',
                body: `Fitur: ${totalFitur} | Uptime: ${uptime}`,
                sourceUrl: global.linkMenu || 'https://whatsapp.com',
                mediaType: 1,
                renderLargerThumbnail: true
              }
            }
          };

          if (rawVideo) {
            msgContent.video = rawVideo;
            msgContent.gifPlayback = true;
            msgContent.mimetype = 'video/mp4';
          } else if (global.fotomenu) {
            msgContent.video = { url: global.fotomenu };
            msgContent.gifPlayback = true;
          }

          if (thumbBuffer) {
            msgContent.contextInfo.externalAdReply.thumbnail = thumbBuffer;
          } else if (global.thumbnail) {
            msgContent.contextInfo.externalAdReply.thumbnailUrl = global.thumbnail;
          }

          await denn.sendMessage(m.chat, msgContent);
        } catch (_) {
          await denn.sendMessage(m.chat, { text: menuText }, { quoted: m });
        }

        await new Promise(r => setTimeout(r, 700));

        await denn.sendMessage(m.chat, {
          text: `📋 *DAFTAR KATEGORI MENU*\n\nSilakan pilih kategori dari daftar di bawah ini.`,
          footer: `✦ Powered by ©${global.namaowner} ✦`,
          title: 'Pilih Kategori Menu',
          buttonText: '📋 Buka Menu',
          sections: sections
        }, { quoted: m });
      }

      const audioPath = path.join(process.cwd(), 'media/audio.mp3');
      if (fs.existsSync(audioPath)) {
        try {
          const audioBuffer = fs.readFileSync(audioPath);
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