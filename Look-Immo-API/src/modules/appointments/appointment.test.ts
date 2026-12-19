import { Response, NextFunction } from 'express';
import { prisma } from '../../core/database/prisma';
import { ForbiddenError } from '../../core/errors';
import {
    createAppointment,
    deleteAppointment,
    getAppointment,
    getAppointments,
    updateAppointment,
} from './appointment.controller';

jest.mock('../../core/logger/logger', () => ({
    logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));
jest.mock('../../core/socket/socket', () => ({ emitToAdmin: jest.fn(), emitToUser: jest.fn() }));
jest.mock('../notifications/notification.service', () => ({ createNotification: jest.fn() }));
jest.mock('../../core/database/prisma', () => ({
    prisma: {
        appointment: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
        },
        user: { findUnique: jest.fn(), findFirst: jest.fn() },
        property: { findUnique: jest.fn() },
    },
}));

const db = prisma as unknown as {
    appointment: Record<'findMany' | 'findUnique' | 'create' | 'update' | 'delete', jest.Mock>;
    user: Record<'findUnique' | 'findFirst', jest.Mock>;
};

const client = { id: 'client-1', email: 'client@example.com', role: 'client' };
const otherClient = { id: 'client-2', email: 'other@example.com', role: 'client' };
const agent = { id: 'agent-1', email: 'agent@example.com', role: 'agent' };

// Someone else's booking, made with a phone the attacker has copied into their profile.
const appointment = {
    id: 'appt-1',
    clientName: 'Victim',
    clientEmail: 'client@example.com',
    clientPhone: '+21612345678',
    userId: otherClient.id,
    status: 'pending',
    property: null,
};

const run = async (handler: any, req: any) => {
    const res = { json: jest.fn(), status: jest.fn().mockReturnThis() } as unknown as Response;
    const next = jest.fn() as NextFunction;
    await handler(req, res, next);
    await new Promise((r) => setImmediate(r));
    return { res, next: next as jest.Mock };
};

describe('appointment ownership', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Even if a lookup by email/phone were attempted, it would "match" the attacker.
        db.user.findUnique.mockResolvedValue({ id: client.id, phone: appointment.clientPhone });
        db.user.findFirst.mockResolvedValue({ id: client.id });
    });

    it.each([
        ['view', getAppointment, {}],
        ['update', updateAppointment, { body: { notes: 'x' } }],
        ['delete', deleteAppointment, {}],
    ])('a client cannot %s an appointment booked by another account, even with matching email/phone', async (_label, handler, extra) => {
        db.appointment.findUnique.mockResolvedValue(appointment);

        const { next } = await run(handler, { params: { id: 'appt-1' }, user: client, ...extra });

        expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
        expect(db.appointment.update).not.toHaveBeenCalled();
        expect(db.appointment.delete).not.toHaveBeenCalled();
    });

    it('the owning client can view their appointment', async () => {
        db.appointment.findUnique.mockResolvedValue(appointment);

        const { res, next } = await run(getAppointment, { params: { id: 'appt-1' }, user: otherClient });

        expect(next).not.toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith(appointment);
    });

    it('staff can view any appointment', async () => {
        db.appointment.findUnique.mockResolvedValue(appointment);

        const { res, next } = await run(getAppointment, { params: { id: 'appt-1' }, user: agent });

        expect(next).not.toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith(appointment);
    });

    it("a client's list is filtered by their account only", async () => {
        db.appointment.findMany.mockResolvedValue([]);

        await run(getAppointments, { query: {}, user: client });

        expect(db.appointment.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { userId: client.id } }),
        );
    });

    describe('booking', () => {
        const body = { clientName: 'A', clientPhone: '+21600000000', date: '2027-01-10' };
        beforeEach(() => db.appointment.create.mockImplementation(({ data }) => Promise.resolve({ id: 'new', ...data })));

        it('links the appointment to a logged-in client', async () => {
            db.user.findUnique.mockResolvedValue({ id: client.id });
            await run(createAppointment, { body, user: client });
            expect(db.appointment.create.mock.calls[0][0].data.userId).toBe(client.id);
        });

        it('leaves anonymous bookings unowned', async () => {
            await run(createAppointment, { body });
            expect(db.appointment.create.mock.calls[0][0].data.userId).toBeNull();
        });

        it('does not make staff the owner when booking for a client', async () => {
            await run(createAppointment, { body, user: agent });
            expect(db.appointment.create.mock.calls[0][0].data.userId).toBeNull();
        });

        it('leaves it unowned if the token belongs to a deleted account', async () => {
            db.user.findUnique.mockResolvedValue(null);
            await run(createAppointment, { body, user: client });
            expect(db.appointment.create.mock.calls[0][0].data.userId).toBeNull();
        });
    });
});
