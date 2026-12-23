import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || 'https://wasalny-now.vercel.app';

  return [
    { url: `${siteUrl}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${siteUrl}/ads`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${siteUrl}/order/new`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${siteUrl}/track`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${siteUrl}/leaderboard`, changeFrequency: 'weekly', priority: 0.6 },
  ];
}
