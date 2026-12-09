export type TicketStatus = 'open' | 'in_progress' | 'waiting_customer' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';

export interface TicketComment {
  id: string;
  author: string;
  bodyHtml: string;
  createdAt: Date;
}

/** Periodo en `waiting_customer`; `to` es null si sigue abierto. */
export interface WaitingPeriod {
  from: Date;
  to: Date | null;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  requester: string;
  assignee: string | null;
  createdAt: Date;
  closedAt: Date | null;
  waitingPeriods: WaitingPeriod[];
  comments: TicketComment[];
}

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Abierto',
  in_progress: 'En curso',
  waiting_customer: 'Esperando cliente',
  closed: 'Cerrado',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  critical: 'Crítica',
};

export interface TicketFilters {
  q?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
}
