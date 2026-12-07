import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/docs', '/docs/', '/api/', '/_cf_internal/', '/__ojs/'],
      },
    ],
    sitemap: 'https://journal.vz.gay/sitemap.xml',
  };
}
