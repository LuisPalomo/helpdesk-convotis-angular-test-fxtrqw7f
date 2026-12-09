import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, finalize, interval, startWith, switchMap, tap } from 'rxjs';
import { TicketsApi } from '../../data/tickets-api';
import { CommentForm } from '../../components/comment-form/comment-form';
import { NO_NEIGHBORS } from '../../domain/ticket-id';
import { allowedTransitions } from '../../domain/transitions';
import { STATUS_LABELS, Ticket, TicketComment, TicketStatus } from '../../models/ticket';
import { formatSlaRemaining, isBusinessTime, slaRemainingHours, slaState } from '../../domain/sla';
import { injectNow } from '../../../../core/now';

@Component({
  selector: 'app-ticket-detail',
  imports: [RouterLink, DatePipe, CommentForm],
  templateUrl: './ticket-detail.html',
  styleUrl: './ticket-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TicketDetail {
  private readonly api = inject(TicketsApi);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statuses = Object.keys(STATUS_LABELS) as TicketStatus[];

  // Enlazado desde el parámetro `:id` de la ruta (withComponentInputBinding).
  readonly id = input.required<string>();

  protected readonly ticket = signal<Ticket | undefined>(undefined);
  protected readonly notFound = signal(false);
  protected readonly saving = signal(false);
  protected readonly statusError = signal('');
  protected readonly canEdit = computed(() => !this.saving());
  protected readonly allowed = computed(() => {
    const t = this.ticket();
    return t ? allowedTransitions(t) : [];
  });
  // Estado actual (deshabilitado) más los destinos permitidos.
  protected readonly visibleStatuses = computed(() => {
    const t = this.ticket();
    const allowed = this.allowed();
    return this.statuses.filter((s) => s === t?.status || allowed.includes(s));
  });
  protected readonly now = injectNow();
  protected readonly sla = computed(() => {
    const t = this.ticket();
    return t ? slaState(t, this.now()) : null;
  });
  protected readonly slaRemaining = computed(() => {
    const t = this.ticket();
    const hours = t ? slaRemainingHours(t, this.now()) : null;
    return hours === null ? '' : formatSlaRemaining(hours);
  });
  protected readonly slaPauseNote = computed(() => {
    if (this.ticket()?.status === 'waiting_customer') return 'en pausa (esperando cliente)';
    return isBusinessTime(this.now()) ? '' : 'en pausa (fuera de horario laborable)';
  });
  // Más antiguo primero (BUSINESS_RULES.md).
  protected readonly sortedComments = computed(() =>
    [...(this.ticket()?.comments ?? [])].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
  );

  protected readonly neighbors = toSignal(
    toObservable(this.id).pipe(
      // Mientras se resuelven, ambos enlaces quedan deshabilitados.
      switchMap((id) => this.api.neighbors(id).pipe(startWith(NO_NEIGHBORS))),
    ),
    { initialValue: NO_NEIGHBORS },
  );

  constructor() {
    toObservable(this.id)
      .pipe(
        tap(() => {
          this.ticket.set(undefined);
          this.notFound.set(false);
          this.statusError.set('');
        }),
        switchMap((id) =>
          this.api.getById(id).pipe(
            catchError(() => {
              this.notFound.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((ticket) => this.ticket.set(ticket));

    // Refresco automático para ver comentarios nuevos; un fallo puntual se ignora.
    interval(5000)
      .pipe(
        switchMap(() => {
          const id = this.id();
          return this.api.getById(id).pipe(
            // Descarta respuestas de un ticket al que ya no estamos mirando.
            tap((ticket) => {
              if (this.id() === id) this.ticket.set(ticket);
            }),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected changeStatus(status: TicketStatus): void {
    if (!this.allowed().includes(status)) return;
    const ticket = this.ticket()!;
    this.saving.set(true);
    this.statusError.set('');
    this.api
      .updateStatus(ticket.id, status)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (updated) => {
          if (updated.id === this.id()) this.ticket.set(updated);
        },
        error: (err: HttpErrorResponse) =>
          this.statusError.set(
            err.status === 409
              ? 'El ticket está bloqueado por otro equipo y no se puede cambiar su estado.'
              : 'No se ha podido cambiar el estado. Inténtalo de nuevo.',
          ),
      });
  }

  protected onCommentAdded(comment: TicketComment): void {
    // Un refresco puede haber traído ya el comentario antes de que responda el POST.
    this.ticket.update((t) =>
      !t || t.comments.some((c) => c.id === comment.id) ? t : { ...t, comments: [...t.comments, comment] },
    );
  }
}
