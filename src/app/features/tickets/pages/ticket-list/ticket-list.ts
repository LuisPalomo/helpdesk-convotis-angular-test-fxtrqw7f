import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs';
import { TicketsApi } from '../../data/tickets-api';
import { STATUS_LABELS, Ticket, TicketStatus } from '../../models/ticket';
import { TicketRow } from '../../components/ticket-row/ticket-row';

@Component({
  selector: 'app-ticket-list',
  imports: [FormsModule, TicketRow],
  templateUrl: './ticket-list.html',
  styleUrl: './ticket-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TicketList {
  private readonly api = inject(TicketsApi);
  private readonly router = inject(Router);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statuses = Object.keys(STATUS_LABELS) as TicketStatus[];

  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly filtered = signal<Ticket[]>([]);
  protected readonly statusFilter = signal<TicketStatus | 'all'>('all');
  protected readonly loading = signal(false);

  protected readonly search = signal('');
  protected readonly errorMessage = signal('');

  constructor() {
    // Mantiene la lista filtrada sincronizada con los tickets y el filtro
    effect(() => {
      const status = this.statusFilter();
      this.filtered.set(this.tickets().filter((t) => status === 'all' || t.status === status));
    });

    toObservable(this.search)
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        tap(() => {
          this.loading.set(true);
          this.errorMessage.set('');
        }),
        // switchMap cancela la petición anterior; catchError dentro mantiene vivo el flujo.
        switchMap((term) =>
          this.api.search(term).pipe(
            catchError(() => {
              this.errorMessage.set('No se han podido cargar los tickets.');
              this.loading.set(false);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((tickets) => {
        this.tickets.set(tickets);
        this.loading.set(false);
      });
  }

  protected open(ticket: Ticket): void {
    this.router.navigate(['/tickets', ticket.id]);
  }
}
