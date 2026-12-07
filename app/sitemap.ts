import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://journal.vz.gay';
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${base}/journals`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/search`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/matrix`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/precheck`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/cfp`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/shelf`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
  ];
}
