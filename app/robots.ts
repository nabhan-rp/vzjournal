import type { MetadataRoute } from 'next';
import { detectRequestRoute } from '@/lib/seoMetadata';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const route = await detectRequestRoute();
  const origin = `https://${route.portalHost}`;
  const disallow = ['/docs', '/docs/', '/api/', '/auth/', '/shelf', '/_cf_internal/', '/__ojs/'];

  return {
    rules: [
      { userAgent: 'Googlebot', allow: '/', disallow },
      { userAgent: 'Googlebot-Scholar', allow: '/', disallow },
      { userAgent: 'Google-Extended', allow: '/', disallow },
      { userAgent: 'GPTBot', allow: '/', disallow },
      { userAgent: 'OAI-SearchBot', allow: '/', disallow },
      { userAgent: 'ChatGPT-User', allow: '/', disallow },
      { userAgent: 'ClaudeBot', allow: '/', disallow },
      { userAgent: 'anthropic-ai', allow: '/', disallow },
      { userAgent: 'PerplexityBot', allow: '/', disallow },
      { userAgent: 'Applebot-Extended', allow: '/', disallow },
      { userAgent: 'CCBot', allow: '/', disallow },
      { userAgent: '*', allow: '/', disallow },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
