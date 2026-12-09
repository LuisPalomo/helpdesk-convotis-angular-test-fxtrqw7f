import { Injectable } from '@angular/core';
import { reconcileWaitingPeriods } from '../domain/waiting-periods';
import { Ticket, WaitingPeriod } from '../models/ticket';

const STORAGE_KEY = 'helpdesk.waitingPeriods';

interface StoredPeriod {
  from: string;
  to: string | null;
}

/**
 * El servidor no guarda cu\u00e1ndo cambia el estado, as\u00ed que las esperas se registran
 * en este navegador: solo se conoce lo que el cliente ha llegado a ver.
 */
@Injectable({ providedIn: 'root' })
export class WaitingPeriodsStore {
  /** Reconcilia los tickets con el estado observado y les a\u00f1ade sus periodos de espera. */
  sync(tickets: Ticket[], now: Date = new Date()): Ticket[] {
    const stored = this.read();
    let changed = false;

    const result = tickets.map((ticket) => {
      const current = (stored[ticket.id] ?? []).map(fromStored).filter(isValid);
      const next = reconcileWaitingPeriods(current, ticket.status, now);
      if (next !== current) {
        stored[ticket.id] = next.map(toStored);
        changed = true;
      }
      return { ...ticket, waitingPeriods: next };
    });

    if (changed) this.write(stored);
    return result;
  }

  private read(): Record<string, StoredPeriod[]> {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, StoredPeriod[]>)
        : {};
    } catch {
      return {};
    }
  }

  private write(value: Record<string, StoredPeriod[]>): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      // Sin almacenamiento disponible el SLA sigue calcul\u00e1ndose, pero sin pausas persistentes.
    }
  }
}

const fromStored = (p: StoredPeriod): WaitingPeriod => ({
  from: new Date(p?.from),
  to: p?.to ? new Date(p.to) : null,
});

const isValid = (p: WaitingPeriod): boolean =>
  !Number.isNaN(p.from.getTime()) && (p.to === null || !Number.isNaN(p.to.getTime()));

const toStored = (p: WaitingPeriod): StoredPeriod => ({
  from: p.from.toISOString(),
  to: p.to ? p.to.toISOString() : null,
});
