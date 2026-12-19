import { describe, expect, it, vi } from 'vitest';
import { createSitemapProvider } from './sitemap.mjs';

const API = 'http://backend:5000/api';
const SITE = 'https://look-immo.tn';

// Fake API with the real response shapes: properties are paginated
// ({ data, pagination }, max 100 per page for the public), blog is { posts, totalPages }.
function fakeApi({ properties = 150, failOn } = {}) {
  const all = Array.from({ length: properties }, (_, i) => ({ id: `p${i + 1}`, updatedAt: '2026-12-10T08:00:00Z' }));
  return vi.fn(async (url) => {
    if (failOn && url.includes(failOn)) return null;
    const u = new URL(url);
    const page = Number(u.searchParams.get('page'));
    const limit = Number(u.searchParams.get('limit'));
    if (u.pathname.endsWith('/properties')) {
      return {
        data: all.slice((page - 1) * limit, page * limit),
        pagination: { total: all.length, page, limit, totalPages: Math.ceil(all.length / limit) },
      };
    }
    return {
      posts: [
        { id: 'b1', published: true, createdAt: '2026-11-01' },
        { id: 'draft', published: false, createdAt: '2026-11-02' },
      ],
      total: 2, page: 1, limit, totalPages: 1,
    };
  });
}

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

describe('live sitemap', () => {
  it('lists static pages, every property across all API pages, and published posts only', async () => {
    const getSitemap = createSitemapProvider({ fetchJson: fakeApi(), apiUrl: API, siteUrl: SITE });
    const urls = locs(await getSitemap());

    expect(urls.slice(0, 4)).toEqual([`${SITE}/`, `${SITE}/listings`, `${SITE}/blog`, `${SITE}/contact`]);
    expect(urls.filter((u) => u.includes('/property/'))).toHaveLength(150); // 2 API pages of 100
    expect(urls).toContain(`${SITE}/property/p150`);
    expect(urls).toContain(`${SITE}/blog-post/b1`);
    expect(urls).not.toContain(`${SITE}/blog-post/draft`);
  });

  it('is valid sitemap XML with lastmod dates', async () => {
    const xml = await createSitemapProvider({ fetchJson: fakeApi({ properties: 1 }), apiUrl: API, siteUrl: SITE })();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain('<lastmod>2026-12-10</lastmod>');
  });

  it('caches, so crawlers do not hit the API on every request', async () => {
    const api = fakeApi({ properties: 1 });
    let t = 0;
    const getSitemap = createSitemapProvider({ fetchJson: api, apiUrl: API, siteUrl: SITE, ttlMs: 1000, now: () => t });
    await getSitemap();
    const calls = api.mock.calls.length;
    t = 999;
    await getSitemap();
    expect(api.mock.calls.length).toBe(calls);
    t = 1001;
    await getSitemap();
    expect(api.mock.calls.length).toBeGreaterThan(calls);
  });

  it('keeps the last good sitemap if the API later fails, rather than shrinking it', async () => {
    let fail = false;
    const good = fakeApi({ properties: 3 });
    const api = vi.fn(async (url) => (fail ? null : good(url)));
    let t = 0;
    const getSitemap = createSitemapProvider({ fetchJson: api, apiUrl: API, siteUrl: SITE, ttlMs: 10, now: () => t });
    const first = await getSitemap();
    fail = true;
    t = 100;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await getSitemap()).toBe(first);
  });

  it('serves the static pages if the API has never answered (never an error)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const xml = await createSitemapProvider({ fetchJson: fakeApi({ failOn: '/properties' }), apiUrl: API, siteUrl: SITE })();
    expect(locs(xml)).toEqual([`${SITE}/`, `${SITE}/listings`, `${SITE}/blog`, `${SITE}/contact`]);
  });
});
