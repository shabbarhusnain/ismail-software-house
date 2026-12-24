// Local development entrypoint: always uses SQLite regardless of DATABASE_URL in .env.backend
process.env.DATABASE_URL = ''
await import('./app.js')
