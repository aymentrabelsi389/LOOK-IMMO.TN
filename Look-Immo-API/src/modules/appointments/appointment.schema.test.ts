import { createAppointmentSchema } from './appointment.schema';

// What the property page sends for a visitor who is not logged in.
const guest = { clientName: 'Sami Ben Ali', clientPhone: '+216 98 123 456', date: '2027-01-10', time: '10:00', propertyId: 'p1' };
const parse = (body: object) => createAppointmentSchema.safeParse({ body });

describe('createAppointmentSchema: guest bookings', () => {
    it('accepts a guest booking with name and phone, with or without the empty honeypot', () => {
        expect(parse(guest).success).toBe(true);
        expect(parse({ ...guest, website: '' }).success).toBe(true);
        expect(parse({ ...guest, clientEmail: 'sami@example.com' }).success).toBe(true);
    });

    it('rejects a filled honeypot (bot)', () => {
        const r = parse({ ...guest, website: 'http://spam.example' });
        expect(r.success).toBe(false);
    });

    it('still requires a way to reach the visitor', () => {
        const { clientPhone: _omit, ...noContact } = guest;
        expect(parse(noContact).success).toBe(false);
    });
});
