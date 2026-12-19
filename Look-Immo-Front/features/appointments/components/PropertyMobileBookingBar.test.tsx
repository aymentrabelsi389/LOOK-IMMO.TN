// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Property } from '@/types';
import { PropertyMobileBookingBar } from './PropertyMobileBookingBar';

const property = { id: 'p1', title: 'Superbe villa 2S+4', price: 11000, listingType: 'rent' } as Property;

afterEach(cleanup);

describe('PropertyMobileBookingBar', () => {
  it('opens the booking form', async () => {
    const onBookVisit = vi.fn();
    render(<PropertyMobileBookingBar property={property} whatsappNumber="+216 98 000 000" onBookVisit={onBookVisit} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Réserver une visite/i }));
    expect(onBookVisit).toHaveBeenCalledOnce();
  });

  it('links to the agency WhatsApp with the property already named', () => {
    render(<PropertyMobileBookingBar property={property} whatsappNumber="+216 98 000 000" onBookVisit={vi.fn()} />);
    const href = screen.getByRole('link', { name: /WhatsApp/i }).getAttribute('href')!;
    expect(href.startsWith('https://wa.me/21698000000?text=')).toBe(true);
    const text = decodeURIComponent(href.split('text=')[1]);
    expect(text).toContain('Superbe villa 2S+4');
    expect(text).toContain(window.location.href);
  });

  it('hides the WhatsApp button when no number is configured', () => {
    render(<PropertyMobileBookingBar property={property} onBookVisit={vi.fn()} />);
    expect(screen.queryByRole('link', { name: /WhatsApp/i })).toBeNull();
  });
});
