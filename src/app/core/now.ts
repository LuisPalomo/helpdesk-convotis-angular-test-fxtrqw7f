import { Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';

/** Signal con la hora actual que se refresca cada `periodMs`; usar en un contexto de inyecci\u00f3n. */
export function injectNow(periodMs = 60_000): Signal<Date> {
  return toSignal(interval(periodMs).pipe(map(() => new Date())), { initialValue: new Date() });
}
