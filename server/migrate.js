
export async function migrate(pool) {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      summary TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT '',
      deliverables TEXT[] NOT NULL DEFAULT '{}',
      tech_tags TEXT[] NOT NULL DEFAULT '{}',
      timeline_range TEXT NOT NULL DEFAULT '',
      faq TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0,
      published BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS case_studies (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      client_name TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      challenge TEXT NOT NULL DEFAULT '',
      solution TEXT NOT NULL DEFAULT '',
      results TEXT[] NOT NULL DEFAULT '{}',
      stack TEXT[] NOT NULL DEFAULT '{}',
      duration TEXT NOT NULL DEFAULT '',
      published BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS testimonials (
      id TEXT PRIMARY KEY,
      author_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      quote TEXT NOT NULL,
      verified BOOLEAN NOT NULL DEFAULT false,
      published BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      tags TEXT[] NOT NULL DEFAULT '{}',
      cover_file_id TEXT,
      seo_title TEXT,
      seo_description TEXT,
      published_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price_from_pkr NUMERIC(14,2),
      price_from_usd NUMERIC(14,2),
      features TEXT[] NOT NULL DEFAULT '{}',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS faqs (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      scope TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meeting_types (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      duration_min INTEGER NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      active BOOLEAN NOT NULL DEFAULT true
    );

    CREATE TABLE IF NOT EXISTS availability_rules (
      id TEXT PRIMARY KEY,
      weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      buffer_min INTEGER NOT NULL DEFAULT 0,
      meeting_type_ids TEXT[] NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS availability_exceptions (
      id TEXT PRIMARY KEY,
      date DATE NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('blocked', 'extra')),
      start_time TEXT,
      end_time TEXT
    );

    CREATE TABLE IF NOT EXISTS leads (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ref TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL,
      service TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'New',
      tracking_token_hash TEXT,
      tracking_expires_at TIMESTAMPTZ,
      request_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      ref TEXT UNIQUE NOT NULL,
      lead_id UUID REFERENCES leads(id),
      meeting_type_id TEXT NOT NULL REFERENCES meeting_types(id),
      starts_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      timezone TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      topic TEXT NOT NULL,
      meeting_url TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending','confirmed','rescheduled','cancelled','completed')),
      manage_token_hash TEXT UNIQUE NOT NULL,
      manage_expires_at TIMESTAMPTZ NOT NULL,
      request_hash TEXT NOT NULL,
      buffer_min INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS booking_locks (
      interval_start TIMESTAMPTZ PRIMARY KEY,
      booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_services_published ON services(published, sort_order);
    CREATE INDEX IF NOT EXISTS idx_case_studies_published ON case_studies(published);
    CREATE INDEX IF NOT EXISTS idx_testimonials_published ON testimonials(published, verified);
    CREATE INDEX IF NOT EXISTS idx_posts_published_at ON posts(published_at);
    CREATE INDEX IF NOT EXISTS idx_plans_order ON plans(sort_order);
    CREATE INDEX IF NOT EXISTS idx_faqs_scope ON faqs(scope, sort_order);
    CREATE INDEX IF NOT EXISTS idx_availability_weekday ON availability_rules(weekday);
    CREATE INDEX IF NOT EXISTS idx_availability_exceptions_date ON availability_exceptions(date);
    CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
    CREATE INDEX IF NOT EXISTS idx_leads_request_hash ON leads(request_hash);
    CREATE INDEX IF NOT EXISTS idx_leads_tracking_hash ON leads(tracking_token_hash);
    CREATE INDEX IF NOT EXISTS idx_bookings_interval ON bookings(starts_at, ends_at);
    CREATE INDEX IF NOT EXISTS idx_bookings_email ON bookings(email);
    CREATE INDEX IF NOT EXISTS idx_bookings_manage_hash ON bookings(manage_token_hash);
  `)
}
