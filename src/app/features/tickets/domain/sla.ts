import { Ticket, TicketPriority } from '../models/ticket';

export type SlaState = 'ok' | 'at_risk' | 'breached';

export const SLA_HOURS: Record<TicketPriority, number> = {
  low: 72,
  medium: 24,
  high: 8,
  critical: 4,
};

const WORK_START_HOUR = 9;
const WORK_END_HOUR = 18;
const HOUR_MS = 3_600_000;

/** Horas laborables (L-V, 09:00-18:00 hora local) entre dos instantes. */
export function businessHoursBetween(start: Date, end: Date): number {
  if (end <= start) return 0;

  let totalMs = 0;
  const day = new Date(start);
  day.setHours(0, 0, 0, 0);

  while (day < end) {
    const weekday = day.getDay();
    if (weekday !== 0 && weekday !== 6) {
      const open = new Date(day);
      open.setHours(WORK_START_HOUR, 0, 0, 0);
      const close = new Date(day);
      close.setHours(WORK_END_HOUR, 0, 0, 0);

      const from = Math.max(open.getTime(), start.getTime());
      const to = Math.min(close.getTime(), end.getTime());
      if (to > from) totalMs += to - from;
    }
    day.setDate(day.getDate() + 1);
  }

  return totalMs / HOUR_MS;
}

/**
 * Calcula el estado de SLA de un ticket; `null` si está cerrado.
 * Ver BUSINESS_RULES.md
 */
export function slaState(
  ticket: Pick<Ticket, 'priority' | 'createdAt' | 'status'>,
  now: Date = new Date(),
): SlaState | null {
  if (ticket.status === 'closed') return null;

  const elapsedHours = businessHoursBetween(ticket.createdAt, now);
  const limit = SLA_HOURS[ticket.priority];

  if (elapsedHours > limit) return 'breached';
  if (elapsedHours >= limit * 0.75) return 'at_risk';
  return 'ok';
}
