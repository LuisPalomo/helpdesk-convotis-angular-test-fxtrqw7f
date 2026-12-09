import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { TicketsApi } from '../../data/tickets-api';
import { COMMENT_MAX_LENGTH, COMMENT_MIN_LENGTH, CommentError, validateComment } from '../../domain/comment-rules';
import { TicketComment } from '../../models/ticket';

const ERROR_MESSAGES: Record<CommentError, string> = {
  too_short: `El comentario debe tener al menos ${COMMENT_MIN_LENGTH} caracteres, sin contar los espacios al inicio y al final.`,
  too_long: `El comentario no puede superar los ${COMMENT_MAX_LENGTH} caracteres.`,
};

@Component({
  selector: 'app-comment-form',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form (ngSubmit)="submit()">
      <label for="comment-body">Añadir comentario</label>
      <textarea
        #field
        id="comment-body"
        name="body"
        rows="4"
        [ngModel]="text()"
        (ngModelChange)="onText($event)"
        (blur)="touched.set(true)"
        [readOnly]="submitting()"
        [attr.aria-invalid]="errorMessage() ? 'true' : null"
        [attr.aria-describedby]="errorMessage() ? 'comment-hint comment-count comment-error' : 'comment-hint comment-count'"
      ></textarea>

      <p id="comment-hint" class="muted hint">Entre {{ min }} y {{ max }} caracteres.</p>
      <p id="comment-count" class="muted hint">{{ length() }}/{{ max }}</p>

      @if (errorMessage(); as message) {
        <p id="comment-error" class="error" role="alert">{{ message }}</p>
      }
      @if (submitError()) {
        <p class="error" role="alert">{{ submitError() }}</p>
      }

      <div class="footer">
        <p class="muted" role="status">{{ statusMessage() }}</p>
        <button type="submit" class="primary" [disabled]="submitting()" [attr.aria-busy]="submitting()">
          Enviar comentario
        </button>
      </div>
    </form>
  `,
  styles: `
    :host { display: block; margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--border); }
    label { display: block; font-weight: 600; margin-bottom: 6px; }
    textarea { width: 100%; resize: vertical; }
    textarea[aria-invalid='true'] { border-color: var(--danger); }
    p { margin: 4px 0; }
    .hint { font-size: 13px; }
    .footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 8px; }
  `,
})
export class CommentForm {
  private readonly api = inject(TicketsApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly ticketId = input.required<string>();
  readonly added = output<TicketComment>();

  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

  protected readonly min = COMMENT_MIN_LENGTH;
  protected readonly max = COMMENT_MAX_LENGTH;
  protected readonly text = signal('');
  protected readonly touched = signal(false);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal('');
  protected readonly sent = signal(false);

  protected readonly length = computed(() => this.text().trim().length);
  protected readonly errorMessage = computed(() => {
    const error = this.touched() ? validateComment(this.text()) : null;
    return error ? ERROR_MESSAGES[error] : '';
  });
  protected readonly statusMessage = computed(() =>
    this.submitting() ? 'Enviando…' : this.sent() ? 'Comentario añadido.' : '',
  );

  protected onText(value: string): void {
    this.text.set(value);
    this.sent.set(false);
  }

  protected submit(): void {
    if (this.submitting()) return;

    this.touched.set(true);
    this.sent.set(false);
    if (validateComment(this.text())) {
      this.field().nativeElement.focus();
      return;
    }

    this.submitError.set('');
    this.submitting.set(true);
    this.api
      .addComment(this.ticketId(), this.text().trim())
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (comment) => {
          this.text.set('');
          this.touched.set(false);
          this.sent.set(true);
          this.added.emit(comment);
        },
        // El texto no se toca para que el usuario no pierda lo escrito.
        error: () =>
          this.submitError.set(
            'No se ha podido enviar el comentario. Tu texto se ha conservado, inténtalo de nuevo.',
          ),
      });
  }
}
