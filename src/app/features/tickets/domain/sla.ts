import { Ticket, TicketPriority } from '../models/ticket';

export type SlaState = 'ok' | 'at_risk' | 'breached';

// `waitingPeriods` es opcional para poder calcular el SLA sin historial de esperas.
type SlaTicket = Pick<Ticket, 'priority' | 'createdAt' | 'status'> & Partial<Pick<Ticket, 'waitingPeriods'>>;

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

/** Horas laborables consumidas, sin contar los periodos en `waiting_customer`. */
export function slaElapsedHours(ticket: SlaTicket, now: Date): number {
  const total = businessHoursBetween(ticket.createdAt, now);
  const paused = (ticket.waitingPeriods ?? []).reduce((sum, period) => {
    const from = period.from < ticket.createdAt ? ticket.createdAt : period.from;
    const to = period.to === null || period.to > now ? now : period.to;
    return sum + businessHoursBetween(from, to);
  }, 0);

  return total - paused;
}

/**
 * Calcula el estado de SLA de un ticket; `null` si está cerrado.
 * Ver BUSINESS_RULES.md
 */
export function slaState(ticket: SlaTicket, now: Date = new Date()): SlaState | null {
  if (ticket.status === 'closed') return null;

  const elapsedHours = slaElapsedHours(ticket, now);
  const limit = SLA_HOURS[ticket.priority];

  if (elapsedHours > limit) return 'breached';
  if (elapsedHours >= limit * 0.75) return 'at_risk';
  return 'ok';
}

/** Horas de SLA que quedan (negativas si ya venció); `null` si el ticket está cerrado. */
export function slaRemainingHours(ticket: SlaTicket, now: Date = new Date()): number | null {
  if (ticket.status === 'closed') return null;
  return SLA_HOURS[ticket.priority] - slaElapsedHours(ticket, now);
}

/** Texto legible del SLA restante, redondeado al minuto. */
export function formatSlaRemaining(hours: number): string {
  const rounded = Math.round(Math.abs(hours) * 60);
  const totalMinutes = hours < 0 ? Math.max(1, rounded) : rounded;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const duration = [h > 0 ? `${h} h` : '', m > 0 || h === 0 ? `${m} min` : ''].filter(Boolean).join(' ');

  return hours < 0 ? `Vencido hace ${duration}` : `Quedan ${duration}`;
}

/** Indica si `now` cae en horario laborable (el reloj del SLA corre). */
export function isBusinessTime(now: Date): boolean {
  const weekday = now.getDay();
  return weekday !== 0 && weekday !== 6 && now.getHours() >= WORK_START_HOUR && now.getHours() < WORK_END_HOUR;
}
