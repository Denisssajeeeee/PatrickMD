# PatrickMD

SCRIPT INI DIBUAT OLEH DENNCODE, INGIN RECODE/RENAME? KASIH CREDIT HARGAI DEVELOPER,

JANGAN HAPUS FILE INI!!!!
HARGAI DEVELOPER YG SUDAH KASIH SC TANPA ENC 100%


## Kebutuhan

- Node.js v20+ (disarankan Node.js v22.5+ supaya sesi otomatis pakai `node:sqlite` WAL; di bawah itu otomatis fallback ke file)
- FFmpeg (untuk fitur stiker, audio, dan video)
- Python 3 (opsional, khusus fitur `fotolive`)
- PM2 (opsional, untuk jalan 24/7 di VPS/panel)


## Cara Install & Jalankan

```bash
git clone https://github.com/Denisssajeeeee/PatrickMD.git
cd PatrickMD
npm install
npm start
```

Jalankan 24/7 pakai PM2:

```bash
npm install -g pm2
pm2 start index.js --name patrickmd
pm2 save
pm2 logs patrickmd
```

Saat pertama kali dijalankan, bot minta nomor WhatsApp untuk pairing code. Masukkan nomor dengan kode negara tanpa `+` atau `0` di depan (contoh: `6281234567890`), lalu masukkan kode pairing yang muncul di terminal ke **Perangkat Tertaut** di WhatsApp.


## Tutorial Install & Settings

1. Setting Dasar & API
[ setting di `./settings.js` ]

Atur nomor owner, nama bot, dan ID channel:

    export const owner = "628xxx"
    export const namabot = "PatrickMD"
    export const namaowner = "DennCode"
    export const idch = "120xxxx@newsletter"

Isi API Key sesuai kebutuhan fitur:

    export const nexadevApiKey = "ISI API DISINI"
    export const apiTermai = "ISI API DISINI"
    export const jereApiKey = "ISI API DISINI"
    export const izzxdApiKey = "ISI API DISINI"
    export const rizkyRohanApiKey = "ISI API DISINI"

    /* API Gemini (Untuk Logika Patrick) */
    export const geminiApiKey = "ISI API DISINI"

2. Settings Pesona / Prompt
[ Settings Pesona / Prompt di `./plugins/ai/patrick-ai.js` dan `./plugins/_logicpatrick.js` ]

[ Logika Prompt Ketika nama patrick dipanggil (`_logicpatrick.js`) ]

    const PATRICK_PROMPT = `TEMPEL PROMPT / PESONA AI MU DISINI `;

[ Logika Ai Patrick (`patrick-ai.js`) ]

    const SYSTEM_PROMPT = `TEMPEL PROMPT AI MU DI SINI`;


## Catatan Sesi & Env Opsional

- Data sesi tersimpan di folder `./session/` (`session.db` beserta backup otomatis `session.db.bak` saat bot aktif).
- Jangan jalankan 2 proses bot bersamaan pada folder `session/` yang sama (sudah ada PID lock otomatis supaya sesi tidak bentrok).
- Env opsional:
  - `SESSION_DRIVER=file` — paksa mode penyimpanan sesi berbasis file JSON.
  - `PATRICK_SESSION_DIR=/path/ke/session` — ubah lokasi folder session.
  - `BAILEYS_LOG_LEVEL=silent` — atur level log Baileys (`silent`, `error`, `warn`, `info`).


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
