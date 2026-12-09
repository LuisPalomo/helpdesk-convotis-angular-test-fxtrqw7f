import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, catchError, debounceTime, filter, map, switchMap, tap } from 'rxjs';
import { TicketsApi } from '../../data/tickets-api';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  Ticket,
  TicketFilters,
  TicketPriority,
  TicketStatus,
} from '../../models/ticket';
import { TicketRow } from '../../components/ticket-row/ticket-row';
import { injectNow } from '../../../../core/now';
import { isBusinessTime } from '../../domain/sla';

const STATUSES = Object.keys(STATUS_LABELS) as TicketStatus[];
const PRIORITIES = Object.keys(PRIORITY_LABELS) as TicketPriority[];

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return allowed.find((item) => item === value);
}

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
  private readonly route = inject(ActivatedRoute);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly priorityLabels = PRIORITY_LABELS;
  protected readonly statuses = STATUSES;
  protected readonly priorities = PRIORITIES;

  // Query params enlazados por el router (withComponentInputBinding).
  readonly q = input<string>();
  readonly status = input<string>();
  readonly priority = input<string>();

  // Valores desconocidos en la URL (p. ej. ?status=banana) se tratan como "sin filtro".
  protected readonly filters = computed<TicketFilters>(
    () => ({
      q: this.q()?.trim() || undefined,
      status: oneOf(this.status(), STATUSES),
      priority: oneOf(this.priority(), PRIORITIES),
    }),
    { equal: (a, b) => a.q === b.q && a.status === b.status && a.priority === b.priority },
  );

  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly searchText = signal('');
  protected readonly now = injectNow();
  protected readonly businessTime = computed(() => isBusinessTime(this.now()));

  constructor() {
    // Refleja en el input la `q` de la URL (carga inicial y atrás/adelante).
    effect(() => {
      const q = this.filters().q ?? '';
      if (q !== untracked(() => this.searchText()).trim()) this.searchText.set(q);
    });

    // El texto llega a la URL tras el debounce y con replaceUrl: no ensucia el historial.
    toObservable(this.searchText)
      .pipe(
        debounceTime(300),
        map((text) => text.trim()),
        filter((text) => text !== (this.filters().q ?? '')),
        takeUntilDestroyed(),
      )
      .subscribe((text) => this.navigate({ q: text || null }, true));

    toObservable(this.filters)
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.errorMessage.set('');
        }),
        // switchMap cancela la petición anterior; catchError dentro mantiene vivo el flujo.
        switchMap((filters) =>
          this.api.search(filters).pipe(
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

  protected onStatusChange(value: string): void {
    this.navigate({ status: value || null });
  }

  protected onPriorityChange(value: string): void {
    this.navigate({ priority: value || null });
  }

  protected open(ticket: Ticket): void {
    this.router.navigate(['/tickets', ticket.id]);
  }

  private navigate(queryParams: Record<string, string | null>, replaceUrl = false): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}
