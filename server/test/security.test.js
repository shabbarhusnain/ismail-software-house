import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

test('source contains no Appwrite runtime dependency or public secret variable', () => {
  const sourceFiles = [
    'src/services/publicContent.ts',
    'src/services/leadIntake.ts',
    'src/config/env.ts',
  ].map((file) => fs.readFileSync(file, 'utf8')).join('\n')
  assert.doesNotMatch(sourceFiles, /Appwrite|appwrite|VITE_APPWRITE/)
  const rootEnv = fs.readFileSync('.env', 'utf8')
  assert.doesNotMatch(rootEnv, /(API_KEY|SECRET|PASSWORD|TOKEN)\s*=/i)
})

test('PostgreSQL migration includes extensions, public content, leads, bookings and locks', () => {
  const migration = fs.readFileSync('server/migrate.js', 'utf8')
  for (const required of [
    'CREATE EXTENSION IF NOT EXISTS pgcrypto',
    'CREATE TABLE IF NOT EXISTS services',
    'CREATE TABLE IF NOT EXISTS leads',
    'CREATE TABLE IF NOT EXISTS bookings',
    'CREATE TABLE IF NOT EXISTS booking_locks',
  ]) {
    assert.match(migration, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
})

test('backend rejects non-public collections with an allowlist', () => {
  const app = fs.readFileSync('server/app.js', 'utf8')
  assert.match(app, /publicCollections = new Set/)
  assert.match(app, /case-studies/)
  assert.match(app, /Collection not found/)
})
