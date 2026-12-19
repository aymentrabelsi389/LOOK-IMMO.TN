// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Property } from '@/types';

// Titles are machine-translated on the fly; keep the original in tests.
vi.mock('@/hooks/useAutoTranslate', () => ({ useAutoTranslate: (text?: string) => ({ displayText: text }) }));

import PropertyCard from './PropertyCard';
import { PropertyHeader } from './PropertyHeader';

const villa = (features: Partial<Property['features']>, extra: Partial<Property> = {}) => ({
  id: 'p1', title: 'Villa 2 niveaux', price: 1550000, listingType: 'sale', type: 'villa',
  location: { city: 'Menzah' }, images: [], features: { bedrooms: 0, bathrooms: 0, area: 607, ...features },
  ...extra,
}) as unknown as Property;

afterEach(cleanup);

describe('PropertyCard: missing features', () => {
  const card = (p: Property) => render(<MemoryRouter><PropertyCard property={p} onSelect={vi.fn()} isFavorite={false} /></MemoryRouter>);

  it('omits bedrooms and bathrooms that were never filled in (stored as 0)', () => {
    card(villa({ bedrooms: 0, bathrooms: 0 }));
    expect(screen.queryByTitle('Bedrooms')).toBeNull();
    expect(screen.queryByTitle('Bathrooms')).toBeNull();
    expect(screen.getByTitle('Area').textContent).toContain('607 m²');
  });

  it('shows them when known', () => {
    card(villa({ bedrooms: 4, bathrooms: 3 }));
    expect(screen.getByTitle('Bedrooms').textContent).toBe('4');
    expect(screen.getByTitle('Bathrooms').textContent).toBe('3');
  });
});

describe('PropertyHeader: rating', () => {
  const header = (p: Property) => render(<PropertyHeader property={p} user={null} onToggleFavorite={vi.fn()} onOpenAuth={vi.fn()} />);

  it('shows no empty stars or "N/A (0 avis)" before the first review', () => {
    header(villa({}, { ratingsCount: 0, averageRating: 0 }));
    expect(screen.queryByText('N/A')).toBeNull();
    expect(screen.queryByText(/0 avis/)).toBeNull();
  });

  it('shows the score once rated', () => {
    header(villa({}, { ratingsCount: 2, averageRating: 4.5 }));
    expect(screen.getByText('4.5')).toBeTruthy();
    expect(screen.getByText(/\(2 avis\)/)).toBeTruthy();
  });
});
