import os from 'os';
import fs from 'fs';
import path from 'path';
import { clockString, formatSize } from '../../lib/helper.js';
import { sendExtendedLinkPreview } from '../../lib/fakequoted.js';

let cachedAllMenuAudioBuf = null;

async function getCachedAllMenuAudio() {
  if (cachedAllMenuAudioBuf) return cachedAllMenuAudioBuf;
  const audioPath = path.join(process.cwd(), 'media/audio.mp3');
  if (fs.existsSync(audioPath)) {
    try {
      cachedAllMenuAudioBuf = fs.readFileSync(audioPath);
    } catch {}
  }
  return cachedAllMenuAudioBuf;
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
  command: ['menuall', 'allmenu'],
  category: 'main',
  execute: async (denn, m, { prefix, isOwner }) => {
    try {
      const uptime = clockString(process.uptime() * 1000);
      const tanggal = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const totalFitur = global.plugins ? global.plugins.size : 0;
      const ram = `${formatSize(os.totalmem() - os.freemem())} / ${formatSize(os.totalmem())}`;
      const platform = os.platform();
      const status = isOwner ? '👑 Owner' : '👤 User';

      const jamWIB  = getTimeInZone('Asia/Jakarta');
      const jamWITA = getTimeInZone('Asia/Makassar');
      const jamWIT  = getTimeInZone('Asia/Jayapura');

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
        'islamic', 'comic', 'game', 'rpg', 'fun', 'rich', 'anonymous', 'movie', 'other'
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

      let dynamicMenu = '';
      
      for (const cat of categoryOrder) {
        if (!categorized[cat] || categorized[cat].size === 0) continue;
        const title = categoryTitles[cat] || cat.toUpperCase();
        const emoji = categoryEmojis[cat] || '📦';
        const sortedCmds = Array.from(categorized[cat].keys()).sort();
        
        dynamicMenu += `【 ${emoji} *${title}* 】\n`;
        for (const cmd of sortedCmds) {
          const flags = categorized[cat].get(cmd) || {};
          let mark = '';
          if (flags.limit) mark += ' Ⓛ';
          if (flags.premium) mark += ' Ⓟ';
          const helpShow = flags.help ? ` — ${flags.help}` : '';
          dynamicMenu += `  ◃ ${prefix}${cmd}${mark}${helpShow}\n`;
        }
        dynamicMenu += `\n`;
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

${dynamicMenu}┌─ Keterangan ─┐
│ Ⓛ = Limit
│ Ⓟ = Premium
└──────────────
┌─ Status reaction ─┐
│ ✅ = Selesai
│ ⏳ = Memproses
│ ❌ = Gagal
└───────────────────

✦ *Powered by ©${global.namaowner}* ✦
`.trim();

      await sendExtendedLinkPreview(denn, m.chat, menuText, {
        title: global.namabot || 'Bot',
        body: `Fitur: ${totalFitur} | Uptime: ${uptime}`,
        thumbnailUrl: global.thumbnail,
        quoted: m
      });

      const audioBuffer = await getCachedAllMenuAudio();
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
      console.error('[ALLMENU ERROR]', error);
      m.reply('❌ Terjadi kesalahan saat memuat semua menu.');
    }
  }
};