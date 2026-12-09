# Solution Notes

> Escribe con tus palabras. Respuestas concretas y referidas a ESTE proyecto valen más que explicaciones genéricas.

## 1. Problemas detectados

| # | Síntoma / problema | Causa raíz | ¿Arreglado? | Archivo(s) |
|---|--------------------|------------|-------------|------------|
| 1 | Búsqueda inconsistente al escribir rápido | Cada tecla lanzaba un `subscribe` sin cancelar el anterior. El servidor responde más lento cuanto más corta es la consulta (`p` tarda ~1,1 s y `pago` ~0,2 s), así que la respuesta antigua llegaba después y pisaba a la nueva. | Sí (`c4f19f0`) | `ticket-list.ts`, `ticket-list.html` |
| 2 | "Cargando…" infinito si el servidor falla | `loading` no se apagaba en el `error`, y `errorMessage` era una propiedad normal: en un componente `OnPush` zoneless solo los signals provocan repintado. | Sí (`e8147e8`) | `ticket-list.ts`, `ticket-list.html` |
| 3 | El estado de T-1007 vuelve atrás | Tres causas encadenadas: `changeStatus` mutaba el objeto dentro del signal sin hacer `set`; el `subscribe()` ignoraba el 409 del servidor; y el `setInterval` recargaba el estado real y lo revertía sin avisar. | Sí (`778aca1`) | `ticket-detail.ts`, `ticket-detail.html` |
| 4 | SLA que no coincide con las reglas | `high` y `critical` estaban intercambiados (4 h y 8 h); se medían horas naturales en vez de laborables (L-V 09-18 h); se usaba `>` en lugar de `>=` para el 75 %; y los tickets cerrados mostraban indicador. | Sí (`ad07e37`) | `sla.ts`, `ticket-row.ts`, `ticket-detail.html` |
| 5 | Anterior/Siguiente cambia la URL pero no el contenido | El detalle leía `route.snapshot` una sola vez y Angular reutiliza el componente cuando solo cambia el parámetro. Además los vecinos se calculaban restando 1 al número del ID, y eso enlazaba a tickets inexistentes. | Sí (`6bfc8d5`) | `ticket-detail.ts`, `tickets-api.ts`, `ticket-id.ts` |
| 6 | Consola saturada de peticiones | El `setInterval` del constructor nunca se cancelaba: cada visita al detalle dejaba un intervalo vivo para siempre. | Sí (`088a3d5`) | `ticket-detail.ts` |
| 7 | Se pueden cambiar tickets cerrados y cualquier transición | No existía ninguna regla de transiciones: se pintaban los 4 estados siempre. Además `closedAt` llegaba como string aunque el modelo decía `Date`, lo que impedía calcular la ventana de reapertura. | Sí (`620456e`) | `transitions.ts`, `tickets-api.ts`, `ticket-detail.*` |

## 2. Problemas NO reportados por QA que has encontrado

Arreglados:

- **XSS en los comentarios.** El detalle usaba `bypassSecurityTrustHtml` sobre el HTML que devuelve el servidor, y el comentario C-3 de T-1002 ejecuta un `onerror`. Ahora se enlaza con `[innerHTML]` y lo sanea Angular (`0f73d12`).
- **`closedAt` mal tipado.** El mapper asignaba un string ISO a un campo `Date | null`; TypeScript no lo detectaba porque el DTO es `any` (`620456e`).
- **`track $index` en el listado**, cambiado por `track ticket.id` (`145848f`).
- **Filtro de estado en cliente con un `effect` que escribía signals.** Se sustituye por filtros enviados al servidor, que ya los soporta (`145848f`).
- **El detalle usaba `HttpClient` directamente**, saltándose `TicketsApi`; ahora usa `getById` (`6bfc8d5`).
- **Controles de filtro sin `<label>`** (`145848f`).
- **SLA que no se actualizaba con el tiempo.** Ahora el listado y el detalle muestran el SLA restante (`Quedan 2 h 15 min` / `Vencido hace 1 h 10 min`) y lo refrescan cada 60 s con un reloj compartido (`injectNow`); el listado lo pasa a cada fila como `input()`. Fuera de horario laborable se avisa de que el reloj está en pausa.
- **SLA en pausa en `waiting_customer`.** El tiempo en espera de cliente no cuenta (solo sus horas laborables) y el valor queda congelado hasta volver a `in_progress`. El servidor no guarda cuándo cambia el estado y `core/api` no se puede tocar, así que los periodos de espera se registran en `localStorage` (`WaitingPeriodsStore`): cada vez que el cliente ve un ticket se reconcilia su estado (abre o cierra el periodo) y el dominio los descuenta. **Limitación:** solo se conoce lo que este navegador ha visto (un ticket que ya estaba en espera empieza a pausarse la primera vez que se ve) y cada navegador tendría un SLA distinto. La solución correcta es un historial de estados en el backend.
- **Un comentario enviado podía duplicarse** si el refresco periódico ya lo había traído antes de que respondiera el POST; `onCommentAdded` comprueba el id (`0419c7d`).

Detectados y no arreglados (ver sección 6):

- Contrato del servidor sin tipar: los mappers de `TicketsApi` usan `any`.
- La fila del listado es un `div` con `(click)`: no es accesible por teclado ni anuncia que es un enlace.
- El SLA y la prioridad se distinguen solo por color y se muestran los valores crudos (`at_risk`, `critical`).
- `ticket-row` llama a métodos desde la plantilla en lugar de usar `computed`.
- El servidor acepta cualquier transición de estado: la regla solo se aplica en la interfaz, así que no es una garantía de seguridad.
- El listado no pagina.

## 3. Decisiones técnicas

Explica las 2–3 decisiones más importantes y qué alternativa descartaste en cada una.

- **La URL como fuente de verdad de los filtros.** `q`, `status` y `priority` se leen con `input()` gracias a `withComponentInputBinding()` y se normalizan en un `computed` (un `?status=banana` se trata como sin filtro). Los controles escriben en la URL; los `select` con una entrada de historial, y el texto con `replaceUrl` y tras un debounce de 300 ms, para que escribir no llene el historial. Los tres filtros se envían al servidor. *Descartado:* mantener un estado local y sincronizarlo con la URL, porque obliga a mantener dos copias coherentes y atrás/adelante se complica. *Descartado de momento:* `rxResource`, que habría replanteado el flujo ya validado del bug 1; lo dejo para el bonus.
- **Cambio de estado pesimista.** El botón bloquea la interfaz y el estado solo cambia cuando el servidor confirma; si rechaza (409 u otro error) se avisa y el estado mostrado sigue siendo el real. *Descartado:* actualización optimista con rollback. Da mejor sensación de velocidad, pero en tickets con transiciones y bloqueos de otros equipos prefiero reflejar lo confirmado, y evita que el refresco periódico pise un estado inventado.
- **Vecinos Anterior/Siguiente por sondeo.** Se prueba `id-1` e `id+1`; si alguno da 404 se consulta el listado una vez para distinguir un extremo real de un hueco en los IDs y se enlaza al vecino existente más cercano. Cualquier otro error oculta el enlace, y un vecino inexistente se muestra deshabilitado con `aria-disabled`. *Descartado:* la aritmética sobre el ID (enlaza a tickets que no existen). Reconozco el coste: 3-4 llamadas por navegación, que no escalaría a 50.000 tickets; con un solo listado paginado o un endpoint de vecinos bastaría una.

Otras decisiones menores: el HTML de los comentarios se sanea con el sanitizador de Angular en lugar de desactivarlo (si se quisiera prohibir imágenes remotas, el siguiente paso sería una lista blanca estricta con DOMPurify), y el refresco periódico ahora usa `interval` + `switchMap` + `takeUntilDestroyed`, de modo que un fallo puntual se ignora en silencio (antes mostraba "Ticket no encontrado" aunque el ticket ya estaba cargado).

## 4. Gestión de estado

¿Dónde vive el estado de filtros, listado, detalle y formulario? ¿Por qué?

- **Filtros:** en la URL (query params). Así sobreviven a la recarga y atrás/adelante funciona sin sincronizar nada. `TicketList` los deriva con un `computed`.
- **Listado:** signals locales en `TicketList` (`tickets`, `loading`, `errorMessage`), alimentados por un único flujo `filters → switchMap → API`.
- **Detalle:** signals locales en `TicketDetail` (`ticket`, `notFound`, `saving`, `statusError`) y el `id` llega como `input()` de la ruta. Los estados derivados (SLA, transiciones permitidas, comentarios ordenados) son `computed`.
- **Formulario de comentarios:** signals dentro de `CommentForm` (texto, `touched`, `submitting`, errores). Al cambiar de ticket el detalle pone `ticket` a `undefined`, lo que destruye y recrea el formulario: el borrador de un ticket no puede acabar enviado a otro, y una petición en vuelo se cancela.
- **Sin store/facade:** ningún estado se comparte entre páginas (el listado y el detalle se recargan desde el servidor), así que un store añadiría indirección sin resolver un problema real.

## 5. Tests añadidos

| Test | Qué protege | Por qué lo elegiste |
|------|-------------|---------------------|
| `sla.spec.ts` (`slaState`, `businessHoursBetween`) | Umbrales (`ok` por debajo del 75 %, `at_risk` desde el 75 % inclusive, `breached` al superar el límite), `critical` 4 h frente a `high` 8 h, tickets cerrados sin indicador, reloj parado en fin de semana y cálculo de horas laborables (viernes 17:00 → lunes 09:30 = 1,5 h) | Es la regla que estaba mal en cuatro sitios a la vez (bug 4). Recibe `now` por parámetro, así que usa fechas fijas y es estable |
| `transitions.spec.ts` | Tabla de transiciones permitidas y ventana de reapertura (7 días exactos sí; 7 días y 1 minuto no; sin fecha de cierre no) | Es el bug 7 y una regla de negocio con una frontera fácil de romper |
| `comment-rules.spec.ts` | Límites de 10 y 500 caracteres y que los espacios en los extremos no cuentan | La validación vive en una función pura que usa el formulario; protege los casos límite exactos |
| `ticket-id.spec.ts` | Resolución de vecinos con huecos, lista sin ordenar, extremos e IDs mal formados | Es la lógica del bug 5 más fácil de romper y no depende de HTTP |

`npm test` funciona en local: 30 tests pasan.

## 6. Qué NO has hecho y por qué

- **Tests de componentes e integración** (por ejemplo, "escribir rápido solo lanza una petición"): requieren `TestBed`, mocks HTTP y control del debounce; preferí cubrir bien las reglas de negocio en el dominio antes que cubrir superficialmente la interfaz.
- **Tipar el contrato del servidor:** los mappers de `TicketsApi` siguen usando `any`. Es la mejora de mayor retorno que dejé fuera.
- **Accesibilidad del listado:** solo he añadido etiquetas a los controles y `role="alert"`/`role="status"` en mensajes. Falta convertir la fila en un enlace, no depender solo del color y mostrar textos legibles para el SLA y la prioridad.
- **Paginación, store y `rxResource`/Signal Forms** (bonus): no los he necesitado para resolver los bugs ni las funcionalidades.
- **SLA con festivos o zonas horarias:** `BUSINESS_RULES.md` solo define L-V 09-18 h en hora local y lo he implementado tal cual.
- **Validar transiciones en el servidor:** no controlo el backend simulado (`core/api` no se ha tocado), así que la regla solo se aplica en la interfaz.

## 7. Uso de IA

- Herramienta(s): GitHub Copilot en VS Code (modo agente).
- Para qué la usé: para analizar el proyecto y diagnosticar las causas raíz, para que me propusiera alternativas con sus pros y contras en cada paso, y para escribir el código una vez que yo había validado la solución. Trabajamos bug a bug, con un commit por tarea.
- Una sugerencia de la IA que descarté o corregí, y por qué:
  - Para el debounce propuso una variante con `debounce` que recibía el índice para que la carga inicial fuera inmediata; no compilaba con RxJS 7.8 y la cambié por `debounceTime(300)`, aceptando 300 ms de demora en la carga inicial.
  - Para Anterior/Siguiente propuso la aritmética sobre el ID como arreglo mínimo; yo pedí sondear los vecinos y usar el listado como respaldo, porque la aritmética enlaza a tickets que no existen.
  - Propuso omitir el botón del estado actual en las transiciones; lo mantuve deshabilitado por accesibilidad.
  - Uno de sus tests de SLA esperaba `at_risk` para `high` a las 13:01 cuando el valor correcto es `ok`; el código estaba bien y el test mal, y lo detecté al ejecutarlo.

## 8. Con un día más...

- Tipar el contrato del servidor (DTOs de entrada) y que los mappers dejen de usar `any`.
- Un test de integración del listado: escribir rápido solo lanza una petición y el error se muestra.
- Terminar la accesibilidad: fila del listado como enlace, textos legibles en SLA y prioridad, y no depender solo del color.
- Pedir un endpoint de vecinos o un listado paginado en el backend para no sondear con varias llamadas por navegación, y plantear cómo escalar el listado a 50.000 tickets (paginación o scroll virtual y filtros en servidor, que ya están).
- Evaluar `rxResource` en el listado y Signal Forms en el formulario de comentarios.
- Coordinar con el equipo del servidor que valide las transiciones de estado.
