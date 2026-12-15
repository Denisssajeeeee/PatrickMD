/* * Name : Motion Photo (Python)
   * type : ESM
   * Channel : https://whatsapp.com/channel/0029Vb8vySGAYlUMLcZVFT3d
   * Creator: DennCode
   * Note : Don't Claim This Code 
*/

import fs from 'fs';
import path from 'path';
import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import AdmZip from 'adm-zip';
import { getBuffer } from '../../lib/helper.js';
import { sendFakeQuoted } from '../../lib/fakequoted.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const SCRIPT_PATH = path.join(ROOT_DIR, 'scripts', 'motionphoto.py');
const TMP_DIR = path.join(ROOT_DIR, 'temp');

if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

const whichPython = () => {
    for (const cmd of ['python3', 'python']) {
        try {
            const res = spawnSync(cmd, ['--version'], { stdio: 'ignore' });
            if (!res.error && res.status === 0) return cmd;
        } catch (_) {}
    }
    return 'python3';
};

const runPython = (args, timeoutMs = 120000) => {
    return new Promise((resolve, reject) => {
        const py = spawn(whichPython(), [SCRIPT_PATH, ...args], {
            cwd: ROOT_DIR,
            stdio: ['ignore', 'pipe', 'pipe']
        });

        let stdout = '';
        let stderr = '';
        let done = false;

        const timer = setTimeout(() => {
            if (!done) {
                done = true;
                try { py.kill('SIGKILL'); } catch (_) {}
                reject(new Error('Python timeout (120 detik)'));
            }
        }, timeoutMs);

        py.stdout.on('data', (d) => { stdout += d.toString(); });
        py.stderr.on('data', (d) => { stderr += d.toString(); });

        py.on('close', (code) => {
            if (done) return;
            done = true;
            clearTimeout(timer);

            if (code !== 0) {
                return reject(new Error(`Python exit ${code}: ${stderr.slice(0, 400)}`));
            }
            resolve({ stdout, stderr });
        });

        py.on('error', (e) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            reject(new Error(
                e.code === 'ENOENT'
                    ? 'Python3 tidak ditemukan di server. Install: `apt install python3`'
                    : e.message
            ));
        });
    });
};

export default {
    command: ['fotolive', 'livephoto', 'motion'],
    category: 'convert',
    limit: true,
    execute: async (denn, m, { args, prefix, command }) => {
        if (!fs.existsSync(SCRIPT_PATH)) {
            return sendFakeQuoted(denn, m,
                `❌ *SCRIPT PYTHON TIDAK ADA*\n\n` +
                `File \`scripts/motionphoto.py\` tidak ditemukan.\n\n` +
                `_Pastikan sudah disimpan di folder \`scripts/\`._`,
                { title: 'Motion Photo', body: 'Script hilang' }
            );
        }

        const mode = (args[0] || 'android').toLowerCase();
        if (!['android', 'iphone', 'both'].includes(mode)) {
            return sendFakeQuoted(denn, m,
                `❌ Mode *${mode}* tidak valid.\n\nGunakan: \`android\`, \`iphone\`, atau \`both\`.`,
                { title: 'Motion Photo', body: 'Mode salah' }
            );
        }

        let videoMsg = null;
        if (m.quoted?.msg?.mimetype?.startsWith('video/')) {
            videoMsg = m.quoted.msg;
        } else if (m.mtype === 'videoMessage' && m.msg?.mimetype?.startsWith('video/')) {
            videoMsg = m.msg;
        }

        if (!videoMsg) {
            return sendFakeQuoted(denn, m,
                `🎞️ *MOTION PHOTO CONVERTER*\n\n` +
                `Convert video pendek → Android Motion Photo / iPhone Live Photo.\n\n` +
                `*Format:*\n` +
                `Reply video + \`${prefix}${command} [mode]\`\n\n` +
                `*Mode:*\n` +
                `• \`android\` — 1 file \`.jpg\` (Motion Photo)\n` +
                `• \`iphone\` — 2 file \`.jpg\` + \`.mov\` (Live Photo)\n` +
                `• \`both\` — semua (dikirim sebagai zip)\n\n` +
                `*Contoh:*\n` +
                `\`${prefix}${command}\` (default android)\n` +
                `\`${prefix}${command} iphone\``,
                { title: 'Motion Photo', body: 'Reply video dulu' }
            );
        }

        const wait = await sendFakeQuoted(denn, m,
            `🎞️ *Memproses ${mode.toUpperCase()}...*\n\n_Mohon tunggu 10-30 detik._`,
            { title: 'Motion Photo', body: 'Converting...' }
        ).catch(() => null);

        const ts = Date.now();
        const sessionDir = path.join(TMP_DIR, `motionphoto_${ts}`);
        fs.mkdirSync(sessionDir, { recursive: true });
        const videoPath = path.join(sessionDir, `MotionPhoto.mp4`);

        try {
            const videoBuf = await getBuffer(videoMsg, 'video');
            if (!videoBuf || videoBuf.length < 1000) {
                throw new Error('Gagal mengunduh video dari WhatsApp');
            }
            fs.writeFileSync(videoPath, videoBuf);

            const pyArgs = [
                videoPath,
                '-t', mode,
                '-o', sessionDir,
                '--start', '0',
                '--duration', '3'
            ];

            await runPython(pyArgs);

            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}

            const files = fs.readdirSync(sessionDir).filter(f =>
                f !== `MotionPhoto.mp4` &&
                (f.endsWith('.jpg') || f.endsWith('.mov') || f.endsWith('.mp4'))
            );

            if (files.length === 0) {
                throw new Error('Python tidak menghasilkan file output');
            }

            if (mode === 'both') {
                const zip = new AdmZip();
                for (const f of files) {
                    zip.addLocalFile(path.join(sessionDir, f), '', f);
                }
                const zipPath = path.join(sessionDir, `motionphoto_${ts}.zip`);
                zip.writeZip(zipPath);
                const zipBuf = fs.readFileSync(zipPath);

                await denn.sendMessage(m.chat, {
                    document: zipBuf,
                    mimetype: 'application/zip',
                    fileName: `motionphoto_${ts}.zip`,
                    caption:
                        `🎞️ *MOTION PHOTO (BOTH)*\n\n` +
                        `📦 Berisi ${files.length} file:\n` +
                        files.map(f => `• \`${f}\``).join('\n') + '\n\n' +
                        `_Extract untuk pakai._`
                }, { quoted: m });

            } else if (mode === 'android') {
                const androidFile = files.find(f => /MP\.jpg$/i.test(f));
                if (!androidFile) throw new Error('File Android Motion Photo tidak ditemukan');

                const buf = fs.readFileSync(path.join(sessionDir, androidFile));
                await denn.sendMessage(m.chat, {
                    document: buf,
                    mimetype: 'image/jpeg',
                    fileName: androidFile,
                    caption:
                        `🎞️ *ANDROID MOTION PHOTO*\n\n` +
                        `📄 File: \`${androidFile}\`\n` +
                        `📦 Size: ${(buf.length / 1024 / 1024).toFixed(2)} MB\n\n` +
                        `_Buka di Google Photos untuk lihat efek motion._`
                }, { quoted: m });

            } else if (mode === 'iphone') {
                const jpgFile = files.find(f => f.endsWith('.jpg'));
                const movFile = files.find(f => f.endsWith('.mov'));

                if (!jpgFile || !movFile) {
                    throw new Error('File iPhone Live Photo tidak lengkap');
                }

                const jpgBuf = fs.readFileSync(path.join(sessionDir, jpgFile));
                const movBuf = fs.readFileSync(path.join(sessionDir, movFile));

                await denn.sendMessage(m.chat, {
                    document: jpgBuf,
                    mimetype: 'image/jpeg',
                    fileName: jpgFile,
                    caption: `🖼️ iPhone Live Photo — Cover (1/2)\n_Simpan di folder yang sama dengan .mov_`
                }, { quoted: m });

                await new Promise(r => setTimeout(r, 1000));

                await denn.sendMessage(m.chat, {
                    document: movBuf,
                    mimetype: 'video/quicktime',
                    fileName: movFile,
                    caption: `🎥 iPhone Live Photo — Video (2/2)\n_Simpan di folder yang sama dengan .jpg_`
                }, { quoted: m });
            }

            try { await denn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }); } catch (_) {}

        } catch (err) {
            if (wait?.key?.id) try { await denn.sendMessage(m.chat, { delete: wait.key }); } catch (_) {}
            try { await denn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }); } catch (_) {}

            await sendFakeQuoted(denn, m,
                `❌ *GAGAL CONVERT MOTION PHOTO*\n\n\`\`\`${err.message}\`\`\``,
                { title: 'Motion Photo Error', body: 'Gagal' }
            );

        } finally {
            try {
                if (fs.existsSync(sessionDir)) {
                    fs.rmSync(sessionDir, { recursive: true, force: true });
                }
            } catch (_) {}
        }
    }
};