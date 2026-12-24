const MIGRATION_LOCK_ID = 82451903

const sqliteMigrations = [
  {
    id: '001_initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS services (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        summary TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        icon TEXT NOT NULL DEFAULT '',
        deliverables TEXT NOT NULL DEFAULT '[]',
        tech_tags TEXT NOT NULL DEFAULT '[]',
        timeline_range TEXT NOT NULL DEFAULT '',
        faq TEXT NOT NULL DEFAULT '[]',
        sort_order INTEGER NOT NULL DEFAULT 0,
        published INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS plans (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        price_from_pkr REAL,
        price_from_usd REAL,
        features TEXT NOT NULL DEFAULT '[]',
        sort_order INTEGER NOT NULL DEFAULT 0,
        published INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS case_studies (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        kind TEXT NOT NULL DEFAULT 'client' CHECK (kind IN ('client', 'own_project')),
        title TEXT NOT NULL,
        client_name TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        challenge TEXT NOT NULL DEFAULT '',
        solution TEXT NOT NULL DEFAULT '',
        results TEXT NOT NULL DEFAULT '[]',
        stack TEXT NOT NULL DEFAULT '[]',
        duration TEXT NOT NULL DEFAULT '',
        published INTEGER NOT NULL DEFAULT 0,
        published_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        excerpt TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        seo_title TEXT,
        seo_description TEXT,
        published INTEGER NOT NULL DEFAULT 0,
        published_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS faqs (
        id TEXT PRIMARY KEY,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        scope TEXT NOT NULL CHECK (scope IN ('home', 'booking', 'general')),
        sort_order INTEGER NOT NULL DEFAULT 0,
        published INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS testimonials (
        id TEXT PRIMARY KEY,
        author_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT '',
        company TEXT NOT NULL DEFAULT '',
        quote TEXT NOT NULL,
        verified INTEGER NOT NULL DEFAULT 0,
        consent_to_publish INTEGER NOT NULL DEFAULT 0,
        published INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meeting_types (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        duration_min INTEGER NOT NULL CHECK (duration_min BETWEEN 15 AND 240),
        buffer_min INTEGER NOT NULL DEFAULT 15 CHECK (buffer_min BETWEEN 0 AND 120),
        description TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS availability_rules (
        id TEXT PRIMARY KEY,
        weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        buffer_min INTEGER NOT NULL DEFAULT 15,
        meeting_type_ids TEXT NOT NULL DEFAULT '[]',
        active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE IF NOT EXISTS availability_exceptions (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('blocked', 'extra')),
        start_time TEXT,
        end_time TEXT
      );
      CREATE TABLE IF NOT EXISTS blocked_dates (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        end_date TEXT,
        reason TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY,
        ref TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        company TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL,
        service TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'new',
        notes TEXT NOT NULL DEFAULT '',
        tracking_token_hash TEXT,
        tracking_expires_at TEXT,
        consent_at TEXT,
        request_hash TEXT NOT NULL,
        ip_hash TEXT,
        user_agent_hash TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        ref TEXT UNIQUE NOT NULL,
        lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
        meeting_type_id TEXT NOT NULL,
        starts_at TEXT NOT NULL,
        ends_at TEXT NOT NULL,
        timezone TEXT NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        company TEXT NOT NULL DEFAULT '',
        service TEXT NOT NULL DEFAULT '',
        budget_range TEXT NOT NULL DEFAULT '',
        topic TEXT NOT NULL,
        meeting_url TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','confirmed','rescheduled','cancelled','completed','no_show')),
        manage_token_hash TEXT UNIQUE NOT NULL,
        manage_expires_at TEXT NOT NULL,
        consent_at TEXT,
        cancelled_at TEXT,
        cancel_reason TEXT,
        request_hash TEXT NOT NULL,
        ip_hash TEXT,
        user_agent_hash TEXT,
        buffer_min INTEGER NOT NULL DEFAULT 15,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS email_outbox (
        id TEXT PRIMARY KEY,
        recipient TEXT NOT NULL,
        template TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TEXT NOT NULL,
        last_error TEXT,
        created_at TEXT NOT NULL,
        sent_at TEXT
      );
      CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        token_hash TEXT UNIQUE NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        ip_hash TEXT
      );
      CREATE TABLE IF NOT EXISTS audit_log (
        id TEXT PRIMARY KEY,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        entity TEXT NOT NULL,
        entity_id TEXT,
        meta TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_services_published ON services(published, sort_order);
      CREATE INDEX IF NOT EXISTS idx_case_studies_published ON case_studies(published);
      CREATE INDEX IF NOT EXISTS idx_posts_published_at ON posts(published_at);
      CREATE INDEX IF NOT EXISTS idx_faqs_scope ON faqs(scope, sort_order);
      CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
      CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
      CREATE INDEX IF NOT EXISTS idx_leads_request_hash ON leads(request_hash);
      CREATE INDEX IF NOT EXISTS idx_leads_tracking_hash ON leads(tracking_token_hash);
      CREATE INDEX IF NOT EXISTS idx_bookings_interval ON bookings(starts_at, ends_at, status);
      CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
      CREATE INDEX IF NOT EXISTS idx_outbox_status_next ON email_outbox(status, next_attempt_at);
    `,
  },
]

const postgresMigrations = [
  {
    id: '001_initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS services (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        summary TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        icon TEXT NOT NULL DEFAULT '',
        deliverables TEXT NOT NULL DEFAULT '[]',
        tech_tags TEXT NOT NULL DEFAULT '[]',
        timeline_range TEXT NOT NULL DEFAULT '',
        faq TEXT NOT NULL DEFAULT '[]',
        sort_order INTEGER NOT NULL DEFAULT 0,
        published BOOLEAN NOT NULL DEFAULT true,
        created_at TEXT NOT NULL DEFAULT (now()::text),
        updated_at TEXT NOT NULL DEFAULT (now()::text)
      );
      CREATE TABLE IF NOT EXISTS plans (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        price_from_pkr DOUBLE PRECISION,
        price_from_usd DOUBLE PRECISION,
        features TEXT NOT NULL DEFAULT '[]',
        sort_order INTEGER NOT NULL DEFAULT 0,
        published BOOLEAN NOT NULL DEFAULT true
      );
      CREATE TABLE IF NOT EXISTS case_studies (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        kind TEXT NOT NULL DEFAULT 'client' CHECK (kind IN ('client', 'own_project')),
        title TEXT NOT NULL,
        client_name TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        challenge TEXT NOT NULL DEFAULT '',
        solution TEXT NOT NULL DEFAULT '',
        results TEXT NOT NULL DEFAULT '[]',
        stack TEXT NOT NULL DEFAULT '[]',
        duration TEXT NOT NULL DEFAULT '',
        published BOOLEAN NOT NULL DEFAULT false,
        published_at TEXT,
        created_at TEXT NOT NULL DEFAULT (now()::text)
      );
      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        excerpt TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        seo_title TEXT,
        seo_description TEXT,
        published BOOLEAN NOT NULL DEFAULT false,
        published_at TEXT,
        created_at TEXT NOT NULL DEFAULT (now()::text)
      );
      CREATE TABLE IF NOT EXISTS faqs (
        id TEXT PRIMARY KEY,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        scope TEXT NOT NULL CHECK (scope IN ('home', 'booking', 'general')),
        sort_order INTEGER NOT NULL DEFAULT 0,
        published BOOLEAN NOT NULL DEFAULT true
      );
      CREATE TABLE IF NOT EXISTS testimonials (
        id TEXT PRIMARY KEY,
        author_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT '',
        company TEXT NOT NULL DEFAULT '',
        quote TEXT NOT NULL,
        verified BOOLEAN NOT NULL DEFAULT false,
        consent_to_publish BOOLEAN NOT NULL DEFAULT false,
        published BOOLEAN NOT NULL DEFAULT false,
        created_at TEXT NOT NULL DEFAULT (now()::text)
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meeting_types (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        duration_min INTEGER NOT NULL CHECK (duration_min BETWEEN 15 AND 240),
        buffer_min INTEGER NOT NULL DEFAULT 15 CHECK (buffer_min BETWEEN 0 AND 120),
        description TEXT NOT NULL DEFAULT '',
        active BOOLEAN NOT NULL DEFAULT true
      );
      CREATE TABLE IF NOT EXISTS availability_rules (
        id TEXT PRIMARY KEY,
        weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        buffer_min INTEGER NOT NULL DEFAULT 15,
        meeting_type_ids TEXT NOT NULL DEFAULT '[]',
        active BOOLEAN NOT NULL DEFAULT true
      );
      CREATE TABLE IF NOT EXISTS availability_exceptions (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('blocked', 'extra')),
        start_time TEXT,
        end_time TEXT
      );
      CREATE TABLE IF NOT EXISTS blocked_dates (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        end_date TEXT,
        reason TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY,
        ref TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        company TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL,
        service TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'new',
        notes TEXT NOT NULL DEFAULT '',
        tracking_token_hash TEXT,
        tracking_expires_at TEXT,
        consent_at TEXT,
        request_hash TEXT NOT NULL,
        ip_hash TEXT,
        user_agent_hash TEXT,
        created_at TEXT NOT NULL DEFAULT (now()::text),
        updated_at TEXT NOT NULL DEFAULT (now()::text)
      );
      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        ref TEXT UNIQUE NOT NULL,
        lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
        meeting_type_id TEXT NOT NULL,
        starts_at TEXT NOT NULL,
        ends_at TEXT NOT NULL,
        timezone TEXT NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        company TEXT NOT NULL DEFAULT '',
        service TEXT NOT NULL DEFAULT '',
        budget_range TEXT NOT NULL DEFAULT '',
        topic TEXT NOT NULL,
        meeting_url TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','confirmed','rescheduled','cancelled','completed','no_show')),
        manage_token_hash TEXT UNIQUE NOT NULL,
        manage_expires_at TEXT NOT NULL,
        consent_at TEXT,
        cancelled_at TEXT,
        cancel_reason TEXT,
        request_hash TEXT NOT NULL,
        ip_hash TEXT,
        user_agent_hash TEXT,
        buffer_min INTEGER NOT NULL DEFAULT 15,
        created_at TEXT NOT NULL DEFAULT (now()::text),
        updated_at TEXT NOT NULL DEFAULT (now()::text)
      );
      CREATE TABLE IF NOT EXISTS email_outbox (
        id TEXT PRIMARY KEY,
        recipient TEXT NOT NULL,
        template TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TEXT NOT NULL,
        last_error TEXT,
        created_at TEXT NOT NULL,
        sent_at TEXT
      );
      CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        token_hash TEXT UNIQUE NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        ip_hash TEXT
      );
      CREATE TABLE IF NOT EXISTS audit_log (
        id TEXT PRIMARY KEY,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        entity TEXT NOT NULL,
        entity_id TEXT,
        meta TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_services_published ON services(published, sort_order);
      CREATE INDEX IF NOT EXISTS idx_case_studies_published ON case_studies(published);
      CREATE INDEX IF NOT EXISTS idx_posts_published_at ON posts(published_at);
      CREATE INDEX IF NOT EXISTS idx_faqs_scope ON faqs(scope, sort_order);
      CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
      CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
      CREATE INDEX IF NOT EXISTS idx_leads_request_hash ON leads(request_hash);
      CREATE INDEX IF NOT EXISTS idx_leads_tracking_hash ON leads(tracking_token_hash);
      CREATE INDEX IF NOT EXISTS idx_bookings_interval ON bookings(starts_at, ends_at, status);
      CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
      CREATE INDEX IF NOT EXISTS idx_outbox_status_next ON email_outbox(status, next_attempt_at);
    `,
  },
]

async function ensureSqliteCompatColumns(db) {
  const columnAdditions = [
    ['services', 'created_at', "TEXT NOT NULL DEFAULT ''"],
    ['services', 'updated_at', "TEXT NOT NULL DEFAULT ''"],
    ['plans', 'published', 'INTEGER NOT NULL DEFAULT 1'],
    ['case_studies', 'kind', "TEXT NOT NULL DEFAULT 'client'"],
    ['case_studies', 'published_at', 'TEXT'],
    ['posts', 'seo_title', 'TEXT'],
    ['posts', 'seo_description', 'TEXT'],
    ['posts', 'published', 'INTEGER NOT NULL DEFAULT 0'],
    ['posts', 'created_at', "TEXT NOT NULL DEFAULT ''"],
    ['faqs', 'published', 'INTEGER NOT NULL DEFAULT 1'],
    ['testimonials', 'consent_to_publish', 'INTEGER NOT NULL DEFAULT 0'],
    ['testimonials', 'created_at', "TEXT NOT NULL DEFAULT ''"],
    ['meeting_types', 'buffer_min', 'INTEGER NOT NULL DEFAULT 15'],
    ['availability_rules', 'active', 'INTEGER NOT NULL DEFAULT 1'],
    ['blocked_dates', 'end_date', 'TEXT'],
    ['leads', 'notes', "TEXT NOT NULL DEFAULT ''"],
    ['leads', 'consent_at', 'TEXT'],
    ['leads', 'ip_hash', 'TEXT'],
    ['leads', 'user_agent_hash', 'TEXT'],
    ['bookings', 'phone', "TEXT NOT NULL DEFAULT ''"],
    ['bookings', 'company', "TEXT NOT NULL DEFAULT ''"],
    ['bookings', 'service', "TEXT NOT NULL DEFAULT ''"],
    ['bookings', 'budget_range', "TEXT NOT NULL DEFAULT ''"],
    ['bookings', 'consent_at', 'TEXT'],
    ['bookings', 'cancelled_at', 'TEXT'],
    ['bookings', 'cancel_reason', 'TEXT'],
    ['bookings', 'ip_hash', 'TEXT'],
    ['bookings', 'user_agent_hash', 'TEXT'],
  ]

  for (const [table, column, definition] of columnAdditions) {
    const info = await db.all(`PRAGMA table_info(${table})`)
    if (!info.some((col) => col.name === column)) {
      await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    }
  }
}

async function ensurePostgresCompatColumns(db) {
  const statements = [
    `ALTER TABLE case_studies ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'client'`,
    `ALTER TABLE case_studies ADD COLUMN IF NOT EXISTS published_at TEXT`,
    `ALTER TABLE plans ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT true`,
    `ALTER TABLE faqs ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT true`,
    `ALTER TABLE posts ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT false`,
    `ALTER TABLE testimonials ADD COLUMN IF NOT EXISTS consent_to_publish BOOLEAN NOT NULL DEFAULT false`,
    `ALTER TABLE meeting_types ADD COLUMN IF NOT EXISTS buffer_min INTEGER NOT NULL DEFAULT 15`,
    `ALTER TABLE availability_rules ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true`,
    `ALTER TABLE blocked_dates ADD COLUMN IF NOT EXISTS end_date TEXT`,
    `ALTER TABLE leads ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE leads ADD COLUMN IF NOT EXISTS consent_at TEXT`,
    `ALTER TABLE leads ADD COLUMN IF NOT EXISTS ip_hash TEXT`,
    `ALTER TABLE leads ADD COLUMN IF NOT EXISTS user_agent_hash TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS company TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS service TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS budget_range TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS consent_at TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_at TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancel_reason TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ip_hash TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_agent_hash TEXT`,
  ]
  for (const sql of statements) {
    await db.exec(sql)
  }
}

export async function runMigrations(db) {
  if (db.dialect === 'postgres') {
    await db.exec(`SELECT pg_advisory_lock(${MIGRATION_LOCK_ID})`)
  }

  try {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      )
    `)

    const appliedRows = await db.all('SELECT id FROM schema_migrations')
    const applied = new Set(appliedRows.map((row) => row.id))
    const migrations = db.dialect === 'postgres' ? postgresMigrations : sqliteMigrations

    for (const migration of migrations) {
      if (applied.has(migration.id)) continue
      await db.exec(migration.sql)
      await db.run(
        'INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)',
        [migration.id, new Date().toISOString()],
      )
    }

    if (db.dialect === 'sqlite') {
      await ensureSqliteCompatColumns(db)
    } else {
      await ensurePostgresCompatColumns(db)
    }
  } finally {
    if (db.dialect === 'postgres') {
      await db.exec(`SELECT pg_advisory_unlock(${MIGRATION_LOCK_ID})`)
    }
  }
}
