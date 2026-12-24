import { stripHeaderChars } from '../security.js'

export function createConsoleEmailProvider(logger) {
  return {
    name: 'console',
    async send({ to, subject, template }) {
      logger.info('email_console_sent', {
        template,
        subject: stripHeaderChars(subject),
        hasRecipient: Boolean(to),
      })
      return { id: 'console' }
    },
  }
}

export function createBrevoEmailProvider(config) {
  return {
    name: 'brevo',
    async send({ to, subject, text, html, ics }) {
      if (!config.BREVO_API_KEY || !config.EMAIL_FROM_ADDRESS) {
        throw new Error('Brevo email provider is not configured')
      }
      const body = {
        sender: {
          name: stripHeaderChars(config.EMAIL_FROM_NAME || 'Ismail Software House'),
          email: stripHeaderChars(config.EMAIL_FROM_ADDRESS),
        },
        to: [{ email: stripHeaderChars(to) }],
        subject: stripHeaderChars(subject),
        textContent: text,
        htmlContent: html,
      }
      if (ics?.content) {
        body.attachment = [
          {
            name: stripHeaderChars(ics.name || 'consultation.ics'),
            content: Buffer.from(ics.content, 'utf8').toString('base64'),
          },
        ]
      }
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'api-key': config.BREVO_API_KEY,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) {
        throw new Error(`Brevo returned HTTP ${response.status}`)
      }
      const data = await response.json().catch(() => ({}))
      return { id: data?.messageId || 'brevo' }
    },
  }
}

export function createEmailProvider(config, logger) {
  if (config.EMAIL_PROVIDER === 'brevo') {
    return createBrevoEmailProvider(config)
  }
  return createConsoleEmailProvider(logger)
}
