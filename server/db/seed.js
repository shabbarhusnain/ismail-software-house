import {
  defaultFaqs,
  defaultMeetingTypes,
  defaultPlans,
  defaultServices,
  defaultSettings,
} from './seedData.js'

export async function seedDatabase(db, { onlyIfEmpty = true } = {}) {
  const serviceCountRow = await db.get('SELECT COUNT(*) AS count FROM services')
  const existingServices = Number(serviceCountRow?.count || 0)
  if (onlyIfEmpty && existingServices > 0) {
    return { seeded: false, reason: 'already_seeded' }
  }

  const now = new Date().toISOString()

  await db.transaction(async (tx) => {
    for (let i = 0; i < defaultServices.length; i += 1) {
      const s = defaultServices[i]
      const exists = await tx.get('SELECT id FROM services WHERE slug = ?', [s.slug])
      if (exists) {
        await tx.run(
          `UPDATE services SET name = ?, summary = ?, body = ?, deliverables = ?, tech_tags = ?, timeline_range = ?, sort_order = ?, published = ?, updated_at = ?
           WHERE slug = ?`,
          [s.name, s.summary, s.body, JSON.stringify(s.deliverables), JSON.stringify(s.techTags), s.timelineRange, i + 1, tx.dialect === 'postgres' ? true : 1, now, s.slug],
        )
      } else {
        await tx.run(
          `INSERT INTO services (id, slug, name, summary, body, icon, deliverables, tech_tags, timeline_range, faq, sort_order, published, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, '[]', ?, ?, ?, ?)`,
          [s.id, s.slug, s.name, s.summary, s.body, JSON.stringify(s.deliverables), JSON.stringify(s.techTags), s.timelineRange, i + 1, tx.dialect === 'postgres' ? true : 1, now, now],
        )
      }
    }

    for (let i = 0; i < defaultPlans.length; i += 1) {
      const p = defaultPlans[i]
      const exists = await tx.get('SELECT id FROM plans WHERE id = ?', [p.id])
      if (!exists) {
        await tx.run(
          `INSERT INTO plans (id, name, description, price_from_pkr, price_from_usd, features, sort_order, published)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [p.id, p.name, p.description, p.priceFromPKR, p.priceFromUSD, JSON.stringify(p.features), i + 1, tx.dialect === 'postgres' ? true : 1],
        )
      }
    }

    for (let i = 0; i < defaultFaqs.length; i += 1) {
      const f = defaultFaqs[i]
      const exists = await tx.get('SELECT id FROM faqs WHERE id = ?', [f.id])
      if (!exists) {
        await tx.run(
          `INSERT INTO faqs (id, question, answer, scope, sort_order, published)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [f.id, f.question, f.answer, f.scope, i + 1, tx.dialect === 'postgres' ? true : 1],
        )
      }
    }

    for (const m of defaultMeetingTypes) {
      const exists = await tx.get('SELECT id FROM meeting_types WHERE id = ?', [m.id])
      if (!exists) {
        await tx.run(
          `INSERT INTO meeting_types (id, name, duration_min, buffer_min, description, active)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [m.id, m.name, m.durationMin, m.bufferMin, m.description, tx.dialect === 'postgres' ? true : 1],
        )
      }
    }

    const rulesCount = Number((await tx.get('SELECT COUNT(*) AS count FROM availability_rules'))?.count || 0)
    if (rulesCount === 0) {
      for (let weekday = 1; weekday <= 5; weekday += 1) {
        await tx.run(
          `INSERT INTO availability_rules (id, weekday, start_time, end_time, buffer_min, meeting_type_ids, active)
           VALUES (?, ?, '09:00', '17:00', 15, ?, ?)`,
          [`weekday-${weekday}`, weekday, JSON.stringify(['consultation-30']), tx.dialect === 'postgres' ? true : 1],
        )
      }
    }

    for (const [key, value] of defaultSettings) {
      const exists = await tx.get('SELECT key FROM settings WHERE key = ?', [key])
      if (!exists) {
        await tx.run('INSERT INTO settings (key, value) VALUES (?, ?)', [key, value])
      }
    }
  })

  return { seeded: true }
}
