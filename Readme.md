<div align="center">

```text
┌─────────────────────────────────────────────────────────────┐
│  PatrickMD ── v2.5.0                                        │
│  WhatsApp Multi-Device Bot • ESM Split Plugins              │
│  Powered by @rexxhayanasi/elaina-baileys                    │
└─────────────────────────────────────────────────────────────┘
```

<p align="center">
<img src="https://img.shields.io/badge/Node.js-%3E%3D20-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js Version" />
<img src="https://img.shields.io/badge/Module-ESM-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="ESM" />
<img src="https://img.shields.io/badge/Engine-Elaina--Baileys-7F5AF0?style=flat-square&logo=whatsapp&logoColor=white" alt="Elaina Baileys" />
<img src="https://img.shields.io/badge/Session-SQLite%20WAL%20%2F%20File-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="Session Store" />
<img src="https://img.shields.io/badge/Source-100%25%20No%20Enc-22C55E?style=flat-square" alt="No Enc" />
</p>

</div>

> **Catatan Developer:** Script ini dibuat oleh **DennCode** dan dibagikan 100% tanpa enkripsi. Jika ingin recode atau rename, tetap cantumkan credit dan jangan hapus file ini.

## Tentang PatrickMD

PatrickMD adalah bot WhatsApp Multi-Device berbasis Node.js (`ESM`) menggunakan [`@rexxhayanasi/elaina-baileys`](https://github.com/rexxzyid/elaina-baileys). Seluruh fitur dibagi secara modular ke dalam 395 plugin command (23 kategori) ditambah 3 listener otomatis, dengan sistem penyimpanan sesi dual-driver (`node:sqlite` WAL + fallback file JSON) untuk menjaga bot tetap stabil saat dijalankan 24/7.

## Fitur Utama

| Fitur | Keterangan |
| :--- | :--- |
| Arsitektur Plugin Split | 395 plugin command di 23 kategori + 3 listener otomatis (`_afk.js`, `_callnotifier.js`, `_logicpatrick.js`), mendukung hot-reload lewat `.reload` tanpa putus sesi. |
| Penyimpanan Sesi Dual-Driver | Memakai `node:sqlite` mode WAL di Node.js v22.5+ (otomatis fallback ke file JSON di bawah versi itu), migrasi creds/key lama, `PRAGMA quick_check`, dan auto-recovery dari `session.db.bak`. |
| Stabilitas 24/7 & Anti-Bentrok | Single-instance PID lock (`.patrick.pid.lock`), verifikasi `401` sementara sebelum purge, cooldown `440`, watchdog socket pairing-safe, dan `gracefulShutdown` untuk PM2. |
| Anti Bad MAC & Auto-Heal Signal | Filter noise `libsignal` serta reset bedah sesi Signal per-alamat saat `Bad MAC` berulang (`>= 3x` dalam 60 detik) tanpa menghapus `creds` atau sesi peer lain. |
| Anti-Buffer Sesi & Offline Catch-Up | Draining batch offline stanza + ACK status otomatis lewat `lib/offlineSync.js` serta filter timestamp di `handler.js` agar pesan lama saat restart tidak membanjiri command. |
| AI Patrick & Listener Otomatis | Respon otomatis saat nama bot/Patrick disebut (`_logicpatrick.js`), deteksi mention user AFK (`_afk.js`), dan notifikasi panggilan masuk ke owner (`_callnotifier.js`). |

## Struktur Direktori

```text
PatrickMD/
├── index.js                # Entrypoint socket, pairing, watchdog, anti-Bad-MAC & shutdown
├── handler.js              # Loader plugin, parser pesan, gate anti-buffer & permission
├── settings.js             # Konfigurasi owner, nama bot, channel, API key & pesan default
├── package.json            # Metadata ESM & daftar dependensi
├── .npmrc                  # Konfigurasi npm (legacy-peer-deps=true)
├── .gitignore              # Pengecualian node_modules, session, temp, db & log
├── lib/
│   ├── store.js            # Session store (node:sqlite WAL / file), cache LRU & backup
│   ├── offlineSync.js      # Penarik batch offline stanza & ACK status otomatis
│   ├── database.js         # Penyimpanan database utama (main_db.json)
│   ├── userdb.js           # Data user terdaftar & limit
│   ├── premiumdb.js        # Data user premium
│   ├── blacklist.js        # Data blacklist user/grup
│   ├── rpg.js              # Data game RPG
│   ├── fakequoted.js       # Helper pengiriman pesan dengan fake quoted & canvas
│   ├── messagebuilder.js   # Builder pesan interaktif & tombol
│   └── ...                 # Helper scraper, downloader, exif stiker, dll
├── plugins/                # Seluruh plugin per kategori + listener _*.js
├── database/               # File JSON database bot (users, rpg, store, chats, dll)
├── json/                   # Data statis soal game (family100, tebakgambar, dll)
├── media/                  # Aset gambar, audio & video bawaan menu
├── scripts/                # Script pendukung (motionphoto.py)
├── session/                # Folder sesi WhatsApp (otomatis dibuat saat start)
└── temp/                   # Folder file sementara (otomatis dibersihkan saat boot)
```

## Kebutuhan Sistem

- **Node.js** v20+ (disarankan **v22.5+** agar `node:sqlite` WAL aktif otomatis)
- **Git** & **npm**
- **FFmpeg** (untuk fitur stiker, audio, dan konversi video)
- **Python 3** (opsional, khusus untuk fitur `fotolive` / Motion Photo)
- **PM2** (opsional, disarankan untuk deployment 24/7 di VPS/panel)

## Instalasi & Menjalankan Bot

**1. Clone repository & install dependensi**

```bash
git clone https://github.com/Denisssajeeeee/PatrickMD.git
cd PatrickMD
npm install
```

> **Catatan VPS / Server Ringan:** Jika `npm install` gagal saat Puppeteer mengunduh Chromium, jalankan:
> ```bash
> PUPPETEER_SKIP_DOWNLOAD=true npm install
> ```

**2. Jalankan secara lokal**

```bash
npm start
# atau
node index.js
```

**3. Jalankan 24/7 dengan PM2**

```bash
npm install -g pm2
pm2 start index.js --name patrickmd
pm2 save
pm2 startup
```

Perintah PM2 yang sering dipakai:

```bash
pm2 logs patrickmd                  # Cek log real-time
pm2 restart patrickmd --update-env  # Restart setelah edit settings atau pull update
pm2 stop patrickmd                  # Hentikan bot dengan bersih
```

**4. Login Pairing Code**

1. Pada run pertama tanpa sesi, terminal akan meminta input nomor WhatsApp (`Masukan Nomor WhatsApp :`).
2. Masukkan nomor format internasional tanpa `+` atau `0` di depan (contoh: `6281234567890`).
3. Kode pairing (`DENNCODE` / 8 karakter) akan tampil di terminal.
4. Buka WhatsApp di HP → **Perangkat Tertaut** → **Tautkan Perangkat** → **Tautkan dengan nomor telepon**, lalu masukkan kode tersebut.

## Konfigurasi

### 1. Pengaturan Bot & API (`./settings.js`)

Atur identitas bot, owner, channel, dan perilaku dasar:

```js
export const owner = "628xxx"               // Nomor owner utama (tanpa + / @s.whatsapp.net)
export const namabot = "PatrickMD"          // Nama bot
export const namaowner = "DennCode"         // Nama owner
export const idch = "120xxxx@newsletter"    // ID WhatsApp Channel (opsional)
export const autotyping = false             // Efek mengetik sebelum balas pesan
export const randomreact = false            // React emoji acak saat command dijalankan
export const autoreadsw = false             // Auto lihat story/status WhatsApp
export const autolikesw = false             // Auto react story/status WhatsApp
export const stickerPackname = "PatrickMD"  // Nama pack stiker
export const stickerAuthor = "Whatsapp Bot" // Author stiker
```

Pengaturan store, donasi Saweria, dan media menu:

```js
global.jpmDelay = 3000
global.jpmchDelay = 3000

export const saweriaUrl = 'https://saweria.co/denncode'
export const saweriaChannelId = '120363xxxxxx@newsletter'

export const fotomenu = "https://c.termai.cc/i109/TdV6.jpg"
export const linkMenu = "https://c.termai.cc/i109/TdV6.jpg"
export const thumbnail = "https://c.termai.cc/i144/YWxOC.jpg"
```

Pengaturan API Key dan base URL provider:

```js
export const baseTermai = "https://api.termai.cc/api"
export const jereBaseUrl = "https://api.jerexd.my.id"
export const izzxdBaseUrl = "https://api.izzxd.my.id"
export const nexadevBaseUrl = "https://api.nexadev.my.id"
export const rizkyRohanBaseUrl = "https://rizkyrohan.ai.id"

export const nexadevApiKey = "Isi Api Mu"
export const apiTermai = "Isi Api Mu"
export const jereApiKey = "Isi Api Mu"
export const izzxdApiKey = "Isi Api Mu"
export const rizkyRohanApiKey = "Isi Api Mu"

/* API Gemini (Untuk Logika Patrick) */
export const geminiApiKey = "Api Opsional"
```

| Field | Fungsi |
| :--- | :--- |
| `owner` | Nomor owner utama yang mendapat akses penuh seluruh fitur owner. |
| `namabot` / `namaowner` | Nama tampilan bot & owner pada menu dan log terminal. |
| `idch` | ID newsletter/channel default untuk attribution/info. |
| `autotyping` / `randomreact` | Toggle indikator mengetik otomatis dan reaksi emoji acak. |
| `autoreadsw` / `autolikesw` | Toggle auto view dan auto react pada status WhatsApp masuk. |
| `stickerPackname` / `stickerAuthor` | Metadata EXIF default saat membuat stiker. |
| `*ApiKey` / `*BaseUrl` | Kunci & endpoint REST API eksternal untuk fitur AI, downloader, maker, dan tools. |
| `msg` | Objek template pesan guard (`wait`, `owner`, `group`, `admin`, `botadmin`, `private`, `limit`). |

### 2. Pesona & Prompt AI Patrick

Untuk mengubah kepribadian AI Patrick, edit dua file berikut:

- **Auto-response saat nama Patrick/bot dipanggil** (`./plugins/_logicpatrick.js`):

```js
const PATRICK_PROMPT = `TEMPEL PROMPT / PESONA AI MU DISINI`;
```

- **Command chat AI Patrick** (`./plugins/ai/patrick-ai.js`):

```js
const SYSTEM_PROMPT = `TEMPEL PROMPT AI MU DI SINI`;
```

## Daftar Kategori Plugin

Seluruh plugin berada di `./plugins/` dan dimuat otomatis saat startup:

| Kategori | Jumlah File | Contoh Command |
| :--- | :---: | :--- |
| `ai` | 11 | `chatgpt`, `claude`, `blackbox`, `grokai`, `spongebob`, `cat` |
| `anime` | 11 | `otakudesu`, `animesearch`, `waifu`, `husbu`, `neko`, `animequote` |
| `anonymous` | 1 | `menfes` |
| `convert` | 9 | `toimg`, `tomp3`, `tomp4`, `topdf`, `removebg`, `tourl`, `tts`, `fotolive` |
| `downloader` | 13 | `tiktok`, `instagram`, `facebook`, `ytmp3`, `ytmp4`, `play`, `spotify`, `mediafire`, `aio` |
| `fun` | 30 | `khodam`, `zodiak`, `jodoh`, `truth`, `dare`, `suit`, `pantun`, `rate` |
| `game` | 13 | `family100`, `tebakgambar`, `siapakahaku`, `susunkata`, `asahotak`, `caklontong`, `math` |
| `group` | 29 | `antilink`, `antibadword`, `antiswgc`, `antitagsw`, `hidetag`, `add`, `demote`, `setwelcome` |
| `info` | 13 | `botstat`, `infobot`, `gempa`, `limit`, `listfitur`, `donate` |
| `islamic` | 19 | `asmaulhusna`, `doaharian`, `dzikir`, `hadist`, `jadwalsholat` |
| `komik` | 2 | `komik`, `comicsearch` |
| `main` | 16 | `daftar`, `menu`, `menuall`, `afk`, `delete`, `idgc`, `idch` |
| `maker` | 54 | `fakecall`, `fakechannel`, `faketiktok`, `carbon`, `applemusic`, `igprofile`, `topglobal` |
| `movie` | 6 | `donghubsearch`, `donghubdetail`, `donghubepisode`, `dracin`, `melolo` |
| `owner` | 39 | `reload`, `restart`, `mode`, `addowner`, `addprem`, `ban`, `addbl`, `botsettings`, `eval`, `exec` |
| `panel` | 3 | `cadmin`, `createpanel`, `1gb` |
| `rich` | 6 | `2048`, `blockblast`, `flappy`, `slot`, `tictactoe`, `music` |
| `rpg` | 35 | `adventure`, `berburu`, `bank`, `absen`, `bonus` |
| `search` | 24 | `apkpure`, `infocuaca`, `cekdollar`, `define` |
| `stalker` | 9 | `stalkml`, `ffstalk`, `igstalk`, `ttstalk`, `ghstalk`, `stalkroblox`, `stalkch`, `checkban` |
| `sticker` | 8 | `stiker`, `wm`, `qc`, `brat`, `bratvid`, `emojimix`, `stickeraudio` |
| `store` | 12 | `addproduk`, `listproduk`, `addseller`, `done`, `jpm`, `jpmch` |
| `tools` | 32 | `cekip`, `ceknomor`, `rch2`, `base64dec`, `calc`, `getinfo` |

**Listener Otomatis (`plugins/_*.js`):**
- `_afk.js` — mendeteksi mention atau reply ke pengguna yang sedang AFK.
- `_callnotifier.js` — mengirim notifikasi panggilan masuk beserta info nomor/perangkat ke owner.
- `_logicpatrick.js` — auto-respon saat chat menyebut kata pemicu (`bot`, `patrick`, `patrickmd`).

## Command Dasar & Owner

| Command | Akses | Fungsi |
| :--- | :--- | :--- |
| `.daftar <nama> <umur>` | Semua User | Registrasi user baru sebelum memakai fitur bot (kecuali owner). |
| `.menu` / `.menuall` / `.listfitur` | Terdaftar | Menampilkan menu utama dan daftar seluruh fitur yang tersedia. |
| `.botstat` | Terdaftar | Menampilkan status bot, runtime, dan informasi server. |
| `.reload` / `.r` | Owner | Memuat ulang semua plugin tanpa memutus koneksi WhatsApp. |
| `.restart` | Owner | Menjalankan `gracefulShutdown(0)` agar PM2 me-restart dengan sesi aman. |
| `.mode <public\|self>` | Owner | Mengatur mode akses bot untuk publik atau khusus owner. |
| `.addowner` / `.delowner` | Owner | Menambah atau menghapus owner tambahan secara dinamis. |
| `.addprem` / `.delprem` | Owner | Mengelola akses pengguna premium. |
| `.ban` / `.unban` / `.addbl` / `.unbl` | Owner | Memblokir atau membuka blokir user maupun grup. |

## Environment Variables

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `SESSION_DRIVER` | `sqlite` (otomatis) | Isi `file` jika ingin memaksa driver penyimpanan sesi berbasis JSON. |
| `PATRICK_SESSION_DIR` | `./session` | Mengubah lokasi folder penyimpanan sesi WhatsApp. |
| `BAILEYS_LOG_LEVEL` | `silent` | Level log pino Baileys (`silent`, `error`, `warn`, `info`). |
| `PUPPETEER_SKIP_DOWNLOAD` | `-` | Set `true` saat `npm install` jika tidak ingin mengunduh Chromium. |

## Menambah Plugin Baru

Buat file `.js` baru di salah satu subfolder `./plugins/<kategori>/` menggunakan format ESM:

```js
export default {
    command: ['tes', 'coba'],
    category: 'tools',
    // owner: true,      // khusus owner
    // groupOnly: true,  // khusus dalam grup
    // premium: true,    // khusus user premium
    execute: async (denn, m, { args, text, prefix, command, isOwner, isPremium, mime, qmsg, checkAdmin, getTarget, botNumber }) => {
        await m.reply(`Halo! Command: ${prefix + command}`);
    }
};
```

Setelah disimpan, jalankan `.reload` di WhatsApp (atau restart bot) agar command langsung aktif.

## Troubleshooting

| Masalah | Solusi |
| :--- | :--- |
| Bot tidak merespons command user lain | Cek apakah mode masih `self` (ubah via `.mode public`), atau user belum `.daftar <nama> <umur>`. |
| Error `440 connectionReplaced` | Pastikan tidak ada proses Node/PM2 lain yang memakai folder `session/` atau akun WhatsApp yang sama. |
| Error `401 loggedOut` / `516` terus-menerus | Hapus isi folder `session/` lalu jalankan ulang bot untuk meminta kode pairing baru. |
| `rate-overlimit` saat pairing code | Hentikan bot dan tunggu 15–30 menit sebelum meminta kode pairing lagi. |
| `npm install` gagal download Chromium | Jalankan `PUPPETEER_SKIP_DOWNLOAD=true npm install`. |
| Muncul `Bad MAC` saat pesan masuk | Terjadi sementara saat sesi pengirim berubah; bot otomatis menyaring noise log dan mereset sesi Signal peer tersebut jika berulang `>= 3x` dalam 60 detik. |

## Credits & Thanks To

Terima kasih kepada semua pihak yang telah berkontribusi pada **PatrickMD**:

### Contributors

| Role | Nama |
| :--- | :--- |
| Developer | **DennCode** |
| Best Friend | Sandi Setiawan |
| Partner | Agatha |
| Partner | Dapszz |
| Contributor | [habNoir](https://github.com/habNoir) |

### Library

- [`@rexxhayanasi/elaina-baileys`](https://github.com/rexxzyid/elaina-baileys) — WhatsApp Baileys by RexxHayanasi

### API Endpoints

- `termai.cc` — Rest API by TermA
- `api.jerexd.my.id` — Rest API by Jerexd
- `api.nexadev.my.id` — Rest API by NexaDev
- `api.varhad.me` — Rest API by Varhad
- `api.izzxd.my.id` — Rest API by izzxd
- `apiii-xrina.my.id` — Rest API by Xrina

### Scrapers

- **kyu** — [WhatsApp Channel](https://whatsapp.com/channel/0029Vb7gcbuLdQelWzrTzD3D)
- **NotZack** — [WhatsApp Channel](https://whatsapp.com/channel/0029VbCOihwFCCoTtsKHkt0E)
- **Razeerh** — [WhatsApp Channel](https://whatsapp.com/channel/0029VbCN4sQLo4hhDCkOHX1m)
- **xyrcodex** — [WhatsApp Channel](https://whatsapp.com/channel/0029VbC9e6uJuyA7imAqmc42)
- **HaidarApis** — [WhatsApp Channel](https://whatsapp.com/channel/0029Vb8Bvco96H4ZFH0FyU30)
- **HilmanXD** — [WhatsApp Channel](https://whatsapp.com/channel/0029VbAYjQgKrWQulDTYcg2K)

<div align="center">

─────────────────────────────────────────────────────────────

*© DennCode — Hargai Developer, Jangan Hapus Credit.*

─────────────────────────────────────────────────────────────

</div>
