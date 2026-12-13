import { getUser, getAllUsers } from '../../lib/userdb.js'
import { sendExtendedLinkPreview } from '../../lib/fakequoted.js'

const menfessDB = new Map()

function digitsOf(jidOrNum) {
    return String(jidOrNum || '').split('@')[0].split(':')[0].replace(/\D/g, '')
}

function sameUser(a, b) {
    const da = digitsOf(a)
    const db = digitsOf(b)
    if (da && db && da === db) return true
    return String(a || '') === String(b || '')
}

function findRegisteredUser(jidOrNum) {
    const direct = getUser(jidOrNum)
    if (direct) return { jid: jidOrNum, data: direct }
    const d = digitsOf(jidOrNum)
    if (!d) return null
    const all = getAllUsers() || {}
    for (const [k, v] of Object.entries(all)) {
        if (digitsOf(k) === d) return { jid: k, data: v }
    }
    const pn = `${d}@s.whatsapp.net`
    const u = getUser(pn)
    if (u) return { jid: pn, data: u }
    return null
}

async function resolveWaJid(denn, numberOrJid) {
    const d = digitsOf(numberOrJid)
    if (!d) return null
    const candidates = [`${d}@s.whatsapp.net`]
    if (String(numberOrJid).includes('@')) candidates.unshift(String(numberOrJid))

    for (const c of candidates) {
        try {
            const res = await denn.onWhatsApp(c)
            const hit = Array.isArray(res) ? res[0] : res
            if (hit && (hit.exists || hit.jid)) {
                return hit.jid || c
            }
        } catch (_) {}
    }
    try {
        const res = await denn.onWhatsApp(d)
        const hit = Array.isArray(res) ? res[0] : res
        if (hit && (hit.exists || hit.jid)) return hit.jid || `${d}@s.whatsapp.net`
    } catch (_) {}
    return null
}

async function sendMenfessText(denn, jid, text) {
    return await sendExtendedLinkPreview(denn, jid, text, {
        title: 'Pesan Anonim Masuk',
        body: 'Privasi terjaga 100%',
        thumbnailUrl: global.thumbnail
    })
}

if (!(global.passiveListeners instanceof Map)) {
    global.passiveListeners = new Map()
}

global.passiveListeners.delete('*_menfess')
global.passiveListeners.set('*_menfess', async (denn, m, body) => {
    try {
        if (!m.quoted || !m.quoted.key || !m.quoted.key.id) return false

        const quotedId = m.quoted.key.id
        const data = menfessDB.get(quotedId)
        if (!data) return false

        const { senderJid, receiverJid } = data
        const currentJid = m.sender

        let target = null
        if (sameUser(currentJid, senderJid)) target = receiverJid
        else if (sameUser(currentJid, receiverJid)) target = senderJid
        else return false

        if (!target) return false

        const resolved = await resolveWaJid(denn, target)
        const sendTo = resolved || target

        const isFromOriginalSender = sameUser(currentJid, senderJid)
        const header = isFromOriginalSender
            ? `📩 *BALASAN ANONIM UNTUKMU*\n\n`
            : `📩 *BALASAN DARI PENERIMA*\n\n`

        const sentMsg = await sendMenfessText(
            denn,
            sendTo,
            `${header}${body}\n\n_Balas (reply) pesan ini untuk membalas lagi secara anonim._`
        )

        if (sentMsg?.key?.id) {
            menfessDB.set(sentMsg.key.id, {
                senderJid: data.senderJid,
                receiverJid: data.receiverJid
            })
        }

        await m.reply('✅ Balasan anonim terkirim.')
        return true
    } catch (e) {
        try { await m.reply(`❌ Gagal kirim balasan anonim.\n_${e?.message || e}_`) } catch (_) {}
        return true
    }
})

export default {
    command: ['menfes', 'menfess', 'confess', 'confes'],
    category: 'anonymous',
    description: 'Kirim pesan anonim ke nomor terdaftar',
    execute: async (denn, m, { prefix, command, text, isOwner }) => {
        if (!text) {
            return m.reply(
                `📩 *MENFESS / CONFESS*\n\n` +
                `Format:\n\`${prefix + command} 628xxxxxxxxxx pesan kamu\`\n\n` +
                `Contoh:\n\`${prefix + command} 6281234567890 Halo, semoga harimu menyenangkan\``
            )
        }

        const match = text.match(/^(\d{10,15})\s+([\s\S]+)$/)
        if (!match) {
            return m.reply(
                `❌ Format salah! Ada spasi antara nomor dan pesan.\nContoh:\n\`${prefix + command} 628xxx Halo\``
            )
        }

        const targetNumber = match[1].trim()
        const pesan = match[2].trim()
        if (!pesan) return m.reply('❌ Pesan tidak boleh kosong.')

        const senderDigits = digitsOf(m.sender)
        if (senderDigits && senderDigits === digitsOf(targetNumber)) {
            return m.reply('❌ Kamu tidak bisa mengirim menfess ke dirimu sendiri.')
        }

        const registered = findRegisteredUser(targetNumber)
        if (!registered && !isOwner) {
            return m.reply('❌ Nomor tersebut belum terdaftar sebagai pengguna bot ini.')
        }

        await m.reply('⏳ Sedang mengirim pesan anonim...')

        try {
            const resolvedJid = await resolveWaJid(denn, targetNumber)
            if (!resolvedJid) {
                return m.reply('❌ Nomor tersebut tidak terdaftar di WhatsApp / tidak bisa di-resolve.')
            }

            const sentMsg = await sendMenfessText(
                denn,
                resolvedJid,
                `📩 *PESAN ANONIM MASUK*\n\n${pesan}\n\n_Balas (reply) pesan ini untuk membalas secara anonim. Identitasmu akan dirahasiakan._`
            )

            if (sentMsg?.key?.id) {
                menfessDB.set(sentMsg.key.id, {
                    senderJid: m.sender,
                    receiverJid: resolvedJid
                })
            }

            await m.reply('✅ Pesan anonim berhasil dikirim!\n\nTunggu balasan dari dia ya.')
        } catch (e) {
            await m.reply(`❌ Gagal mengirim menfess.\n\n_${e?.message || e}_`)
        }
    }
}
