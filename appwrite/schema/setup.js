import {
  Client,
  Databases,
  Permission,
  Role,
  Storage,
} from 'node-appwrite'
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
const storage = new Storage(client)

const adminTeam = Role.team(adminTeamId)
const staffTeam = Role.team(staffTeamId)
const adminOnly = [Permission.read(adminTeam), Permission.create(adminTeam), Permission.update(adminTeam), Permission.delete(adminTeam)]
const adminAndStaff = [
  Permission.read(adminTeam),
  Permission.read(staffTeam),
  Permission.create(adminTeam),
  Permission.update(adminTeam),
  Permission.update(staffTeam),
  Permission.delete(adminTeam),
]

async function ensureDatabase() {
  try {
    await databases.get(databaseId)
  } catch (error) {
    if (error?.code !== 404) throw error
    await databases.create(databaseId, 'Ismail Platform')
  }
}

async function ensureCollection(id, name, permissions) {
  try {
    await databases.getCollection(databaseId, id)
    await databases.updateCollection(databaseId, id, name, permissions, true)
  } catch (error) {
    if (error?.code !== 404) throw error
    await databases.createCollection(databaseId, id, name, permissions, true)
  }
}

async function ensureAttribute(collectionId, attribute) {
  try {
    await databases.getAttribute(databaseId, collectionId, attribute.key)
  } catch (error) {
    if (error?.code !== 404) throw error
    if (attribute.type === 'string') {
      await databases.createStringAttribute(databaseId, collectionId, attribute.key, attribute.size || 255, attribute.required, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'text') {
      await databases.createStringAttribute(databaseId, collectionId, attribute.key, 65535, attribute.required, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'boolean') {
      await databases.createBooleanAttribute(databaseId, collectionId, attribute.key, attribute.required, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'integer') {
      await databases.createIntegerAttribute(databaseId, collectionId, attribute.key, attribute.required, attribute.min ?? null, attribute.max ?? null, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'float') {
      await databases.createFloatAttribute(databaseId, collectionId, attribute.key, attribute.required, attribute.min ?? null, attribute.max ?? null, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'datetime') {
      await databases.createDatetimeAttribute(databaseId, collectionId, attribute.key, attribute.required, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'email') {
      await databases.createEmailAttribute(databaseId, collectionId, attribute.key, attribute.required, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'url') {
      await databases.createUrlAttribute(databaseId, collectionId, attribute.key, attribute.required, attribute.default ?? null, attribute.array || false)
    } else if (attribute.type === 'enum') {
      await databases.createEnumAttribute(databaseId, collectionId, attribute.key, attribute.elements, attribute.required, attribute.default ?? null, attribute.array || false)
    }
  }
  await waitForProvisioning(
    () => databases.getAttribute(databaseId, collectionId, attribute.key),
    `Attribute ${collectionId}.${attribute.key}`,
  )
}

async function ensureIndex(collectionId, index) {
  try {
    await databases.listIndexes(databaseId, collectionId)
  } catch (error) {
    if (error?.code !== 404) throw error
  }
  const indexes = await databases.listIndexes(databaseId, collectionId)
  if (!indexes.indexes.some((item) => item.key === index.key)) {
    await databases.createIndex(databaseId, collectionId, index.key, index.type || 'key', index.attributes, index.orders || index.attributes.map(() => 'ASC'))
  }
  await waitForProvisioning(async () => {
    const current = await databases.listIndexes(databaseId, collectionId)
    const found = current.indexes.find((item) => item.key === index.key)
    if (!found) throw new Error(`Index ${collectionId}.${index.key} was not returned after creation.`)
    return found
  }, `Index ${collectionId}.${index.key}`)
}

const str = (key, size = 255, required = false, options = {}) => ({ key, type: 'string', size, required, ...options })
const text = (key, required = false, options = {}) => ({ key, type: 'text', required, ...options })
const bool = (key, required = false, options = {}) => ({ key, type: 'boolean', required, ...options })
const int = (key, required = false, options = {}) => ({ key, type: 'integer', required, ...options })
const float = (key, required = false, options = {}) => ({ key, type: 'float', required, ...options })
const date = (key, required = false, options = {}) => ({ key, type: 'datetime', required, ...options })
const email = (key, required = false, options = {}) => ({ key, type: 'email', required, ...options })
const url = (key, required = false, options = {}) => ({ key, type: 'url', required, ...options })
const enm = (key, elements, required = false, options = {}) => ({ key, type: 'enum', elements, required, ...options })

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForProvisioning(load, label) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const resource = await load()
    if (resource.status === 'available') return
    if (resource.status === 'failed') throw new Error(`${label} provisioning failed.`)
    await sleep(1000)
  }
  throw new Error(`${label} did not become available before timeout.`)
}

const publicRead = [
  Permission.read(Role.any()),
  Permission.create(adminTeam),
  Permission.update(adminTeam),
  Permission.delete(adminTeam),
]

const collections = [
  ['profiles', 'Profiles', adminAndStaff, [str('userId', 36, true), str('name'), str('phone'), str('avatarFileId', 36), str('timezone'), text('notificationPrefs'), date('lastSeenAt')], ['userId']],
  ['organizations', 'Organizations', adminAndStaff, [str('name', 255, true), str('industry'), url('website'), str('country'), email('billingEmail'), text('address'), enm('status', ['active', 'paused', 'archived'], false, { default: 'active' })], ['status']],
  ['org_members', 'Organization Members', adminAndStaff, [str('orgId', 36, true), str('userId', 36, true), enm('role', ['owner', 'manager', 'member', 'viewer'], true)], ['orgId', 'userId']],
  ['leads', 'Leads', adminOnly, [str('ref', 64, true), str('name', 255, true), email('email', true), str('phone'), str('company'), str('source'), str('utm'), str('service'), str('budgetRange'), str('timeline'), str('features', 255, false, { array: true }), text('message'), str('attachmentIds', 36, false, { array: true }), enm('status', ['New', 'Contacted', 'Meeting booked', 'Proposal sent', 'Won', 'Lost'], true), str('assignedTo', 36), int('score'), date('nextFollowUpAt'), str('trackingToken', 128), date('trackingExpiresAt'), str('requestHash', 64), str('convertedOrgId', 36)], ['ref', 'email', 'status', 'trackingToken', 'trackingExpiresAt', 'requestHash', 'nextFollowUpAt', { key: 'uq_lead_ref', type: 'unique', attributes: ['ref'] }]],
  ['meeting_types', 'Meeting Types', adminAndStaff, [str('name', 255, true), int('durationMin', true), text('description'), bool('active', false, { default: true })], ['active']],
  ['availability_rules', 'Availability Rules', adminAndStaff, [int('weekday', true), str('startTime', 8, true), str('endTime', 8, true), int('bufferMin'), str('meetingTypeIds', 36, false, { array: true })], ['weekday']],
  ['availability_exceptions', 'Availability Exceptions', adminAndStaff, [date('date', true), enm('type', ['blocked', 'extra'], true), str('startTime', 8), str('endTime', 8)], ['date']],
  ['bookings', 'Bookings', adminAndStaff, [str('ref', 64, true), str('leadId', 36), str('userId', 36), str('meetingTypeId', 36, true), date('startsAt', true), date('endsAt', true), str('timezone', 64, true), str('name', 255, true), email('email', true), text('topic'), url('meetingUrl'), enm('status', ['pending', 'confirmed', 'rescheduled', 'cancelled', 'completed'], true), str('rescheduleToken', 128), date('manageExpiresAt'), str('requestHash', 64), int('bufferMin', false, { default: 0 })], ['ref', 'email', 'startsAt', 'status', 'rescheduleToken', 'manageExpiresAt', 'requestHash', { key: 'uq_booking_ref', type: 'unique', attributes: ['ref'] }]],
  ['booking_locks', 'Booking Slot Locks (Internal)', adminAndStaff, [str('bookingId', 36, true)], []],
  ['proposals', 'Proposals', adminAndStaff, [str('ref', 64, true), str('leadId', 36), str('orgId', 36), str('title', 255, true), int('version', false, { default: 1 }), text('items'), text('phases'), float('total', true), str('currency', 8, true), date('validUntil', true), text('terms'), enm('status', ['draft', 'sent', 'viewed', 'accepted', 'declined', 'expired'], true), text('acceptance'), str('pdfFileId', 36)], ['ref', 'orgId', 'status']],
  ['projects', 'Projects', adminAndStaff, [str('ref', 64, true), str('orgId', 36, true), str('name', 255, true), str('type'), enm('status', ['draft', 'active', 'paused', 'completed', 'archived'], true), str('phase'), date('startDate'), date('plannedEndDate'), date('baselineEndDate'), date('actualEndDate'), float('progressPct'), enm('health', ['On track', 'At risk', 'Delayed', 'Waiting on client'], true), float('contractValue'), str('currency', 8), text('summary'), text('links'), str('templateId', 36), str('tags', 255, false, { array: true })], ['orgId', 'status', 'health']],
  ['milestones', 'Milestones', adminAndStaff, [str('projectId', 36, true), str('title', 255, true), text('description'), int('order', true), float('weight', true), date('plannedStart'), date('plannedEnd'), date('actualEnd'), enm('status', ['Not started', 'In progress', 'In review', 'Approved', 'Blocked'], true), float('paymentPercent'), str('invoiceId', 36), bool('requiresClientAction'), enm('visibility', ['internal', 'client'], true)], ['projectId', 'plannedEnd', 'status']],
  ['tasks', 'Tasks', adminAndStaff, [str('projectId', 36, true), str('milestoneId', 36), str('title', 255, true), text('description'), str('assigneeId', 36), enm('status', ['Not started', 'In progress', 'In review', 'Done', 'Blocked'], true), enm('priority', ['low', 'medium', 'high', 'urgent'], true), date('dueDate'), float('estimateHours'), float('loggedHours'), enm('visibility', ['internal', 'client'], true), bool('needsClientInput')], ['projectId', 'dueDate', 'status']],
  ['deliverables', 'Deliverables', adminAndStaff, [str('projectId', 36, true), str('milestoneId', 36), str('name', 255, true), str('fileId', 36), url('externalUrl'), int('version', false, { default: 1 }), enm('status', ['pending review', 'approved', 'changes requested'], true), text('notes')], ['projectId', 'status']],
  ['approvals', 'Approvals', adminAndStaff, [str('refType', 64, true), str('refId', 36, true), str('requestedBy', 36), enm('decision', ['pending', 'approved', 'changes requested', 'declined'], true), text('comment'), date('decidedAt')], ['refType', 'refId']],
  ['change_requests', 'Change Requests', adminAndStaff, [str('projectId', 36, true), str('title', 255, true), text('description'), int('impactDays'), float('impactCost'), enm('status', ['draft', 'quoted', 'approved', 'declined', 'cancelled'], true), str('decidedBy', 36), date('decidedAt')], ['projectId', 'status']],
  ['documents', 'Documents', adminAndStaff, [str('projectId', 36, true), enm('type', ['contract', 'scope', 'nda', 'handover'], true), str('fileId', 36), int('version', false, { default: 1 }), bool('requiresSignature'), str('signedBy', 36), date('signedAt'), str('signerIp', 45)], ['projectId', 'type']],
  ['project_updates', 'Project Updates', adminAndStaff, [str('projectId', 36, true), date('weekOf', true), text('summary'), str('highlights', 255, false, { array: true }), str('nextSteps', 255, false, { array: true }), str('risks', 255, false, { array: true }), date('publishedAt')], ['projectId', 'weekOf']],
  ['budget_lines', 'Budget Lines (Internal)', adminOnly, [str('projectId', 36, true), str('category', 128, true), float('amount', true), text('note')], ['projectId']],
  ['project_finance_internal', 'Project Finance (Internal)', adminOnly, [str('projectId', 36, true), float('internalCost'), float('margin'), text('timeLogs')], ['projectId']],
  ['internal_notes', 'Internal Notes', adminAndStaff, [str('scopeType', 64, true), str('scopeId', 36, true), text('body', true), str('authorId', 36, true)], ['scopeType', 'scopeId']],
  ['risk_register', 'Risk Register (Internal)', adminOnly, [str('projectId', 36, true), str('title', 255, true), text('description'), enm('severity', ['low', 'medium', 'high', 'critical'], true), enm('status', ['open', 'mitigated', 'closed'], true), date('dueDate')], ['projectId', 'status']],
  ['expenses', 'Expenses (Internal)', adminOnly, [date('date', true), str('category', 128, true), float('amount', true), text('note'), str('projectId', 36)], ['date', 'projectId']],
  ['invoices', 'Invoices', adminAndStaff, [str('number', 64, true), str('projectId', 36, true), str('orgId', 36, true), date('issueDate', true), date('dueDate', true), text('items', true), float('subtotal', true), float('tax'), float('total', true), str('currency', 8, true), enm('status', ['Draft', 'Sent', 'Viewed', 'Partially paid', 'Paid', 'Overdue'], true), text('recurringRule'), str('pdfFileId', 36)], ['number', 'orgId', 'projectId', 'dueDate', 'status']],
  ['payments', 'Payments', adminAndStaff, [str('invoiceId', 36, true), float('amount', true), str('method', 64), str('reference', 128), str('proofFileId', 36), enm('status', ['pending', 'verified', 'rejected'], true), str('verifiedBy', 36), date('verifiedAt')], ['invoiceId', 'status']],
  ['threads', 'Threads', adminAndStaff, [enm('scope', ['project', 'ticket', 'lead', 'general'], true), str('scopeId', 36, true), str('subject', 255), str('participantIds', 36, false, { array: true }), date('lastMessageAt')], ['scope', 'scopeId', 'lastMessageAt']],
  ['messages', 'Messages', adminAndStaff, [str('threadId', 36, true), str('authorId', 36, true), enm('persona', ['Sales', 'Delivery', 'Support', 'Billing', 'Client'], true), text('body', true), str('attachmentIds', 36, false, { array: true }), str('readBy', 36, false, { array: true })], ['threadId']],
  ['tickets', 'Tickets', adminAndStaff, [str('ref', 64, true), str('orgId', 36, true), str('projectId', 36), str('subject', 255, true), str('category', 128), enm('priority', ['low', 'medium', 'high', 'urgent'], true), enm('status', ['open', 'pending', 'resolved', 'closed'], true), date('slaDueAt'), str('assignedTo', 36)], ['orgId', 'status', 'slaDueAt']],
  ['notifications', 'Notifications', adminAndStaff, [str('userId', 36, true), str('type', 64, true), str('title', 255, true), text('body'), str('link', 512), date('readAt')], ['userId', 'readAt']],
  ['services', 'Services', publicRead, [str('slug', 128, true), str('name', 255, true), text('summary', true), text('body', true), str('icon', 64), str('deliverables', 255, false, { array: true }), str('techTags', 128, false, { array: true }), str('timelineRange', 128), text('faq'), int('order'), bool('published', false, { default: false })], ['slug', 'published', 'order']],
  ['case_studies', 'Case Studies', publicRead, [str('slug', 128, true), str('title', 255, true), str('clientName'), str('serviceIds', 36, false, { array: true }), text('summary'), text('challenge'), text('solution'), str('results', 255, false, { array: true }), str('galleryFileIds', 36, false, { array: true }), str('stack', 128, false, { array: true }), str('duration'), bool('published', false, { default: false })], ['slug', 'published']],
  ['testimonials', 'Testimonials', publicRead, [str('authorName', 255, true), str('role'), str('company'), text('quote', true), bool('verified'), bool('published', false, { default: false })], ['published']],
  ['posts', 'Posts', publicRead, [str('slug', 128, true), str('title', 255, true), text('excerpt'), text('body', true), str('tags', 128, false, { array: true }), str('coverFileId', 36), str('seoTitle', 255), text('seoDescription'), date('publishedAt')], ['slug', 'publishedAt']],
  ['plans', 'Plans', publicRead, [str('name', 255, true), text('description'), float('priceFromPKR'), float('priceFromUSD'), str('features', 255, false, { array: true }), int('order')], ['order']],
  ['faqs', 'FAQs', publicRead, [text('question', true), text('answer', true), str('scope', 64, true), int('order')], ['scope', 'order']],
  ['templates', 'Templates', adminOnly, [enm('type', ['email', 'proposal', 'contract', 'invoice', 'milestone-set', 'reply'], true), str('name', 255, true), str('subject', 255), text('body', true), str('variables', 128, false, { array: true })], ['type']],
  ['settings', 'Settings', adminOnly, [str('key', 128, true), text('value', true)], ['key']],
  ['activity_log', 'Activity Log', adminAndStaff, [str('actorId', 36), str('action', 128, true), str('entityType', 128, true), str('entityId', 36), text('meta'), date('at', true)], ['entityType', 'entityId', 'at']],
  ['analytics_daily', 'Analytics Daily', adminAndStaff, [date('date', true), str('path', 512, true), int('views'), text('conversions')], ['date', 'path']],
]

async function ensureBucket() {
  try {
    await storage.getBucket('files')
  } catch (error) {
    if (error?.code !== 404) throw error
    const existing = await storage.listBuckets()
    if (existing.buckets.length > 0) {
      const ids = existing.buckets.map((bucket) => bucket.$id).join(', ')
      throw new Error(`Bucket "files" does not exist. Existing bucket(s): ${ids}. Rename or delete all non-"files" buckets, then rerun setup.`)
    }
    await storage.createBucket({
      bucketId: 'files',
      name: 'Platform Files',
      permissions: [
        Permission.read(adminTeam),
        Permission.read(staffTeam),
        Permission.create(Role.users()),
        Permission.update(Role.users()),
        Permission.delete(Role.users()),
      ],
      fileSecurity: true,
      enabled: true,
      maximumFileSize: 25 * 1024 * 1024,
      allowedFileExtensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'doc', 'docx', 'txt', 'csv', 'xls', 'xlsx', 'zip'],
      compression: 'none',
      encryption: true,
      antivirus: false,
      transformations: false,
    })
  }
}

async function main() {
  await ensureDatabase()
  await ensureBucket()

  for (const [id, name, permissions, attributes, indexKeys] of collections) {
    await ensureCollection(id, name, permissions)
    for (const attribute of attributes) await ensureAttribute(id, attribute)
    for (const indexKey of indexKeys) {
      const index = typeof indexKey === 'string'
        ? { key: `idx_${indexKey}`, attributes: [indexKey], type: 'key' }
        : indexKey
      await ensureIndex(id, index)
    }
  }

  console.log(`Created or updated database ${databaseId} and ${collections.length} collections.`)
  console.log('Bucket "files" is ready with private defaults; public media must be granted explicitly by a file permission.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
