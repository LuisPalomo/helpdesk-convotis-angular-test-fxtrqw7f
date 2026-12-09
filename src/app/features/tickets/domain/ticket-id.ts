export interface TicketNeighbors {
  prev: string | null;
  next: string | null;
}

export const NO_NEIGHBORS: TicketNeighbors = { prev: null, next: null };

/** Número de un ID con formato `T-<n>`; `null` si no cumple el formato. */
export function ticketNumber(id: string): number | null {
  const match = /^T-(\d+)$/.exec(id);
  return match ? Number(match[1]) : null;
}

export function ticketIdOf(n: number): string {
  return `T-${n}`;
}

/** Vecinos más cercanos de `currentId` dentro de `allIds`, sin depender del orden de la lista. */
export function nearestIds(currentId: string, allIds: string[]): TicketNeighbors {
  const current = ticketNumber(currentId);
  if (current === null) return NO_NEIGHBORS;

  let prev: { id: string; n: number } | null = null;
  let next: { id: string; n: number } | null = null;

  for (const id of allIds) {
    const n = ticketNumber(id);
    if (n === null) continue;
    if (n < current && (!prev || n > prev.n)) prev = { id, n };
    if (n > current && (!next || n < next.n)) next = { id, n };
  }

  return { prev: prev?.id ?? null, next: next?.id ?? null };
}
