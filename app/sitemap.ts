import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

const SITE_URL = 'https://clinicline-wheat.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
