import { allowedTransitions } from './transitions';
import { TicketStatus } from '../models/ticket';

const NOW = new Date('2026-03-10T12:00:00');
const DAY_MS = 24 * 3_600_000;

const withStatus = (status: TicketStatus, closedAt: Date | null = null) => ({ status, closedAt });

describe('allowedTransitions', () => {
  it('open solo puede pasar a in_progress o closed', () => {
    expect(allowedTransitions(withStatus('open'), NOW)).toEqual(['in_progress', 'closed']);
  });

  it('in_progress puede pasar a waiting_customer o closed', () => {
    expect(allowedTransitions(withStatus('in_progress'), NOW)).toEqual(['waiting_customer', 'closed']);
  });

  it('waiting_customer puede volver a in_progress o cerrarse', () => {
    expect(allowedTransitions(withStatus('waiting_customer'), NOW)).toEqual(['in_progress', 'closed']);
  });

  describe('reabrir un ticket cerrado', () => {
    it('se permite si se cerr\u00f3 hace 7 d\u00edas exactos', () => {
      const closedAt = new Date(NOW.getTime() - 7 * DAY_MS);

      expect(allowedTransitions(withStatus('closed', closedAt), NOW)).toEqual(['open']);
    });

    it('no se permite pasados 7 d\u00edas', () => {
      const closedAt = new Date(NOW.getTime() - 7 * DAY_MS - 60_000);

      expect(allowedTransitions(withStatus('closed', closedAt), NOW)).toEqual([]);
    });

    it('no se permite si no consta la fecha de cierre', () => {
      expect(allowedTransitions(withStatus('closed', null), NOW)).toEqual([]);
    });
  });
});
