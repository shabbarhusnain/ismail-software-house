// Public business details. Everything personal comes from .env (VITE_*), never hard-coded.
const env = import.meta.env

export const siteInfo = {
  location: env.VITE_COMPANY_LOCATION || 'Bhowana, Chiniot, Pakistan',
  email: env.VITE_CONTACT_EMAIL || '',
  whatsapp: (env.VITE_WHATSAPP_NUMBER || '').replace(/\D/g, ''),
  hours: env.VITE_WORKING_HOURS || 'Monday to Friday, 09:00 to 17:00 (Pakistan time)',
}

export function whatsappLink(message = '') {
  if (!siteInfo.whatsapp) return ''
  return `https://wa.me/${siteInfo.whatsapp}${message ? `?text=${encodeURIComponent(message)}` : ''}`
}
