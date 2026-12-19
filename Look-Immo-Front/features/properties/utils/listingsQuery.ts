import type { FilterState } from '@/types';
import { DEFAULT_MAX_PRICE, LAND_OR_HOTDEAL_MAX_PRICE, LISTINGS_PER_PAGE } from '@/constants/filterConstants';

/** Top of the price slider: land and hot deals run to a higher ceiling. */
export const getMaxPriceLimit = (filters: FilterState): number =>
  filters.propertyType === 'land' || filters.isHotDeal ? LAND_OR_HOTDEAL_MAX_PRICE : DEFAULT_MAX_PRICE;

/**
 * Server query for the public listings page. Filters left at their "any"
 * value are omitted, and a max price at the slider's ceiling means "no
 * limit", so it isn't sent either.
 */
export const buildListingsQuery = (
  filters: FilterState,
  page: number,
): Record<string, string | number | undefined> => {
  const params: Record<string, string | number | undefined> = {
    page,
    limit: LISTINGS_PER_PAGE,
    excludeSold: 'true', // Always hide sold/rented properties from public listing
  };
  if (filters.query) params.search = filters.query;
  if (filters.listingType !== 'all') params.type = filters.listingType;
  if (filters.propertyType !== 'all') params.category = filters.propertyType;
  if (filters.city !== 'all') params.city = filters.city;
  if (filters.maxPrice < getMaxPriceLimit(filters)) params.maxPrice = filters.maxPrice;
  if (filters.minPrice > 0) params.minPrice = filters.minPrice;
  if (filters.minBedrooms > 0) params.minBedrooms = filters.minBedrooms;
  if (filters.minArea && filters.minArea > 0) params.minArea = filters.minArea;
  if (filters.isHotDeal) params.isHotDeal = 'true';
  return params;
};
