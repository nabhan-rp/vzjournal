import type { MetadataRoute } from 'next';
import { detectRequestRoute } from '@/lib/seoMetadata';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const route = await detectRequestRoute();
  const base = `https://${route.portalHost}`;
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${base}/journals`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/search`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/matrix`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/precheck`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/cfp`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/feed.xml`, lastModified: now, changeFrequency: 'daily', priority: 0.7 },
    { url: `${base}/llms.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/llms-full.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
  ];
}
