import { businessHoursBetween, formatSlaRemaining, isBusinessTime, slaRemainingHours, slaState } from './sla';
import { Ticket } from '../models/ticket';

// 2026-03-02 es lunes, 03-06 viernes, 03-07 sábado y 03-08 domingo (hora local).
const ticket = (over: Partial<Pick<Ticket, 'priority' | 'status' | 'createdAt' | 'waitingPeriods'>>) => ({
  priority: 'medium' as const,
  status: 'open' as const,
  createdAt: new Date('2026-03-02T09:00:00'),
  ...over,
});

describe('slaState', () => {
  it('devuelve "ok" para un ticket recién creado', () => {
    const now = new Date('2026-03-04T10:00:00');
    const ticket = {
      priority: 'medium' as const,
      status: 'open' as const,
      createdAt: new Date('2026-03-04T09:30:00'),
    };

    expect(slaState(ticket, now)).toBe('ok');
  });

  describe('umbrales (critical = 4 h laborables)', () => {
    const critical = ticket({ priority: 'critical' });

    it('es "ok" por debajo del 75 %', () => {
      expect(slaState(critical, new Date('2026-03-02T11:59:00'))).toBe('ok');
    });

    it('pasa a "at_risk" al consumir exactamente el 75 %', () => {
      expect(slaState(critical, new Date('2026-03-02T12:00:00'))).toBe('at_risk');
    });

    it('sigue en "at_risk" justo en el límite del SLA', () => {
      expect(slaState(critical, new Date('2026-03-02T13:00:00'))).toBe('at_risk');
    });

    it('pasa a "breached" al superar el SLA', () => {
      expect(slaState(critical, new Date('2026-03-02T13:01:00'))).toBe('breached');
    });
  });

  it('critical (4 h) es más estricto que high (8 h)', () => {
    const now = new Date('2026-03-02T13:01:00');

    expect(slaState(ticket({ priority: 'critical' }), now)).toBe('breached');
    expect(slaState(ticket({ priority: 'high' }), now)).toBe('ok');
  });

  it('no devuelve indicador para tickets cerrados', () => {
    const closed = ticket({ priority: 'critical', status: 'closed' });

    expect(slaState(closed, new Date('2026-03-09T09:00:00'))).toBeNull();
  });

  it('el reloj está parado en fin de semana', () => {
    const created = ticket({ priority: 'critical', createdAt: new Date('2026-03-07T10:00:00') });

    expect(slaState(created, new Date('2026-03-08T15:00:00'))).toBe('ok');
  });
});

describe('businessHoursBetween', () => {
  it('solo cuenta de 09:00 a 18:00', () => {
    const hours = businessHoursBetween(new Date('2026-03-02T07:00:00'), new Date('2026-03-02T20:00:00'));

    expect(hours).toBe(9);
  });

  it('salta el fin de semana (viernes 17:00 → lunes 09:30 = 1,5 h)', () => {
    const hours = businessHoursBetween(new Date('2026-03-06T17:00:00'), new Date('2026-03-09T09:30:00'));

    expect(hours).toBe(1.5);
  });

  it('suma días completos (lunes 09:00 → miércoles 09:00 = 18 h)', () => {
    const hours = businessHoursBetween(new Date('2026-03-02T09:00:00'), new Date('2026-03-04T09:00:00'));

    expect(hours).toBe(18);
  });

  it('devuelve 0 si el final no es posterior al inicio', () => {
    const start = new Date('2026-03-02T10:00:00');

    expect(businessHoursBetween(start, start)).toBe(0);
    expect(businessHoursBetween(start, new Date('2026-03-02T09:00:00'))).toBe(0);
  });
});

describe('slaRemainingHours', () => {
  it('resta las horas laborables consumidas del límite', () => {
    const critical = ticket({ priority: 'critical' });

    expect(slaRemainingHours(critical, new Date('2026-03-02T10:15:00'))).toBe(2.75);
  });

  it('es negativo cuando el SLA ya venció', () => {
    const critical = ticket({ priority: 'critical' });

    expect(slaRemainingHours(critical, new Date('2026-03-02T13:30:00'))).toBe(-0.5);
  });

  it('no cambia fuera del horario laborable', () => {
    const high = ticket({ priority: 'high', createdAt: new Date('2026-03-06T17:00:00') });

    expect(slaRemainingHours(high, new Date('2026-03-06T18:00:00'))).toBe(7);
    expect(slaRemainingHours(high, new Date('2026-03-07T12:00:00'))).toBe(7);
    expect(slaRemainingHours(high, new Date('2026-03-08T12:00:00'))).toBe(7);
  });

  it('devuelve null para tickets cerrados', () => {
    expect(slaRemainingHours(ticket({ status: 'closed' }), new Date('2026-03-02T10:00:00'))).toBeNull();
  });
});

describe('SLA con periodos en waiting_customer', () => {
  const at = (time: string) => new Date(`2026-03-02T${time}:00`);
  const critical = (waitingPeriods: Ticket['waitingPeriods']) => ticket({ priority: 'critical', waitingPeriods });

  it('no cuenta el tiempo de una espera ya terminada', () => {
    const t = critical([{ from: at('10:00'), to: at('12:00') }]);

    expect(slaRemainingHours(t, at('13:00'))).toBe(2);
  });

  it('congela el SLA mientras la espera sigue abierta', () => {
    const t = critical([{ from: at('10:00'), to: null }]);

    expect(slaRemainingHours(t, at('10:30'))).toBe(3);
    expect(slaRemainingHours(t, at('17:00'))).toBe(3);
    expect(slaState(t, at('17:00'))).toBe('ok');
  });

  it('acumula varias esperas', () => {
    const t = critical([
      { from: at('10:00'), to: at('11:00') },
      { from: at('12:00'), to: at('13:00') },
    ]);

    expect(slaRemainingHours(t, at('14:00'))).toBe(1);
    expect(slaState(t, at('14:00'))).toBe('at_risk');
  });

  it('solo descuenta las horas laborables de una espera que cruza el fin de semana', () => {
    const high = ticket({
      priority: 'high',
      createdAt: new Date('2026-03-06T09:00:00'),
      waitingPeriods: [{ from: new Date('2026-03-06T12:00:00'), to: new Date('2026-03-09T10:00:00') }],
    });

    // Viernes 12-18 (6 h) + lunes 09-10 (1 h) = 7 h en pausa.
    expect(slaRemainingHours(high, new Date('2026-03-09T11:00:00'))).toBe(4);
  });
});

describe('formatSlaRemaining', () => {
  it('muestra horas y minutos', () => {
    expect(formatSlaRemaining(2.25)).toBe('Quedan 2 h 15 min');
  });

  it('omite la parte que es cero', () => {
    expect(formatSlaRemaining(2)).toBe('Quedan 2 h');
    expect(formatSlaRemaining(0.25)).toBe('Quedan 15 min');
  });

  it('indica cuánto hace que venció', () => {
    expect(formatSlaRemaining(-70 / 60)).toBe('Vencido hace 1 h 10 min');
  });

  it('un vencimiento reciente nunca muestra 0 min', () => {
    expect(formatSlaRemaining(-0.0001)).toBe('Vencido hace 1 min');
  });
});

describe('isBusinessTime', () => {
  it('es verdadero de lunes a viernes entre las 09:00 y las 18:00', () => {
    expect(isBusinessTime(new Date('2026-03-02T09:00:00'))).toBe(true);
    expect(isBusinessTime(new Date('2026-03-02T17:59:00'))).toBe(true);
  });

  it('es falso fuera de ese horario y en fin de semana', () => {
    expect(isBusinessTime(new Date('2026-03-02T08:59:00'))).toBe(false);
    expect(isBusinessTime(new Date('2026-03-02T18:00:00'))).toBe(false);
    expect(isBusinessTime(new Date('2026-03-07T12:00:00'))).toBe(false);
  });
});
