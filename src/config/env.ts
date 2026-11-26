const requiredPublicVars = [
  'VITE_APPWRITE_ENDPOINT',
  'VITE_APPWRITE_PROJECT_ID',
  'VITE_APPWRITE_DATABASE_ID',
  'VITE_APPWRITE_BUCKET_FILES',
  'VITE_APPWRITE_FN_PUBLIC',
] as const

export type PublicConfig = {
  appName: string
  siteUrl: string
  timezone: string
  appwriteEndpoint: string
  appwriteProjectId: string
  appwriteDatabaseId: string
  appwriteBucketFiles: string
  publicFunctionId: string
  missing: string[]
}

export function getPublicConfig(): PublicConfig {
  const env = import.meta.env
  const missing: string[] = requiredPublicVars.filter((key) => !env[key])
  const publicFunctionId = env.VITE_APPWRITE_FN_PUBLIC || ''
  if (publicFunctionId && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(publicFunctionId)) {
    missing.push('VITE_APPWRITE_FN_PUBLIC (must be a valid Function ID)')
  }

  return {
    appName: env.VITE_APP_NAME || 'Ismail Software House',
    siteUrl: env.VITE_SITE_URL || 'http://localhost:5173',
    timezone: env.VITE_DEFAULT_TIMEZONE || 'Asia/Karachi',
    appwriteEndpoint: env.VITE_APPWRITE_ENDPOINT || '',
    appwriteProjectId: env.VITE_APPWRITE_PROJECT_ID || '',
    appwriteDatabaseId: env.VITE_APPWRITE_DATABASE_ID || '',
    appwriteBucketFiles: env.VITE_APPWRITE_BUCKET_FILES || 'files',
    publicFunctionId,
    missing,
  }
}
