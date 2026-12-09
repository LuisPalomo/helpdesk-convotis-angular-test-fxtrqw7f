import { nearestIds, ticketNumber } from './ticket-id';

describe('ticketNumber', () => {
  it('extrae el n\u00famero de un ID v\u00e1lido', () => {
    expect(ticketNumber('T-1007')).toBe(1007);
  });

  it('devuelve null si el formato no es T-<n\u00famero>', () => {
    expect(ticketNumber('X-1')).toBeNull();
    expect(ticketNumber('T-')).toBeNull();
    expect(ticketNumber('T-10a')).toBeNull();
  });
});

describe('nearestIds', () => {
  it('elige los vecinos m\u00e1s cercanos aunque la lista no est\u00e9 ordenada', () => {
    const ids = ['T-1010', 'T-1001', 'T-1004', 'T-1007'];

    expect(nearestIds('T-1005', ids)).toEqual({ prev: 'T-1004', next: 'T-1007' });
  });

  it('salta huecos en los IDs', () => {
    expect(nearestIds('T-1003', ['T-1001', 'T-1006'])).toEqual({ prev: 'T-1001', next: 'T-1006' });
  });

  it('devuelve null en los extremos', () => {
    const ids = ['T-1001', 'T-1002', 'T-1003'];

    expect(nearestIds('T-1001', ids).prev).toBeNull();
    expect(nearestIds('T-1003', ids).next).toBeNull();
  });

  it('ignora IDs mal formados y no incluye el propio ticket', () => {
    expect(nearestIds('T-1002', ['T-1002', 'oops', 'T-1003'])).toEqual({ prev: null, next: 'T-1003' });
  });

  it('devuelve ambos vecinos a null si el ID actual no es v\u00e1lido', () => {
    expect(nearestIds('oops', ['T-1001'])).toEqual({ prev: null, next: null });
  });
});
