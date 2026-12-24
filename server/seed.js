import crypto from 'node:crypto'
export async function seed(pool) {
  const textId = (value) => crypto.createHash('sha256').update(value).digest('hex').slice(0, 32)
  const services = [
    ['web-development', 'Web Development', 'Fast, accessible, conversion-focused websites built for sustainable growth.', ['Strategy', 'Responsive development', 'CMS', 'Launch support'], ['React', 'TypeScript', 'PostgreSQL']],
    ['web-apps-saas', 'Web Apps & SaaS', 'Secure products that turn complex workflows into simple, dependable experiences.', ['Product planning', 'UI/UX', 'Development', 'Deployment'], ['React', 'Node.js', 'PostgreSQL']],
    ['mobile-apps', 'Mobile Apps', 'Focused mobile experiences for customers, operations, and distributed teams.', ['Discovery', 'Cross-platform build', 'Testing', 'Release'], ['React Native']],
    ['backend-apis', 'Backend & APIs', 'Reliable foundations, integrations, and infrastructure designed to scale.', ['Architecture', 'API development', 'Integrations', 'Monitoring'], ['Node.js', 'PostgreSQL']],
    ['custom-software', 'Custom Software & Internal Tools', 'Purpose-built operations software that removes repetitive manual work.', ['Workflow discovery', 'System design', 'Development', 'Handover'], ['React', 'Node.js']],
    ['ui-ux-design', 'UI/UX Design', 'Clear interfaces grounded in usability, strategy, accessibility, and craft.', ['UX research', 'Wireframes', 'UI design', 'Design system'], ['Figma']],
    ['maintenance-support', 'Maintenance & Support', 'Ongoing monitoring, improvements, and responsive technical support.', ['Monitoring', 'Updates', 'Bug fixes', 'Reporting'], ['Health checks']],
    ['technical-consulting', 'Technical Consulting', 'Practical technical direction for architecture, delivery, modernization, and operations.', ['Technical audit', 'Architecture', 'Delivery plan', 'Guidance'], ['Strategy']],
  ]

  await pool.query('BEGIN')
  try {
    for (let i = 0; i < services.length; i += 1) {
      const [slug, name, summary, deliverables, techTags] = services[i]
      await pool.query(`
        INSERT INTO services (id, slug, name, summary, body, deliverables, tech_tags, timeline_range, faq, sort_order, published)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true)
        ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, summary=EXCLUDED.summary, deliverables=EXCLUDED.deliverables,
          tech_tags=EXCLUDED.tech_tags, sort_order=EXCLUDED.sort_order, published=true
      `, [textId(slug), slug, name, summary, `${summary} This service is published from the PostgreSQL content store.`, deliverables, techTags, 'Timeline confirmed after discovery', '[]', i + 1])
    }

    const faqs = [
      ['How do projects start?', 'Every engagement starts with discovery, scope alignment, and a clear written proposal.', 'home', 1],
      ['How is progress shared?', 'Clients receive a dedicated workspace with milestones, deadlines, approvals, files, and updates.', 'home', 2],
      ['Can scope change during a project?', 'Yes. Change requests document impact on cost and deadlines before work is approved.', 'home', 3],
    ]
    for (const [question, answer, scope, sortOrder] of faqs) {
      await pool.query(`
        INSERT INTO faqs (id, question, answer, scope, sort_order)
        VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (id) DO UPDATE SET question=EXCLUDED.question, answer=EXCLUDED.answer, scope=EXCLUDED.scope, sort_order=EXCLUDED.sort_order
      `, [textId(`${scope}-${sortOrder}-${question}`), question, answer, scope, sortOrder])
    }

    const plans = [
      ['Fixed project', 'A defined scope, timeline, and investment for a specific deliverable.', 150000, 600, ['Defined scope', 'Milestone plan', 'Launch support'], 1],
      ['Monthly retainer', 'Flexible ongoing delivery capacity for products that need continuous improvement.', 75000, 300, ['Monthly delivery capacity', 'Priority support', 'Regular reporting'], 2],
      ['Maintenance plan', 'Ongoing care for websites and applications after launch.', 25000, 100, ['Health monitoring', 'Updates', 'Issue response'], 3],
    ]
    for (const [name, description, pkr, usd, features, sortOrder] of plans) {
      await pool.query(`
        INSERT INTO plans (id,name,description,price_from_pkr,price_from_usd,features,sort_order)
        VALUES ($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description,
          price_from_pkr=EXCLUDED.price_from_pkr, price_from_usd=EXCLUDED.price_from_usd,
          features=EXCLUDED.features, sort_order=EXCLUDED.sort_order
      `, [textId(name), name, description, pkr, usd, features, sortOrder])
    }

    await pool.query(`
      INSERT INTO meeting_types (id,name,duration_min,description,active)
      VALUES ('consultation-30','Discovery consultation',30,'A focused first conversation about your goals and the best next step.',true)
      ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name,duration_min=EXCLUDED.duration_min,description=EXCLUDED.description,active=true
    `)

    for (let weekday = 1; weekday <= 5; weekday += 1) {
      await pool.query(`
        INSERT INTO availability_rules (id,weekday,start_time,end_time,buffer_min,meeting_type_ids)
        VALUES ($1,$2,'09:00','17:00',15,'{consultation-30}')
        ON CONFLICT (id) DO UPDATE SET weekday=EXCLUDED.weekday,start_time=EXCLUDED.start_time,
          end_time=EXCLUDED.end_time,buffer_min=EXCLUDED.buffer_min,meeting_type_ids=EXCLUDED.meeting_type_ids
      `, [`weekday-${weekday}`, weekday])
    }

    await pool.query("INSERT INTO settings(key,value) VALUES ('company_name','Ismail Software House'),('default_timezone','Asia/Karachi'),('currency','PKR') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value")
    await pool.query('COMMIT')
  } catch (error) {
    await pool.query('ROLLBACK')
    throw error
  }
}
