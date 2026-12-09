import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { NO_NEIGHBORS, TicketNeighbors, nearestIds, ticketIdOf, ticketNumber } from '../domain/ticket-id';
import { Ticket, TicketComment, TicketFilters, TicketStatus } from '../models/ticket';
import { WaitingPeriodsStore } from './waiting-periods-store';

const MISSING = Symbol('missing');

@Injectable({ providedIn: 'root' })
export class TicketsApi {
  private readonly http = inject(HttpClient);
  private readonly waitingPeriods = inject(WaitingPeriodsStore);

  search(filters: TicketFilters = {}): Observable<Ticket[]> {
    const params: Record<string, string> = {};
    if (filters.q) params['q'] = filters.q;
    if (filters.status) params['status'] = filters.status;
    if (filters.priority) params['priority'] = filters.priority;

    return this.http.get<any[]>('/api/tickets', { params }).pipe(
      map((list) => list.map((dto) => this.toTicket(dto))),
      map((tickets) => this.waitingPeriods.sync(tickets)),
    );
  }

  getById(id: string): Observable<Ticket> {
    return this.http.get<any>(`/api/tickets/${id}`).pipe(
      map((dto) => this.toTicket(dto)),
      map((ticket) => this.waitingPeriods.sync([ticket])[0]),
    );
  }

  /**
   * Prueba id-1 e id+1; si alguno da 404 consulta el listado para distinguir
   * entre extremo real y hueco en los IDs. Otros errores ocultan el vecino.
   */
  neighbors(id: string): Observable<TicketNeighbors> {
    const n = ticketNumber(id);
    if (n === null) return of(NO_NEIGHBORS);

    return forkJoin([this.probe(ticketIdOf(n - 1)), this.probe(ticketIdOf(n + 1))]).pipe(
      switchMap(([prev, next]) => {
        if (prev !== MISSING && next !== MISSING) return of({ prev, next });

        const resolve = (near: TicketNeighbors): TicketNeighbors => ({
          prev: prev === MISSING ? near.prev : prev,
          next: next === MISSING ? near.next : next,
        });
        return this.search().pipe(
          map((tickets) => resolve(nearestIds(id, tickets.map((t) => t.id)))),
          catchError(() => of(resolve(NO_NEIGHBORS))),
        );
      }),
    );
  }

  private probe(id: string): Observable<string | null | typeof MISSING> {
    return this.getById(id).pipe(
      map(() => id),
      catchError((err: HttpErrorResponse) => of(err.status === 404 ? MISSING : null)),
    );
  }

  updateStatus(id: string, status: TicketStatus): Observable<Ticket> {
    return this.http.patch<any>(`/api/tickets/${id}`, { status }).pipe(
      map((dto) => this.toTicket(dto)),
      map((ticket) => this.waitingPeriods.sync([ticket])[0]),
    );
  }

  addComment(id: string, body: string): Observable<TicketComment> {
    return this.http
      .post<any>(`/api/tickets/${id}/comments`, { body })
      .pipe(map((dto) => this.toComment(dto)));
  }

  toComment(dto: any): TicketComment {
    return {
      id: dto.id,
      author: dto.author,
      bodyHtml: dto.body_html,
      createdAt: new Date(dto.created_at),
    };
  }

  // TODO: tipar el contrato del servidor
  toTicket(dto: any): Ticket {
    return {
      id: dto.id,
      title: dto.title,
      description: dto.description,
      status: dto.status,
      priority: dto.priority,
      requester: dto.requester,
      assignee: dto.assignee,
      createdAt: new Date(dto.created_at),
      closedAt: dto.closed_at ? new Date(dto.closed_at) : null,
      waitingPeriods: [],
      comments: (dto.comments ?? []).map((c: any) => this.toComment(c)),
    };
  }
}
