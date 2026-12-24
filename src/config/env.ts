const requiredPublicVars = ['VITE_API_URL'] as const

export type PublicConfig = {
  appName: string
  siteUrl: string
  timezone: string
  apiUrl: string
  missing: string[]
}

export function getPublicConfig(): PublicConfig {
  const env = import.meta.env
  const missing: string[] = requiredPublicVars.filter((key) => !env[key])

  return {
    appName: env.VITE_APP_NAME || 'Ismail Software House',
    siteUrl: env.VITE_SITE_URL || 'http://localhost:5173',
    timezone: env.VITE_DEFAULT_TIMEZONE || 'Asia/Karachi',
    apiUrl: (env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, ''),
    missing,
  }
}
