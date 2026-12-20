import { generateWAMessageFromContent, generateMessageIDV2 } from '@rexxhayanasi/elaina-baileys'
import { sendFakeQuoted } from '../../lib/fakequoted.js'

async function sendIdWithCopy(denn, m, { title, bodyLines, copyItems }) {
  const bodyText = bodyLines.join('\n')
  const buttons = (copyItems || []).map((item) => ({
    name: 'cta_copy',
    buttonParamsJson: JSON.stringify({
      display_text: item.label,
      copy_code: item.code,
      id: `copy_${item.code}`.slice(0, 30)
    })
  }))

  try {
    const interactiveMessage = {
      body: { text: bodyText },
      footer: { text: global.namabot || 'PatrickMD' },
      nativeFlowMessage: {
        buttons:
          buttons.length > 0
            ? buttons
            : [
                {
                  name: 'cta_copy',
                  buttonParamsJson: JSON.stringify({
                    display_text: 'Copy',
                    copy_code: copyItems?.[0]?.code || ''
                  })
                }
              ]
      }
    }

    const msg = generateWAMessageFromContent(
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
      { userJid: denn.user?.id || denn.user?.lid }
    )

    await denn.relayMessage(m.chat, msg.message, {
      messageId: msg.key?.id || generateMessageIDV2(denn.user?.id),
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
    })
    return true
  } catch (_) {
    try {
      await denn.relayMessage(
        m.chat,
        {
          viewOnceMessage: {
            message: {
              interactiveMessage: {
                body: { text: bodyText },
                footer: { text: global.namabot || 'PatrickMD' },
                nativeFlowMessage: { buttons }
              }
            }
          }
        },
        {}
      )
      return true
    } catch {
      await sendFakeQuoted(denn, m, bodyText, { title: title || 'ID Channel' })
      return false
    }
  }
}

export default {
  command: ['idch', 'cekidch'],
  category: 'main',
  help: ['<link channel>'],
  execute: async (denn, m, { prefix, command, text }) => {
    if (!text) {
      if (String(m.chat || '').endsWith('@newsletter')) {
        return sendIdWithCopy(denn, m, {
          title: 'ID Channel',
          bodyLines: [
            `*ID CHANNEL INI*`,
            '',
            `ID: \`${m.chat}\``,
            '',
            `_Tekan tombol Copy di bawah._`
          ],
          copyItems: [{ label: 'Copy ID Channel', code: m.chat }]
        })
      }
      return sendFakeQuoted(
        denn,
        m,
        `*CEK ID CHANNEL*\n\nFormat:\n\`${prefix}${command} <link_channel>\`\n\nContoh:\n\`${prefix}${command} https://whatsapp.com/channel/0029Vb...\``,
        { title: 'Cek ID Channel', body: 'Masukkan link' }
      )
    }

    let inviteCode = text.trim()
    const match = text.match(/whatsapp\.com\/channel\/([a-zA-Z0-9_-]+)/i)
    if (match) inviteCode = match[1]

    await sendFakeQuoted(denn, m, 'Mengambil data channel...', {
      title: 'Cek ID Channel',
      body: 'Loading'
    }).catch(() => null)

    try {
      if (typeof denn.newsletterMetadata !== 'function') {
        throw new Error('newsletterMetadata tidak tersedia di Baileys ini')
      }
      const metadata = await denn.newsletterMetadata('invite', inviteCode)
      if (!metadata?.id) throw new Error('Metadata kosong / link expired')

      return sendIdWithCopy(denn, m, {
        title: 'ID Channel',
        bodyLines: [
          `*ID CHANNEL*`,
          '',
          `Nama : ${metadata.name || '-'}`,
          `ID   : \`${metadata.id}\``,
          `Kode : \`${inviteCode}\``,
          '',
          `_Tekan tombol untuk menyalin._`
        ],
        copyItems: [
          { label: 'Copy ID Channel', code: metadata.id },
          { label: 'Copy Kode Invite', code: inviteCode }
        ]
      })
    } catch (e) {
      return sendIdWithCopy(denn, m, {
        title: 'ID Channel',
        bodyLines: [
          `*Kode Invite*`,
          '',
          `\`${inviteCode}\``,
          '',
          `Catatan: ${e.message || e}`,
          '',
          `_Tombol copy kode invite._`
        ],
        copyItems: [{ label: 'Copy Kode Invite', code: inviteCode }]
      })
    }
  }
}
