const requiredPublicVars = [
  'VITE_APPWRITE_ENDPOINT',
  'VITE_APPWRITE_PROJECT_ID',
  'VITE_APPWRITE_DATABASE_ID',
  'VITE_APPWRITE_BUCKET_FILES',
] as const

export type PublicConfig = {
  appName: string
  siteUrl: string
  timezone: string
  appwriteEndpoint: string
  appwriteProjectId: string
  appwriteDatabaseId: string
  appwriteBucketFiles: string
  leadIntakeFunctionId: string
  trackAccessFunctionId: string
  missing: string[]
}

export function getPublicConfig(): PublicConfig {
  const env = import.meta.env
  const missing = requiredPublicVars.filter((key) => !env[key])

  return {
    appName: env.VITE_APP_NAME || 'Ismail Software House',
    siteUrl: env.VITE_SITE_URL || 'http://localhost:5173',
    timezone: env.VITE_DEFAULT_TIMEZONE || 'Asia/Karachi',
    appwriteEndpoint: env.VITE_APPWRITE_ENDPOINT || '',
    appwriteProjectId: env.VITE_APPWRITE_PROJECT_ID || '',
    appwriteDatabaseId: env.VITE_APPWRITE_DATABASE_ID || '',
    appwriteBucketFiles: env.VITE_APPWRITE_BUCKET_FILES || 'files',
    leadIntakeFunctionId: env.VITE_APPWRITE_FN_LEAD_INTAKE || '',
    trackAccessFunctionId: env.VITE_APPWRITE_FN_TRACK_ACCESS || '',
    missing,
  }
}
