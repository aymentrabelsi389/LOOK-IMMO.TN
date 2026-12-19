/**
 * sitemap.xml, built on request from the live API (and cached briefly), so
 * every listing and blog post is in it as soon as it's published.
 *
 * It used to be generated at image build time, where the backend isn't
 * reachable, so it only ever held the 4 static routes.
 */

const STATIC_ROUTES = [
  { loc: '/', changefreq: 'daily', priority: '1.0' },
  { loc: '/listings', changefreq: 'daily', priority: '0.9' },
  { loc: '/blog', changefreq: 'weekly', priority: '0.6' },
  { loc: '/contact', changefreq: 'monthly', priority: '0.4' },
];

// The public properties endpoint caps `limit` at 100, so page through it.
const PAGE_SIZE = 100;
const MAX_PAGES = 50; // safety stop: 5,000 listings

const escapeXml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function toIsoDate(value) {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().split('T')[0];
}

/**
 * Fetch every item of a paginated list. `pick` extracts { items, totalPages }
 * from one page's JSON. Throws if any page fails, so a partial list is
 * never served as if it were complete.
 */
async function fetchAllPages(fetchJson, urlForPage, pick) {
  const items = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const json = await fetchJson(urlForPage(page));
    if (!json) throw new Error(`sitemap source failed: ${urlForPage(page)}`);
    const { items: pageItems, totalPages } = pick(json);
    items.push(...pageItems);
    if (page >= (totalPages || 1) || pageItems.length === 0) break;
  }
  return items;
}

export async function collectSitemapEntries(fetchJson, apiUrl) {
  const [properties, posts] = await Promise.all([
    fetchAllPages(
      fetchJson,
      (page) => `${apiUrl}/properties?page=${page}&limit=${PAGE_SIZE}`,
      (j) => ({ items: j.data ?? [], totalPages: j.pagination?.totalPages }),
    ),
    fetchAllPages(
      fetchJson,
      (page) => `${apiUrl}/blog?page=${page}&limit=${PAGE_SIZE}`,
      (j) => ({ items: j.posts ?? j.data ?? [], totalPages: j.totalPages }),
    ),
  ]);

  return [
    ...STATIC_ROUTES,
    ...properties.map((p) => ({
      loc: `/property/${encodeURIComponent(p.id)}`,
      lastmod: p.updatedAt || p.createdAt,
      changefreq: 'weekly',
      priority: '0.8',
    })),
    ...posts
      .filter((p) => p.published !== false)
      .map((p) => ({
        loc: `/blog-post/${encodeURIComponent(p.id)}`,
        lastmod: p.updatedAt || p.createdAt,
        changefreq: 'monthly',
        priority: '0.5',
      })),
  ];
}

export function buildSitemapXml(entries, siteUrl) {
  const urls = entries
    .map((e) => {
      const lastmod = toIsoDate(e.lastmod);
      return [
        '  <url>',
        `    <loc>${escapeXml(siteUrl + e.loc)}</loc>`,
        lastmod && `    <lastmod>${lastmod}</lastmod>`,
        e.changefreq && `    <changefreq>${e.changefreq}</changefreq>`,
        e.priority && `    <priority>${e.priority}</priority>`,
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * Returns a function producing the sitemap XML, cached for `ttlMs`. If the API
 * fails, the last good sitemap is kept; with none yet, the static routes are
 * served (never an error page to a crawler).
 */
export function createSitemapProvider({ fetchJson, apiUrl, siteUrl, ttlMs = 15 * 60 * 1000, now = Date.now }) {
  let cached = null;
  let cachedAt = 0;
  return async function getSitemap() {
    if (cached && now() - cachedAt < ttlMs) return cached;
    try {
      cached = buildSitemapXml(await collectSitemapEntries(fetchJson, apiUrl), siteUrl);
      cachedAt = now();
      return cached;
    } catch (err) {
      console.warn(`[sitemap] ${err.message}; serving ${cached ? 'last good' : 'static-only'} sitemap.`);
      return cached ?? buildSitemapXml(STATIC_ROUTES, siteUrl);
    }
  };
}
