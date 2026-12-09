import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { finalize } from 'rxjs';
import { TicketsApi } from '../../data/tickets-api';
import { STATUS_LABELS, Ticket, TicketStatus } from '../../models/ticket';
import { slaState } from '../../domain/sla';

@Component({
  selector: 'app-ticket-detail',
  imports: [RouterLink, DatePipe],
  templateUrl: './ticket-detail.html',
  styleUrl: './ticket-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TicketDetail {
  private readonly http = inject(HttpClient);
  private readonly api = inject(TicketsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statuses = Object.keys(STATUS_LABELS) as TicketStatus[];

  private readonly ticketId = this.route.snapshot.paramMap.get('id')!;

  protected readonly ticket = signal<Ticket | undefined>(undefined);
  protected readonly notFound = signal(false);
  protected readonly saving = signal(false);
  protected readonly statusError = signal('');
  protected readonly canEdit = computed(() => !!this.ticket() && !this.saving());
  protected readonly sla = computed(() => {
    const t = this.ticket();
    return t ? slaState(t) : null;
  });

  protected readonly prevId = this.siblingId(-1);
  protected readonly nextId = this.siblingId(+1);

  constructor() {
    this.load();
    // Refresco automático para ver comentarios nuevos
    setInterval(() => this.load(), 5000);
  }

  private load(): void {
    this.http.get<any>(`/api/tickets/${this.ticketId}`).subscribe({
      next: (dto) => this.ticket.set(this.api.toTicket(dto)),
      error: () => this.notFound.set(true),
    });
  }

  protected changeStatus(status: TicketStatus): void {
    const ticket = this.ticket()!;
    this.saving.set(true);
    this.statusError.set('');
    this.api
      .updateStatus(ticket.id, status)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (dto) => this.ticket.set(this.api.toTicket(dto)),
        error: (err: HttpErrorResponse) =>
          this.statusError.set(
            err.status === 409
              ? 'El ticket está bloqueado por otro equipo y no se puede cambiar su estado.'
              : 'No se ha podido cambiar el estado. Inténtalo de nuevo.',
          ),
      });
  }

  // Necesario para que se muestren el formato y las imágenes de los comentarios
  protected html(value: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(value);
  }

  private siblingId(offset: number): string {
    const n = Number(this.ticketId.replace('T-', '')) + offset;
    return `T-${n}`;
  }
}
