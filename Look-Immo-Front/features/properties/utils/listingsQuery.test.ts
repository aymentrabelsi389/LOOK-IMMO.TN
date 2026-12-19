import { describe, expect, it } from 'vitest';
import type { FilterState } from '@/types';
import { DEFAULT_MAX_PRICE, LAND_OR_HOTDEAL_MAX_PRICE, LISTINGS_PER_PAGE } from '@/constants/filterConstants';
import { buildListingsQuery, getMaxPriceLimit } from './listingsQuery';

// Filters as a visitor first sees them: everything set to "any".
const anyFilters: FilterState = {
  query: '',
  listingType: 'all',
  propertyType: 'all',
  minPrice: 0,
  maxPrice: DEFAULT_MAX_PRICE,
  minBedrooms: 0,
  minArea: 0,
  city: 'all',
  isHotDeal: false,
};

describe('buildListingsQuery', () => {
  it('sends only paging and the sold-exclusion when no filter is set', () => {
    expect(buildListingsQuery(anyFilters, 1)).toEqual({
      page: 1,
      limit: LISTINGS_PER_PAGE,
      excludeSold: 'true',
    });
  });

  it('always hides sold/rented properties, whatever the filters', () => {
    const q = buildListingsQuery({ ...anyFilters, query: 'villa', city: 'Sousse', isHotDeal: true }, 3);
    expect(q.excludeSold).toBe('true');
  });

  it('maps each filter to the parameter name the API expects', () => {
    const q = buildListingsQuery(
      {
        query: 'piscine',
        listingType: 'rent',
        propertyType: 'villa',
        city: 'Hammamet',
        minPrice: 1_000,
        maxPrice: 3_000,
        minBedrooms: 3,
        minArea: 150,
        isHotDeal: false,
      } as FilterState,
      2,
    );
    expect(q).toEqual({
      page: 2,
      limit: LISTINGS_PER_PAGE,
      excludeSold: 'true',
      search: 'piscine',
      type: 'rent',
      category: 'villa',
      city: 'Hammamet',
      minPrice: 1_000,
      maxPrice: 3_000,
      minBedrooms: 3,
      minArea: 150,
    });
  });

  it('treats a max price at the slider ceiling as "no limit"', () => {
    expect(buildListingsQuery({ ...anyFilters, maxPrice: DEFAULT_MAX_PRICE }, 1)).not.toHaveProperty('maxPrice');
    expect(buildListingsQuery({ ...anyFilters, maxPrice: DEFAULT_MAX_PRICE - 1 }, 1).maxPrice).toBe(DEFAULT_MAX_PRICE - 1);
  });

  it('uses the higher ceiling for land, so a 6M land budget is still sent as a limit', () => {
    const land = { ...anyFilters, propertyType: 'land', maxPrice: 6_000_000 } as FilterState;
    expect(buildListingsQuery(land, 1).maxPrice).toBe(6_000_000);
    expect(buildListingsQuery({ ...land, maxPrice: LAND_OR_HOTDEAL_MAX_PRICE }, 1)).not.toHaveProperty('maxPrice');
  });

  it('sends the hot-deal flag as the string the API reads', () => {
    expect(buildListingsQuery({ ...anyFilters, isHotDeal: true }, 1).isHotDeal).toBe('true');
  });
});

describe('getMaxPriceLimit', () => {
  it('is the default ceiling for ordinary searches', () => {
    expect(getMaxPriceLimit(anyFilters)).toBe(DEFAULT_MAX_PRICE);
  });

  it('is the higher ceiling for land and for hot deals', () => {
    expect(getMaxPriceLimit({ ...anyFilters, propertyType: 'land' } as FilterState)).toBe(LAND_OR_HOTDEAL_MAX_PRICE);
    expect(getMaxPriceLimit({ ...anyFilters, isHotDeal: true })).toBe(LAND_OR_HOTDEAL_MAX_PRICE);
  });
});
