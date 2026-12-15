# PatrickMD

SCRIPT INI DIBUAT OLEH DENNCODE, INGIN RECODE/RENAME? KASIH CREDIT HARGAI DEVELOPER,

JANGAN HAPUS FILE INI!!!!
HARGAI DEVELOPER YG SUDAH KASIH SC TANPA ENC 100%


## Tentang PatrickMD

PatrickMD adalah bot WhatsApp Multi-Device berbasis Node.js (ESM) menggunakan `@rexxhayanasi/elaina-baileys`. Sistem fitur memakai model modular plugin per kategori (395 plugin command di 23 kategori + 3 listener otomatis) dengan penyimpanan sesi dual-driver (`node:sqlite` WAL + fallback file JSON) yang dirancang untuk jalan stabil 24/7.


## Kebutuhan Sistem

- **Node.js** v20+ (disarankan **v22.5+** agar `node:sqlite` aktif otomatis; di bawah versi itu otomatis pakai mode file JSON)
- **Git** & **npm**
- **FFmpeg** (untuk fitur stiker, audio, dan konversi video)
- **Python 3** (opsional, khusus untuk fitur `fotolive` / Motion Photo)
- **PM2** (opsional, disarankan kalau bot dijalankan 24/7 di VPS atau panel)


## Struktur Direktori

```text
PatrickMD/
├── index.js            # Entrypoint socket, pairing, watchdog, anti-Bad-MAC & shutdown
├── handler.js          # Loader plugin, parser pesan, gate anti-buffer & permission
├── settings.js         # Pengaturan owner, nama bot, channel, API key & pesan default
├── package.json        # Daftar dependensi (ESM / "type": "module")
├── .npmrc              # Konfigurasi npm (legacy-peer-deps=true)
├── .gitignore          # Pengecualian node_modules, session, temp, db & log
├── lib/
│   ├── store.js        # Session store (node:sqlite WAL / file), cache LRU & backup
│   ├── offlineSync.js  # Penarik batch offline stanza & ACK status otomatis
│   ├── database.js     # Penyimpanan database utama (main_db.json)
│   ├── userdb.js       # Data user terdaftar & limit
│   ├── premiumdb.js    # Data user premium
│   ├── blacklist.js    # Data blacklist user/grup
│   ├── rpg.js          # Data game RPG
│   ├── fakequoted.js   # Helper pengiriman pesan dengan fake quoted & canvas
│   ├── messagebuilder.js # Builder pesan interaktif & tombol
│   └── ...             # Helper scraper, downloader, exif stiker, dll
├── plugins/            # Semua fitur bot dibagi per kategori + listener _*.js
├── database/           # File JSON database bot (users, rpg, store, chats, dll)
├── json/               # Data statis soal game (family100, tebakgambar, dll)
├── media/              # Aset gambar/audio/video bawaan menu
├── scripts/            # Script pendukung (motionphoto.py)
├── session/            # Folder sesi WhatsApp (otomatis dibuat saat start)
└── temp/               # Folder file sementara (otomatis dibersihkan saat boot)
```


## Cara Install & Jalankan

### 1. Install Biasa (Lokal / VPS)

```bash
git clone https://github.com/Denisssajeeeee/PatrickMD.git
cd PatrickMD
npm install
npm start
```

> Jika `npm install` gagal saat Puppeteer mencoba mengunduh Chromium (umumnya di VPS/server ringan atau koneksi terbatas), jalankan:
> ```bash
> PUPPETEER_SKIP_DOWNLOAD=true npm install
> ```

### 2. Jalankan 24/7 dengan PM2 (Disarankan untuk Server)

```bash
npm install -g pm2
pm2 start index.js --name patrickmd
pm2 save
pm2 startup
```

Perintah PM2 yang sering dipakai:

```bash
pm2 logs patrickmd                  # Cek log real-time
pm2 restart patrickmd --update-env  # Restart setelah edit settings / pull update
pm2 stop patrickmd                  # Hentikan bot dengan bersih
```

### 3. Login Pairing Code

Saat pertama kali dijalankan tanpa sesi:
1. Terminal akan meminta input nomor WhatsApp bot (`Masukan Nomor WhatsApp :`).
2. Masukkan nomor dengan kode negara tanpa `+` atau `0` di depan (contoh: `6281234567890`).
3. Kode pairing akan muncul di terminal (kode custom `DENNCODE`).
4. Buka WhatsApp di HP -> **Perangkat Tertaut** -> **Tautkan Perangkat** -> **Tautkan dengan nomor telepon**, lalu masukkan kode tersebut.


## Tutorial Install & Settings

### 1. Setting Dasar & API (`./settings.js`)

Atur identitas bot, owner, channel, dan perilaku dasar:

```js
export const owner = "628xxx"               // Nomor owner utama (tanpa + / @s.whatsapp.net)
export const namabot = "PatrickMD"          // Nama bot
export const namaowner = "DennCode"         // Nama owner
export const idch = "120xxxx@newsletter"    // ID channel WhatsApp (opsional)
export const autotyping = false             // Efek mengetik sebelum balas pesan
export const randomreact = false            // React emoji acak pada command
export const autoreadsw = false             // Auto lihat story/status WhatsApp
export const autolikesw = false             // Auto react story/status WhatsApp
export const stickerPackname = "PatrickMD"  // Nama pack stiker
export const stickerAuthor = "Whatsapp Bot" // Author stiker
```

Pengaturan store, donasi Saweria, dan gambar menu/thumbnail:

```js
global.jpmDelay = 3000
global.jpmchDelay = 3000

export const saweriaUrl = 'https://saweria.co/denncode'
export const saweriaChannelId = '120363xxxxxx@newsletter'

export const fotomenu = "https://c.termai.cc/i109/TdV6.jpg"
export const linkMenu = "https://c.termai.cc/i109/TdV6.jpg"
export const thumbnail = "https://c.termai.cc/i144/YWxOC.jpg"
```

Setting API Key (`./settings.js`):

    export const nexadevApiKey = "ISI API DISINI"
    export const apiTermai = "ISI API DISINI"
    export const jereApiKey = "ISI API DISINI"
    export const izzxdApiKey = "ISI API DISINI"
    export const rizkyRohanApiKey = "ISI API DISINI"

    /* API Gemini (Untuk Logika Patrick) */
    export const geminiApiKey = "ISI API DISINI"

Domain base URL masing-masing provider (`jereBaseUrl`, `izzxdBaseUrl`, `nexadevBaseUrl`, `rizkyRohanBaseUrl`, `baseTermai`) serta template pesan error/guard (`export const msg = { ... }`) juga bisa disesuaikan di `./settings.js`.

### 2. Settings Pesona / Prompt

[ Settings Pesona / Prompt di `./plugins/ai/patrick-ai.js` dan `./plugins/_logicpatrick.js` ]

[ Logika Prompt Ketika nama patrick dipanggil (`_logicpatrick.js`) ]

    const PATRICK_PROMPT = `TEMPEL PROMPT / PESONA AI MU DISINI `;

[ Logika Ai Patrick (`patrick-ai.js`) ]

    const SYSTEM_PROMPT = `TEMPEL PROMPT AI MU DI SINI`;


## Daftar Kategori Plugin

Semua plugin berada di folder `./plugins/` dan dimuat otomatis saat bot menyala:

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
- `_afk.js` — deteksi mention/reply ke user yang sedang AFK.
- `_callnotifier.js` — notifikasi panggilan masuk ke owner beserta info nomor/perangkat.
- `_logicpatrick.js` — auto-respon saat pesan menyebut kata pemicu (`bot`, `patrick`, `patrickmd`).


## Command Dasar & Owner

- **Pendaftaran user:** pengguna baru wajib daftar dulu lewat `.daftar <nama> <umur>` sebelum memakai fitur lain (kecuali owner).
- **Navigasi:** `.menu`, `.menuall`, `.listfitur`, `.botstat`.
- **Owner & maintenance:**
  - `.reload` / `.r` — muat ulang seluruh plugin tanpa memutus sesi WhatsApp.
  - `.restart` — matikan proses secara aman (`gracefulShutdown`) agar PM2 me-restart tanpa konflik sesi.
  - `.mode` — ubah mode bot (`public` / `self`).
  - `.addowner`, `.delowner`, `.addprem`, `.delprem`, `.ban`, `.unban`, `.addbl`, `.unbl`.


## Stabilitas Sesi 24/7 & Environment Variables

Bagian sesi dan antrean pesan sudah dirancang supaya aman dipakai jangka panjang di PM2/VPS:

- **Dual-driver session (`./session/`):** pada Node.js v22.5+, sesi disimpan di `session/session.db` (`node:sqlite` WAL mode) dan otomatis memigrasikan file `creds.json`/key lama jika ada. Saat startup dicek dengan `PRAGMA quick_check` dan dipulihkan otomatis dari `session.db.bak` jika korup. Backup snapshot atomik dijalankan saat connect dan setiap 6 jam.
- **Single-instance PID lock:** membuat `session/.patrick.pid.lock` supaya tidak ada dua proses bot berjalan bersamaan memakai folder sesi yang sama (mencegah error `440 connectionReplaced` dan `401`).
- **Anti-buffer pesan lama:** saat bot baru menyala atau reconnect, `handler.js` dan `lib/offlineSync.js` menyaring pesan dengan timestamp lama (> 60 detik atau sebelum socket siap), sementara mapping LID↔PN tetap disimpan.
- **Anti Bad MAC & Signal auto-heal:** jika alamat Signal tertentu memicu error `Bad MAC` berulang (>= 3 kali dalam 60 detik), bot otomatis menghapus entri sesi Signal untuk alamat tersebut saja tanpa menyentuh `creds` atau sesi peer lain agar Baileys membentuk ulang sesi bersih.
- **Watchdog & graceful shutdown:** mengecek socket half-open/zombie tiap 60 detik tanpa mengganggu proses pairing awal, dan menyimpan `creds` + database secara bersih saat `SIGINT`/`SIGTERM`/`.restart`.

**Environment Variables Opsional:**

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `SESSION_DRIVER` | `sqlite` (auto) | Isi `file` jika ingin memaksa driver file JSON |
| `PATRICK_SESSION_DIR` | `./session` | Ubah lokasi folder penyimpanan sesi |
| `BAILEYS_LOG_LEVEL` | `silent` | Level log pino Baileys (`silent`, `error`, `warn`, `info`) |
| `PUPPETEER_SKIP_DOWNLOAD` | - | Set `true` saat `npm install` jika tidak butuh download Chromium |


## Menambah Plugin Baru

Buat file `.js` baru di salah satu subfolder `./plugins/<kategori>/` dengan format ESM:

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

Setelah file disimpan, jalankan `.reload` di WhatsApp (atau restart bot) agar command langsung aktif.


## Troubleshooting

- **Bot tidak merespons command dari user lain:** cek apakah bot dalam mode `self` (ubah via `.mode public`), atau user belum `.daftar <nama> <umur>`.
- **Error `440 connectionReplaced`:** pastikan tidak ada proses Node/PM2 lain yang memakai folder `session/` atau akun WhatsApp yang sama.
- **Error `401 loggedOut` / `516` terus-menerus:** hapus isi folder `session/` lalu jalankan ulang bot untuk pairing code baru.
- **Rate limit pairing code (`rate-overlimit`):** hentikan bot, tunggu 15–30 menit sebelum meminta pairing code lagi.
- **`npm install` gagal download Chromium:** jalankan `PUPPETEER_SKIP_DOWNLOAD=true npm install`.
- **Log `Bad MAC` saat pesan masuk:** biasanya terjadi sementara setelah reset sesi atau ganti perangkat pengirim; bot akan menyaring noise log dan otomatis mereset sesi Signal peer yang bermasalah jika berulang.


THANKS TO

Terima kasih kepada semua pihak yang telah berkontribusi pada PatrickMD:

CONTRIBUTORS
Developer      : DennCode
Best Friend    : Sandi Setiawan
Partner        : Agatha
Partner        : Dapszz
Contributor    : habNoir (https://github.com/habNoir)

LIBRARIES
- @rexxhayanasi/elaina-baileys
  WhatsApp Baileys — by RexxHayanasi

API ENDPOINT
- termai.cc
  Rest Api — by TermA
- api.jerexd.my.id
  Rest Api — by Jerexd
- api.nexadev.my.id
  Rest Api — by NexaDev
- api.nexadev.my.id
  Rest Api — by NexaDev
- api.varhad.me
  Rest Api — by Varhad
- api.izzxd.my.id
  Rest Api — by izzxd
- apiii-xrina.my.id
  Rest Api — by Xrina

SCRAPER
- kyu
  Channel : https://whatsapp.com/channel/0029Vb7gcbuLdQelWzrTzD3D
- NotZack
  Channel : https://whatsapp.com/channel/0029VbCOihwFCCoTtsKHkt0E
- Razeerh
  Channel : https://whatsapp.com/channel/0029VbCN4sQLo4hhDCkOHX1m
- xyrcodex
  Channel : https://whatsapp.com/channel/0029VbC9e6uJuyA7imAqmc42
- HaidarApis
  Channel : https://whatsapp.com/channel/0029Vb8Bvco96H4ZFH0FyU30
- HilmanXD
  Channel : https://whatsapp.com/channel/0029VbAYjQgKrWQulDTYcg2K


© DENNCODE — HARGAI DEVELOPER, JANGAN HAPUS CREDIT.
