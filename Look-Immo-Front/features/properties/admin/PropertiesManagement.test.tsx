// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Appointment, Property } from '@/types';

// Smoke test for the admin properties page: the list, its rows, the filter
// dropdowns and the appointment-history popup render and talk to each other.
// The server, contexts and the heavy edit modal are faked.

const appointments = [
  { id: 'a1', propertyId: 'p1', clientName: 'Sami Visiteur', clientEmail: 'sami@example.com', clientPhone: '+216 20 000 001', date: '2026-12-01', time: '10:00', status: 'pending', message: 'Visite samedi ?' },
] satisfies Partial<Appointment>[] as unknown as Appointment[];

vi.mock('@/context/DataContext', () => ({
  useData: () => ({ appointments, setAppointments: vi.fn(), availableLocations: ['Hammamet', 'Sousse'] }),
}));
vi.mock('@/context/ConfirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn() }) }));
vi.mock('@/services/notificationStore', () => ({ notify: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/api', () => ({
  BACKEND_URL: 'http://api.test',
  propertiesAPI: { getById: vi.fn(), update: vi.fn(), delete: vi.fn(), reorder: vi.fn() },
  uploadAPI: { upload: vi.fn() },
  appointmentsAPI: { update: vi.fn(), delete: vi.fn() },
}));
vi.mock('./PropertyModal', () => ({ default: () => null }));

import PropertiesManagement from './PropertiesManagement';

const property = (id: string, title: string, city: string) =>
  ({
    id, title, price: 450_000, type: 'villa', listingType: 'sale', status: 'available',
    location: { city, address: '' }, images: [], features: {}, priority: 0,
  }) as unknown as Property;

const properties = [property('p1', 'Villa Jasmin', 'Hammamet'), property('p2', 'Appartement Corniche', 'Sousse')];

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PropertiesManagement
          properties={properties}
          setProperties={vi.fn()}
          availableLocations={['Hammamet', 'Sousse']}
          showNotification={vi.fn()}
          user={null}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );

afterEach(cleanup);

describe('admin properties page', () => {
  it('lists every property', () => {
    renderPage();
    expect(screen.getAllByText('Villa Jasmin').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Appartement Corniche').length).toBeGreaterThan(0);
  });

  it("opens a property's appointment history from its row, and closes it", async () => {
    renderPage();
    const u = userEvent.setup();

    await u.click(screen.getAllByRole('button', { name: /1 rendez-vous/i })[0]);

    const heading = await screen.findByText('Historique des Rendez-vous');
    const modal = heading.closest('.fixed') as HTMLElement;
    expect(within(modal).getByText('Villa Jasmin')).toBeTruthy();
    expect(within(modal).getByText('Sami Visiteur')).toBeTruthy();

    await u.click(within(modal).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByText('Historique des Rendez-vous')).toBeNull();
  });
});
