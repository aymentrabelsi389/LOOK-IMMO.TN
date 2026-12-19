/**
 * Mirrors the meta-building logic already used client-side in
 * hooks/useSEO.ts and pages/PropertyDetailsPage.tsx / BlogPostPage.tsx,
 * so bots and real users see the same title/description/JSON-LD —
 * this file is just the server-side equivalent, run before any JS executes.
 */

// ── Bot detection ────────────────────────────────────────────────────────
// Search crawlers + link-unfurling bots (social apps). Real browsers never
// match these, so this list can be broad without affecting normal users.
const BOT_UA_PATTERNS = [
  /facebookexternalhit/i,
  /Facebot/i,
  /Twitterbot/i,
  /LinkedInBot/i,
  /WhatsApp/i,
  /TelegramBot/i,
  /Slackbot/i,
  /Discordbot/i,
  /SkypeUriPreview/i,
  /vkShare/i,
  /Googlebot/i,
  /bingbot/i,
  /DuckDuckBot/i,
  /Applebot/i,
  /Baiduspider/i,
  /YandexBot/i,
  /Pinterestbot/i,
  /redditbot/i,
  /W3C_Validator/i,
];

export function isBotUserAgent(userAgent = '') {
  return BOT_UA_PATTERNS.some((re) => re.test(userAgent));
}

// ── Image resolution (mirrors utils/imageUtils.ts) ──────────────────────
// Crawlers and link-preview bots fetch these URLs themselves, so relative
// upload paths must resolve against the PUBLIC site origin (which serves
// /uploads), never an internal service hostname.
function resolveUrl(url, publicUrl) {
  if (!url) return '';
  if (url.startsWith('data:')) return ''; // inline base64: not a fetchable URL for og:image / JSON-LD
  if (url.startsWith('/') && !url.startsWith('//')) {
    return `${publicUrl}${url}`;
  }
  return url;
}

/** property.images[] entries are either a legacy plain URL string, or a
 * JSON-stringified { thumb, medium, large, lqip } object. */
export function getImageSrc(entry, publicUrl, size = 'large') {
  if (!entry) return '';
  if (entry.startsWith('{')) {
    try {
      const parsed = JSON.parse(entry);
      if (parsed?.thumb && parsed?.medium && parsed?.large) {
        return resolveUrl(parsed[size] || parsed.large, publicUrl);
      }
    } catch {
      // not JSON — fall through to legacy string handling
    }
  }
  return resolveUrl(entry, publicUrl);
}

// ── API → page fields (mirrors adaptProperty in services/api.ts) ────────
// The API names things differently from the app: `type` is sale/rent,
// `category` is villa/apartment/…, and the city is top-level. Older
// listings may also carry [METADATA:TYPE=…] / [Type: …] tags in the
// description that override the category and must not be shown.
export function normalizeProperty(raw) {
  if (!raw) return null;
  if (raw.location && !raw.city) return raw; // already in app shape
  const description = raw.description || '';
  let type = (raw.category || 'apartment').toLowerCase();
  const typeTag = description.match(/\[METADATA:TYPE=(.*?)\]/);
  const legacyTag = description.match(/\[Type:\s*(.*?)\]/);
  if (typeTag) type = typeTag[1];
  else if (legacyTag) type = legacyTag[1].toLowerCase();

  const features = raw.features && typeof raw.features === 'object' ? raw.features : {};
  return {
    ...raw,
    type,
    listingType: raw.type,
    description: description.replace(/\[METADATA:.*?\]/g, '').replace(/\[Type:.*?\]/g, '').trim(),
    location: { city: raw.city || '', address: raw.zone || raw.address || '' },
    features,
  };
}

const squash = (s = '') => String(s).replace(/\s+/g, ' ').trim();

/** Collapse whitespace and cut at a word boundary, so search snippets aren't mid-word. */
export function truncate(text, max) {
  const clean = squash(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max * 0.6 ? cut.lastIndexOf(' ') : cut.length)}…`;
}

// ── HTML escaping — meta content comes from admin-entered data, still
// treat it as untrusted when injecting into a raw HTML string. ──────────
export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PROPERTY_TYPE_LABELS = {
  apartment: 'Appartement',
  villa: 'Villa',
  depot: 'Dépôt',
  commercial: 'Bureau / Local',
  land: 'Terrain',
  studio: 'Studio',
  duplex: 'Duplex',
  triplex: 'Triplex',
  penthouse: 'Penthouse',
  commerce: 'Commerce',
};

const DEFAULT_META = {
  title: 'Look Immo | Premium Real Estate Tunisia',
  description:
    "Plateforme immobilière haut de gamme en Tunisie. Vente et location d'appartements, villas, bureaux, et terrains.",
  image: null, // caller falls back to the static index.html default
};

/**
 * "Villa à vendre à Menzah" — the same wording PropertyDetailsPage shows
 * visitors (French), so bots and users get one title.
 */
export function buildPropertyMeta(rawProperty, { siteUrl, pathname }) {
  const property = normalizeProperty(rawProperty);
  if (!property) return null;
  const typeLabel = PROPERTY_TYPE_LABELS[property.type] || 'Bien';
  const listing = property.listingType === 'sale' ? 'à vendre' : 'à louer';
  const city = property.location.city;
  const zone = property.location.address && property.location.address !== city ? property.location.address : '';
  const f = property.features;

  const title = `${squash(property.title)} - ${typeLabel} ${listing}${city ? ` à ${city}` : ''} | Look Immo`;
  const facts = [
    f.bedrooms ? `${f.bedrooms} chambres` : '',
    f.bathrooms ? `${f.bathrooms} SDB` : '',
    f.area ? `${f.area} m²` : '',
  ].filter(Boolean).join(', ');
  const description = truncate(
    `${typeLabel} ${listing}${city ? ` à ${city}` : ''}${zone ? `, ${zone}` : ''}.${facts ? ` ${facts}.` : ''} ${property.description || "Découvrez les photos et détails de cette propriété d'exception."}`,
    160,
  );
  const image = getImageSrc(property.images?.[0], siteUrl, 'large');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: squash(property.title),
    description: truncate(property.description || description, 500),
    url: `${siteUrl}${pathname}`,
    image: (property.images || []).map((img) => getImageSrc(img, siteUrl, 'large')).filter(Boolean),
    datePosted: property.createdAt,
    offers: {
      '@type': 'Offer',
      price: property.price,
      priceCurrency: 'TND',
      availability:
        property.status === 'available' ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
    },
    address: {
      '@type': 'PostalAddress',
      addressLocality: city || undefined,
      streetAddress: zone || undefined,
      addressCountry: 'TN',
    },
  };

  return { title, description, image, jsonLd };
}

export function buildBlogPostMeta(post, { siteUrl, pathname }) {
  if (!post) return null;
  const title = `${post.title} | Look Immo Blog`;
  const description = truncate(post.excerpt || post.content?.replace(/<[^>]+>/g, ' ') || DEFAULT_META.description, 160);
  const image = getImageSrc(post.image, siteUrl, 'large');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    image: image || undefined,
    datePublished: post.createdAt,
    dateModified: post.updatedAt,
    url: `${siteUrl}${pathname}`,
    author: { '@type': 'Organization', name: 'Look Immo' },
  };

  return { title, description, image, jsonLd };
}

export function defaultMeta() {
  return { ...DEFAULT_META };
}
