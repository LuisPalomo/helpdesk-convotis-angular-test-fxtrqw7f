import { reconcileWaitingPeriods } from './waiting-periods';

const T1 = new Date('2026-03-02T10:00:00');
const T2 = new Date('2026-03-02T12:00:00');

describe('reconcileWaitingPeriods', () => {
  it('abre un periodo cuando el ticket pasa a waiting_customer', () => {
    expect(reconcileWaitingPeriods([], 'waiting_customer', T1)).toEqual([{ from: T1, to: null }]);
  });

  it('no cambia nada si ya hay un periodo abierto', () => {
    const periods = [{ from: T1, to: null }];

    expect(reconcileWaitingPeriods(periods, 'waiting_customer', T2)).toBe(periods);
  });

  it('cierra el periodo abierto cuando el ticket sale de waiting_customer', () => {
    const periods = [{ from: T1, to: null }];

    expect(reconcileWaitingPeriods(periods, 'in_progress', T2)).toEqual([{ from: T1, to: T2 }]);
  });

  it('conserva los periodos anteriores al abrir uno nuevo', () => {
    const closed = { from: T1, to: T2 };
    const result = reconcileWaitingPeriods([closed], 'waiting_customer', new Date('2026-03-03T09:00:00'));

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual(closed);
  });

  it('no inventa periodos para tickets que nunca estuvieron en espera', () => {
    const periods: never[] = [];

    expect(reconcileWaitingPeriods(periods, 'open', T1)).toBe(periods);
  });
});
