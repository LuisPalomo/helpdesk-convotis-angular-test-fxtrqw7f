import { Ticket, TicketStatus } from '../models/ticket';

const TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  open: ['in_progress', 'closed'],
  in_progress: ['waiting_customer', 'closed'],
  waiting_customer: ['in_progress', 'closed'],
  closed: ['open'],
};

export const REOPEN_WINDOW_DAYS = 7;
const REOPEN_WINDOW_MS = REOPEN_WINDOW_DAYS * 24 * 3_600_000;

/** Estados a los que puede pasar un ticket. Ver BUSINESS_RULES.md */
export function allowedTransitions(
  ticket: Pick<Ticket, 'status' | 'closedAt'>,
  now: Date = new Date(),
): TicketStatus[] {
  if (ticket.status === 'closed') {
    const reopenable = !!ticket.closedAt && now.getTime() - ticket.closedAt.getTime() <= REOPEN_WINDOW_MS;
    return reopenable ? TRANSITIONS.closed : [];
  }
  return TRANSITIONS[ticket.status];
}
