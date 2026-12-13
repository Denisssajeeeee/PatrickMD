/* * Name : Brat Video
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const PROXIES = [
    { name: 'Direct', build: (u) => u },
    { name: 'corsproxy.io', build: (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}` },
    { name: 'allorigins', build: (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}` }
];

const toWebpSticker = (inputPath, outputPath) => {
    return new Promise((resolve, reject) => {
        const ff = spawn('ffmpeg', [
            '-y', '-i', inputPath,
            '-vcodec', 'libwebp',
            '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,fps=15,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000',
            '-loop', '0', '-ss', '00:00:00.0', '-t', '00:00:10.0',
            '-preset', 'default', '-an', '-vsync', '0', '-s', '512:512',
            outputPath
        ]);
        ff.on('close', (code) => code === 0 ? resolve() : reject(new Error('FFmpeg gagal convert video ke WebP')));
        ff.on('error', (err) => reject(err));
    });
};
const fetchVideoBuffer = async (text) => {
    const apis = [
        {
            name: 'Jerexd',
            url: `https://api.jerexd.my.id/api/maker/brat?apikey=${global.jereApiKey}&text=${encodeURIComponent(text)}&type=video`,
            headers: {
                'User-Agent': UA,
                'Accept': 'video/mp4,video/*;q=0.9,*/*;q=0.8',
                'Referer': 'https://api.jerexd.my.id/',
                'Origin': 'https://api.jerexd.my.id'
            }
        },
        {
            name: 'Nexadev',
            url: `https://api.nexadev.my.id/api/canvas/bratvid?text=${encodeURIComponent(text)}`,
            headers: { 'User-Agent': UA, 'Accept': '*/*' }
        }
    ];

    const errors = [];

    for (const api of apis) {
        for (const proxy of PROXIES) {
            const target = proxy.build(api.url);
            try {
                const res = await axios.get(target, {
                    responseType: 'arraybuffer',
                    timeout: 45000,
                    maxContentLength: 30 * 1024 * 1024,
                    headers: api.headers,
                    validateStatus: () => true
                });

                if (res.status !== 200) {
                    errors.push(`${api.name} (${proxy.name}): HTTP ${res.status}`);
                    continue;
                }

                const buf = Buffer.from(res.data || []);
                if (buf.length < 1000) {
                    errors.push(`${api.name} (${proxy.name}): buffer kecil`);
                    continue;
                }

                const head = buf.slice(0, 512).toString('utf8').trim().toLowerCase();
                if (head.startsWith('<!doctype') || head.startsWith('<html') || head.startsWith('{')) {
                    errors.push(`${api.name} (${proxy.name}): HTML/JSON Error`);
                    continue;
                }

                return { buffer: buf, via: `${api.name} (${proxy.name})` };
            } catch (e) {
                errors.push(`${api.name} (${proxy.name}): ${e.message.slice(0, 40)}`);
            }
        }
    }

    throw new Error(`Semua API & Proxy gagal:\n${errors.slice(0, 3).join('\n')}`);
};

export default {
    command: ['bratvid'],
    category: 'sticker',
    limit: true,
    execute: async (denn, m, { prefix, text }) => {
        if (!text) {
            return sendFakeQuoted(denn, m,
                `🎬 *BRAT VIDEO MAKER*\n\n` +
                `*Format:* \`${prefix}bratvid <teks>\`\n` +
                `*Contoh:* \`${prefix}bratvid halo dunia\``,
                { title: 'Brat Video', body: 'Masukkan teks' }
            );
        }

        if (text.length > 100) {
            return sendFakeQuoted(denn, m, '❌ Teks maksimal 100 karakter.');
        }

        const wait = await sendFakeQuoted(denn, m, global.msg?.wait || '⏳ Membuat stiker video...', {
            title: 'Brat Video', body: 'Memproses...'
        }).catch(() => null);

        const tempDir = path.join(process.cwd(), 'temp');
        if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

        const tmpIn = path.join(tempDir, `bratvid_in_${Date.now()}.mp4`);
        const tmpOut = path.join(tempDir, `bratvid_out_${Date.now()}.webp`);

        try {
            const { buffer, via } = await fetchVideoBuffer(text);
            fs.writeFileSync(tmpIn, buffer);
            await toWebpSticker(tmpIn, tmpOut);

            const stickerBuffer = fs.readFileSync(tmpOut);
            if (stickerBuffer.length < 1000) throw new Error('Sticker WebP rusak');

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            
            await denn.sendMessage(m.chat, { sticker: stickerBuffer }, { quoted: m });

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            
            try {
                if (fs.existsSync(tmpIn)) {
                    const videoBuffer = fs.readFileSync(tmpIn);
                    if (videoBuffer.length > 1000) {
                        return denn.sendMessage(m.chat, {
                            video: videoBuffer,
                            mimetype: 'video/mp4',
                            caption: `🎬 *BRAT VIDEO*\n\n📝 Teks: ${text}\n\n_(Dikirim sebagai video karena convert ke sticker gagal)_`
                        }, { quoted: m });
                    }
                }
            } catch (_) {}

            await sendFakeQuoted(denn, m, `❌ Gagal membuat bratvid:\n${err.message}`, {
                title: 'Brat Video Gagal', body: 'Server Error'
            });

        } finally {
            if (fs.existsSync(tmpIn)) try { fs.unlinkSync(tmpIn); } catch {}
            if (fs.existsSync(tmpOut)) try { fs.unlinkSync(tmpOut); } catch {}
        }
    }
};