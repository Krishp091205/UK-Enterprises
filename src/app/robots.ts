import type { MetadataRoute } from 'next'

// Signed-in areas and one-off links stay out of search results.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/buyer', '/seller', '/pay', '/pending', '/set-password'] },
  }
}
