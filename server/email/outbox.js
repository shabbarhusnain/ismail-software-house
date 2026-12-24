import crypto from 'node:crypto'
import { parseJsonObject } from '../db/helpers.js'
import { renderEmailTemplate } from './templates.js'

const BACKOFF_MINUTES = [1, 5, 30, 120]
const MAX_ATTEMPTS = 5
const DAILY_SOFT_LIMIT = 250

export function createOutboxService({ db, provider, siteUrl, logger }) {
  let processing = false
  let currentRun = null

  async function enqueue(recipient, template, payload, { nextAttemptAt } = {}, executor = db) {
    if (!recipient) return null
    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    await executor.run(
      `INSERT INTO email_outbox (id, recipient, template, payload, status, attempts, next_attempt_at, created_at)
       VALUES (?, ?, ?, ?, 'pending', 0, ?, ?)`,
      [id, String(recipient).trim().toLowerCase(), template, JSON.stringify(payload), nextAttemptAt || now, now],
    )
    return id
  }

  async function sentTodayCount() {
    const startOfDay = new Date()
    startOfDay.setUTCHours(0, 0, 0, 0)
    const row = await db.get(
      `SELECT COUNT(*) AS count FROM email_outbox WHERE status = 'sent' AND sent_at >= ?`,
      [startOfDay.toISOString()],
    )
    return Number(row?.count || 0)
  }

  async function processPending() {
    if (processing) return currentRun || { processed: 0, sent: 0, failed: 0, deferred: 0 }
    processing = true
    currentRun = (async () => {
    const summary = { processed: 0, sent: 0, failed: 0, deferred: 0 }
    try {
      const now = new Date().toISOString()
      const rows = await db.all(
        `SELECT * FROM email_outbox WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY created_at ASC LIMIT 20`,
        [now],
      )
      if (rows.length === 0) return summary

      let sentCount = await sentTodayCount()
      for (const row of rows) {
        if (row.template === 'booking_reminder' && sentCount >= DAILY_SOFT_LIMIT) {
          const tomorrow = new Date(Date.now() + 6 * 3600000).toISOString()
          await db.run(
            `UPDATE email_outbox SET next_attempt_at = ? WHERE id = ?`,
            [tomorrow, row.id],
          )
          summary.deferred += 1
          continue
        }

        summary.processed += 1
        const payload = parseJsonObject(row.payload)
        const rendered = renderEmailTemplate(row.template, payload, siteUrl)
        try {
          await provider.send({
            to: row.recipient,
            template: row.template,
            subject: rendered.subject,
            text: rendered.text,
            html: rendered.html,
            ics: rendered.ics,
          })
          await db.run(
            `UPDATE email_outbox SET status = 'sent', attempts = attempts + 1, sent_at = ?, last_error = NULL WHERE id = ?`,
            [new Date().toISOString(), row.id],
          )
          summary.sent += 1
          sentCount += 1
        } catch (error) {
          const attempts = Number(row.attempts || 0) + 1
          const isFinal = attempts >= MAX_ATTEMPTS
          const delayMinutes = BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)]
          const nextAttempt = new Date(Date.now() + delayMinutes * 60000).toISOString()
          const safeError = String(error?.message || 'Email delivery failed').slice(0, 240)
          await db.run(
            `UPDATE email_outbox SET status = ?, attempts = ?, next_attempt_at = ?, last_error = ? WHERE id = ?`,
            [isFinal ? 'failed' : 'pending', attempts, nextAttempt, safeError, row.id],
          )
          logger.warn('email_outbox_retry', { id: row.id, template: row.template, attempts, status: isFinal ? 'failed' : 'pending' })
          summary.failed += 1
        }
      }
      return summary
    } finally {
      processing = false
      currentRun = null
    }
    })()
    return currentRun
  }

  async function flush() {
    if (currentRun) await currentRun.catch(() => {})
  }

  async function retryById(id) {
    const now = new Date().toISOString()
    const result = await db.run(
      `UPDATE email_outbox SET status = 'pending', next_attempt_at = ?, last_error = NULL WHERE id = ?`,
      [now, id],
    )
    if (result.changes > 0) {
      void processPending()
    }
    return result.changes > 0
  }

  function startWorker(intervalMs = 15000) {
    const timer = setInterval(() => {
      void processPending().catch((err) => {
        logger.error('email_outbox_worker_error', { error: err?.message })
      })
    }, intervalMs)
    if (typeof timer.unref === 'function') timer.unref()
    return () => clearInterval(timer)
  }

  return {
    enqueue,
    processPending,
    flush,
    retryById,
    startWorker,
  }
}
