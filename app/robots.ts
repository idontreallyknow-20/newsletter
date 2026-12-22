import type { MetadataRoute } from 'next'
import { ADMIN_PATHS } from '@/lib/admin-paths'
import { SITE_URL } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: '*',
      // The email pages (/preferences and friends) say noindex themselves, which only works if a crawler may read them.
      disallow: ['/api/', '/login', ...ADMIN_PATHS],
    }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
