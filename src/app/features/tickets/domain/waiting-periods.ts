import { TicketStatus, WaitingPeriod } from '../models/ticket';

/**
 * Abre o cierra el periodo de espera seg\u00fan el estado observado.
 * Devuelve el mismo array si no hay cambios.
 */
export function reconcileWaitingPeriods(
  periods: WaitingPeriod[],
  status: TicketStatus,
  now: Date,
): WaitingPeriod[] {
  const last = periods[periods.length - 1];
  const isOpen = !!last && last.to === null;

  if (status === 'waiting_customer') {
    return isOpen ? periods : [...periods, { from: now, to: null }];
  }
  return isOpen ? [...periods.slice(0, -1), { from: last.from, to: now }] : periods;
}
