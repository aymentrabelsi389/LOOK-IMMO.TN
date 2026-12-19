import { describe, expect, it } from 'vitest';
import { buildBlogPostMeta, buildPropertyMeta, normalizeProperty, truncate } from './seoMeta.mjs';

const SITE = 'https://look-immo.tn';
const opts = { siteUrl: SITE, pathname: '/property/p1' };

// Shape returned by GET /api/properties/:id (field names as the API sends them).
const apiProperty = {
  id: 'p1',
  title: 'Villa  2 niveaux\nindépendants',
  description: 'TU CHERCHES UNE VILLA ?!\nÀ El Manzah 5…\n📍 Angle de 2 rues',
  price: 1_550_000,
  type: 'sale', // sale / rent
  category: 'villa', // property type
  city: 'Menzah',
  zone: 'El Manzah 5',
  status: 'available',
  images: [
    JSON.stringify({ thumb: '/uploads/a-thumb.webp', medium: '/uploads/a-medium.webp', large: '/uploads/a-large.webp' }),
    '/uploads/legacy.jpg',
  ],
  features: { bedrooms: 4, bathrooms: 2, area: 600 },
  createdAt: '2026-12-01T00:00:00.000Z',
};

describe('buildPropertyMeta (API field names)', () => {
  const meta = buildPropertyMeta(apiProperty, opts);

  it('says what it is, sale or rent, and where — in the title', () => {
    expect(meta.title).toBe('Villa 2 niveaux indépendants - Villa à vendre à Menzah | Look Immo');
  });

  it('marks rentals as such', () => {
    expect(buildPropertyMeta({ ...apiProperty, type: 'rent' }, opts).title).toContain('Villa à louer à Menzah');
  });

  it('builds a one-line description under 160 chars with type, place and key facts', () => {
    expect(meta.description.startsWith('Villa à vendre à Menzah, El Manzah 5. 4 chambres, 2 SDB, 600 m².')).toBe(true);
    expect(meta.description.length).toBeLessThanOrEqual(160);
    expect(meta.description).not.toMatch(/\n/);
  });

  it('uses public image URLs on the site origin, never an internal host', () => {
    expect(meta.image).toBe(`${SITE}/uploads/a-large.webp`);
    expect(meta.jsonLd.image).toEqual([`${SITE}/uploads/a-large.webp`, `${SITE}/uploads/legacy.jpg`]);
  });

  it('emits RealEstateListing data with price, currency, availability and address', () => {
    expect(meta.jsonLd).toMatchObject({
      '@type': 'RealEstateListing',
      url: `${SITE}/property/p1`,
      offers: { price: 1_550_000, priceCurrency: 'TND', availability: 'https://schema.org/InStock' },
      address: { addressLocality: 'Menzah', streetAddress: 'El Manzah 5', addressCountry: 'TN' },
    });
    expect(buildPropertyMeta({ ...apiProperty, status: 'sold' }, opts).jsonLd.offers.availability).toBe(
      'https://schema.org/SoldOut',
    );
  });

  it('honours legacy type tags in the description and hides them', () => {
    const tagged = { ...apiProperty, category: 'apartment', description: '[METADATA:TYPE=duplex] Beau duplex' };
    const m = buildPropertyMeta(tagged, opts);
    expect(m.title).toContain('Duplex à vendre');
    expect(m.description).not.toContain('METADATA');
    expect(m.jsonLd.description).toBe('Beau duplex');
  });

  it('copes with missing city, features and images', () => {
    const m = buildPropertyMeta({ id: 'p2', title: 'Terrain', type: 'sale', category: 'land' }, opts);
    expect(m.title).toBe('Terrain - Terrain à vendre | Look Immo');
    expect(m.image).toBe('');
    expect(m.description).not.toMatch(/undefined|0 m²/);
  });

  it('returns null for a missing property (caller falls back to defaults)', () => {
    expect(buildPropertyMeta(null, opts)).toBeNull();
  });
});

describe('normalizeProperty', () => {
  it('leaves an already-adapted property alone', () => {
    const adapted = { id: 'x', type: 'villa', listingType: 'rent', location: { city: 'Sousse' } };
    expect(normalizeProperty(adapted)).toBe(adapted);
  });
});

describe('buildBlogPostMeta', () => {
  const post = {
    id: 'b1',
    title: "Le marché de l'immobilier en Tunisie",
    excerpt: 'Prix, tendances\net conseils.',
    createdAt: '2026-11-01',
    updatedAt: '2026-11-02',
  };

  it('never puts an inline base64 image into og:image or JSON-LD', () => {
    const m = buildBlogPostMeta({ ...post, image: 'data:image/jpeg;base64,/9j/AAAA' }, { siteUrl: SITE, pathname: '/blog-post/b1' });
    expect(m.image).toBe('');
    expect(m.jsonLd.image).toBeUndefined();
  });

  it('resolves an uploaded image against the public site', () => {
    const m = buildBlogPostMeta({ ...post, image: '/uploads/blog.webp' }, { siteUrl: SITE, pathname: '/blog-post/b1' });
    expect(m.image).toBe(`${SITE}/uploads/blog.webp`);
  });

  it('flattens the description to one line', () => {
    expect(buildBlogPostMeta(post, { siteUrl: SITE, pathname: '/blog-post/b1' }).description).toBe('Prix, tendances et conseils.');
  });
});

describe('truncate', () => {
  it('cuts at a word boundary and marks the cut', () => {
    const out = truncate('un deux trois quatre cinq six sept huit', 20);
    expect(out.length).toBeLessThanOrEqual(20);
    expect(out.endsWith('…')).toBe(true);
    expect(out).toBe('un deux trois…');
  });
});
