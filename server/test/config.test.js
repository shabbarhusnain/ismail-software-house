import assert from 'node:assert/strict'
import test from 'node:test'
import { loadServerConfig } from '../config.js'

test('development config defaults to SQLite-safe settings', () => {
  const config = loadServerConfig({
    NODE_ENV: 'development',
    SQLITE_PATH: './data/dev.sqlite',
  })
  assert.equal(config.NODE_ENV, 'development')
  assert.equal(config.PORT, 3001)
  assert.equal(config.TIMEZONE, 'Asia/Karachi')
})

test('production config requires database and long token pepper', () => {
  assert.throws(() => loadServerConfig({
    NODE_ENV: 'production',
    DATABASE_URL: '',
  }), /DATABASE_URL is required/)
  assert.throws(() => loadServerConfig({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://example.invalid/db',
    TOKEN_PEPPER: 'short',
  }), /TOKEN_PEPPER/)
})
