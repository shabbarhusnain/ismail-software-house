import { Client, Databases, Permission, Role } from 'node-appwrite'
import dotenv from 'dotenv'

dotenv.config({ path: 'appwrite/.env' })

const endpoint = process.env.APPWRITE_ENDPOINT
const projectId = process.env.APPWRITE_PROJECT_ID
const apiKey = process.env.APPWRITE_API_KEY
const databaseId = process.env.APPWRITE_DATABASE_ID
const adminTeamId = process.env.APPWRITE_TEAM_ADMINS
const staffTeamId = process.env.APPWRITE_TEAM_STAFF

for (const [name, value] of Object.entries({
  APPWRITE_ENDPOINT: endpoint,
  APPWRITE_PROJECT_ID: projectId,
  APPWRITE_API_KEY: apiKey,
  APPWRITE_DATABASE_ID: databaseId,
  APPWRITE_TEAM_ADMINS: adminTeamId,
  APPWRITE_TEAM_STAFF: staffTeamId,
})) {
  if (!value) throw new Error(`Missing required server environment variable: ${name}`)
}

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey)
const databases = new Databases(client)
const admin = Role.team(adminTeamId)
const staff = Role.team(staffTeamId)
const publicRead = [Permission.read(Role.any())]
const adminWrite = [Permission.update(admin), Permission.delete(admin)]
const teamManagedPermissions = [
  Permission.read(admin),
  Permission.read(staff),
  Permission.update(admin),
  Permission.update(staff),
  Permission.delete(admin),
]

async function seedDocument(collectionId, id, data, permissions = [...publicRead, ...adminWrite]) {
  try {
    await databases.createDocument(databaseId, collectionId, id, data, permissions)
    return true
  } catch (error) {
    if (error?.code === 409) return false
    throw error
  }
}

const services = [
  ['web-development', 'Web Development', 'Fast, accessible, conversion-focused websites built for sustainable growth.', 'Websites', ['Strategy', 'Responsive development', 'CMS', 'Launch support'], ['React', 'TypeScript', 'Appwrite']],
  ['web-apps-saas', 'Web Apps & SaaS', 'Secure products that turn complex workflows into simple, dependable experiences.', 'Web applications', ['Product planning', 'UI/UX', 'Development', 'Deployment'], ['React', 'Node.js', 'Appwrite']],
  ['mobile-apps', 'Mobile Apps', 'Focused mobile experiences for customers, operations, and distributed teams.', 'Mobile', ['Discovery', 'Cross-platform build', 'Testing', 'Release'], ['React Native']],
  ['backend-apis', 'Backend & APIs', 'Reliable foundations, integrations, and infrastructure designed to scale.', 'Engineering', ['Architecture', 'API development', 'Integrations', 'Monitoring'], ['Node.js', 'Appwrite']],
  ['custom-software', 'Custom Software & Internal Tools', 'Purpose-built operations software that removes repetitive manual work.', 'Internal tools', ['Workflow discovery', 'System design', 'Development', 'Handover'], ['React', 'Node.js']],
  ['ui-ux-design', 'UI/UX Design', 'Clear interfaces grounded in usability, strategy, accessibility, and craft.', 'Design', ['UX research', 'Wireframes', 'UI design', 'Design system'], ['Figma']],
  ['maintenance-support', 'Maintenance & Support', 'Ongoing monitoring, improvements, and responsive technical support.', 'Support', ['Monitoring', 'Updates', 'Bug fixes', 'Reporting'], ['Health checks']],
  ['technical-consulting', 'Technical Consulting', 'Practical technical direction for architecture, delivery, modernization, and operations.', 'Consulting', ['Technical audit', 'Architecture', 'Delivery plan', 'Guidance'], ['Strategy']],
]

const faqs = [
  ['How do projects start?', 'Every engagement starts with discovery, scope alignment, and a clear written proposal.', 'home', 1],
  ['How is progress shared?', 'Clients receive a dedicated workspace with milestones, deadlines, approvals, files, and updates.', 'home', 2],
  ['Can scope change during a project?', 'Yes. Change requests document impact on cost and deadlines before work is approved.', 'home', 3],
]

const plans = [
  ['Fixed project', 'A defined scope, timeline, and investment for a specific deliverable.', 150000, 600, ['Defined scope', 'Milestone plan', 'Launch support'], 1],
  ['Monthly retainer', 'Flexible ongoing delivery capacity for products that need continuous improvement.', 75000, 300, ['Monthly delivery capacity', 'Priority support', 'Regular reporting'], 2],
  ['Maintenance plan', 'Ongoing care for websites and applications after launch.', 25000, 100, ['Health monitoring', 'Updates', 'Issue response'], 3],
]

const meetingTypes = [
  ['consultation-30', 'Discovery consultation', 30, 'A focused first conversation about your goals and the best next step.'],
]

const availabilityRules = [1, 2, 3, 4, 5].map((weekday) => ({
  id: `weekday-${weekday}`,
  weekday,
  startTime: '09:00',
  endTime: '17:00',
  bufferMin: 15,
  meetingTypeIds: ['consultation-30'],
}))

async function main() {
  let created = 0

  for (let i = 0; i < services.length; i++) {
    const [slug, name, summary, icon, deliverables, techTags] = services[i]
    created += await seedDocument('services', slug, {
      slug, name, summary,
      body: `${summary} This service is configured from the admin content manager once available.`,
      icon, deliverables, techTags,
      timelineRange: 'Timeline confirmed after discovery',
      faq: '[]',
      order: i + 1,
      published: true,
    }) ? 1 : 0
  }

  for (let i = 0; i < faqs.length; i++) {
    const [question, answer, scope, order] = faqs[i]
    created += await seedDocument('faqs', `faq-${i + 1}`, { question, answer, scope, order }) ? 1 : 0
  }

  for (let i = 0; i < plans.length; i++) {
    const [name, description, priceFromPKR, priceFromUSD, features, order] = plans[i]
    created += await seedDocument('plans', `plan-${i + 1}`, { name, description, priceFromPKR, priceFromUSD, features, order }) ? 1 : 0
  }

  for (const [id, name, durationMin, description] of meetingTypes) {
    created += await seedDocument('meeting_types', id, { name, durationMin, description, active: true }, teamManagedPermissions) ? 1 : 0
  }

  for (const rule of availabilityRules) {
    created += await seedDocument('availability_rules', rule.id, rule, teamManagedPermissions) ? 1 : 0
  }

  const settings = [
    ['company_name', 'Ismail Software House'],
    ['default_timezone', 'Asia/Karachi'],
    ['currency', 'PKR'],
    ['feature_flags', '{"plans":true,"blog":true,"careers":false,"chat":true}'],
  ]
  for (const [key, value] of settings) {
    created += await seedDocument('settings', `setting-${key}`, { key, value }, [Permission.read(admin), ...adminWrite]) ? 1 : 0
  }

  const templates = [
    ['reply', 'General Reply', '', 'Thank you for contacting {{company_name}}. Our {{department}} team will respond shortly.', ['company_name', 'department']],
  ]
  for (let i = 0; i < templates.length; i++) {
    const [type, name, subject, body, variables] = templates[i]
    created += await seedDocument('templates', `template-${i + 1}`, { type, name, subject, body, variables }, [Permission.read(admin), ...adminWrite]) ? 1 : 0
  }

  const allCollections = [
    'profiles', 'organizations', 'org_members', 'leads', 'meeting_types', 'availability_rules',
    'availability_exceptions', 'bookings', 'booking_locks', 'proposals', 'projects', 'milestones', 'tasks',
    'deliverables', 'approvals', 'change_requests', 'documents', 'project_updates', 'budget_lines',
    'project_finance_internal', 'internal_notes', 'risk_register', 'expenses', 'invoices', 'payments',
    'threads', 'messages', 'tickets', 'notifications', 'services', 'case_studies', 'testimonials',
    'posts', 'plans', 'faqs', 'templates', 'settings', 'activity_log', 'analytics_daily',
  ]
  console.log(`Seed complete. Created ${created} starter documents.`)
  console.log(`Collection manifest: ${allCollections.join(', ')}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
