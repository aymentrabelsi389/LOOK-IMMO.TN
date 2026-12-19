// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Property, User } from '@/types';

// The real pickers are popovers; plain inputs keep the test about the form.
vi.mock('@/components/ui/DateTimePicker', () => ({
  CustomDatePicker: ({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) => (
    <input id={id} aria-label="date" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
  CustomTimePicker: ({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) => (
    <input id={id} aria-label="time" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

import { PropertyBookingForm, ContactTab } from './PropertyBookingForm';

const property = { id: 'p1', title: 'Superbe villa' } as Property;
const user = { id: 'u1', name: 'Client Connu', email: 'client@example.com', phone: '+216 20 000 000' } as User;

const setup = (currentUser: User | null) => {
  const onBookAppointment = vi.fn().mockResolvedValue(undefined);
  const onSendMessage = vi.fn().mockResolvedValue(undefined);
  const onOpenAuth = vi.fn();
  // The page owns the open tab (so the mobile bar can open it); mirror that.
  const Page = () => {
    const [tab, setTab] = useState<ContactTab>('message');
    return <PropertyBookingForm property={property} user={currentUser} onOpenAuth={onOpenAuth} contactTab={tab}
      onContactTabChange={setTab} onBookAppointment={onBookAppointment} onSendMessage={onSendMessage} />;
  };
  render(<Page />);
  return { onBookAppointment, onSendMessage, onOpenAuth, ue: userEvent.setup() };
};

const openBookingTab = (ue: ReturnType<typeof userEvent.setup>) =>
  ue.click(screen.getByRole('button', { name: /Prendre Rendez-vous/i }));

const submitButton = () => document.querySelector<HTMLButtonElement>('form button[type="submit"]')!;
const isRequired = (label: RegExp) => (screen.getByLabelText(label) as HTMLInputElement).required;

afterEach(cleanup);

describe('PropertyBookingForm', () => {
  it('lets a visitor book a visit without an account, sending their contact details', async () => {
    const { onBookAppointment, onOpenAuth, ue } = setup(null);
    await openBookingTab(ue);

    expect(screen.queryByText(/Connexion requise/i)).toBeNull();
    await ue.type(screen.getByLabelText(/Nom complet/i), 'Sami Ben Ali');
    await ue.type(screen.getByLabelText(/Téléphone \/ WhatsApp/i), '+216 98 123 456');
    await ue.type(screen.getByLabelText('date'), '2027-01-10');
    await ue.type(screen.getByLabelText('time'), '10:00');
    await ue.click(submitButton());

    expect(onOpenAuth).not.toHaveBeenCalled();
    expect(onBookAppointment).toHaveBeenCalledWith(expect.objectContaining({
      clientName: 'Sami Ben Ali', clientPhone: '+216 98 123 456', clientEmail: '', website: '',
      propertyId: 'p1', date: '2027-01-10', time: '10:00',
    }));
  });

  it('requires name and phone from a visitor, email only for messages', async () => {
    const { ue } = setup(null);
    await openBookingTab(ue);
    expect(isRequired(/Nom complet/i)).toBe(true);
    expect(isRequired(/Téléphone \/ WhatsApp/i)).toBe(true);
    expect(isRequired(/Email \(optionnel\)/i)).toBe(false);

    await ue.click(screen.getByRole('button', { name: /Envoyer un Message/i }));
    expect(isRequired(/^Email \*/i)).toBe(true);
  });

  it('uses the account details for a logged-in client and shows no guest fields', async () => {
    const { onBookAppointment, ue } = setup(user);
    await openBookingTab(ue);

    expect(screen.queryByLabelText(/Nom complet/i)).toBeNull();
    expect(screen.getByText('Client Connu')).toBeTruthy();
    await ue.type(screen.getByLabelText('date'), '2027-01-10');
    await ue.type(screen.getByLabelText('time'), '10:00');
    await ue.click(submitButton());

    expect(onBookAppointment).toHaveBeenCalledWith(expect.objectContaining({
      clientName: 'Client Connu', clientEmail: 'client@example.com', clientPhone: '+216 20 000 000',
    }));
  });
});
