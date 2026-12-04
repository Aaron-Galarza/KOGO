# Reservas y reseñas

## Reservas

- Página pública: `/reservas`. El cliente elige personas, fecha disponible en el calendario, turno, zona y mesa (o asignación automática), completa contacto y recibe un código. No se crea un pedido ni se cobra nada.
- Panel: `/admin/reservas`. Lista y agenda por horarios, búsqueda y filtros, alta manual, edición, cambios de estado y configuración. Los horarios del local son el límite superior; los turnos específicos de reservas sólo pueden reducirlos. Las reservas online comienzan **desactivadas** hasta que el administrador las habilite.
- API: `GET /api/reservations/calendar`, `GET /api/reservations/availability` y `POST /api/reservations` públicos con limitador. `/api/reservations/admin/*` requiere JWT de `admin` u `owner`. El servidor calcula la disponibilidad y devuelve al público sólo geometría y capacidad de las mesas, sin datos de otros clientes.
- Estados: pendiente, confirmada, presente, finalizada, cancelada, rechazada, ausencia y vencida. La solicitud pendiente bloquea la mesa hasta `pendingMinutes`; un barrido cada minuto y durante las consultas libera solicitudes vencidas. Las canceladas, rechazadas, finalizadas y ausentes liberan el intervalo. La presencia mantiene la mesa ocupada hasta finalizar o cancelar, incluso si ya pasó la hora estimada.
- Cada reserva ocupa intervalos de cinco minutos en `ReservationSlot`. Un índice único `(tableId, at)` impide asignar dos reservas superpuestas. El alta, la edición y la liberación de los intervalos se hacen junto con el cambio de estado en una transacción. Los intervalos históricos caducan después de un día. Los índices se inicializan antes de que la API comience a atender solicitudes.
- Fechas: los horarios de entrada son locales de Argentina y se guardan como instantes UTC. Las utilidades usan la convención UTC−3 ya presente en KOGO. La reserva no puede atravesar un cierre entre turnos.
- Mesas: el plano y la lista muestran próximas reservas. Puede consultarse un horario futuro; azul indica una reserva en ese intervalo. Las mesas con reservas activas o futuras no se eliminan ni se deshabilitan. El detalle de la mesa muestra reservas y pedidos.
- POS: avisa sobre la próxima reserva de la mesa. Puede asociar opcionalmente un pedido a una reserva marcada como presente en esa misma mesa. El checkout público no cambia.

### Configuración inicial

En `/admin/reservas`, revisar días, horarios generales, turnos propios y excepciones por fecha. Habilitar reservas online cuando las zonas y mesas estén listas. Los rangos habituales son comunes a los días habilitados; las fechas especiales pueden restringir un día concreto. Ninguna excepción puede extender el horario general del local. Las sillas son marcas visuales, no lugares reservables.

### Límites de esta versión

- No se envían confirmaciones por correo o WhatsApp. El código y estado se muestran al crear la reserva; el personal gestiona la confirmación desde el panel.
- No hay pagos, reservas recurrentes, lista de espera ni unión de mesas.
- Los turnos ofrecidos tienen duración configurable. Si una visita se extiende, el personal debe finalizar la reserva para volver a ofrecer la mesa.
- El listado administrativo admite hasta 500 resultados por consulta; al superar ese límite solicita acotar fecha o filtros.

## Reseñas

- La página de inicio muestra promedio, cantidad y reseñas publicadas. El formulario público pide nombre, 1 a 5 estrellas y comentario.
- Las reseñas nuevas quedan pendientes. `/admin/resenas` permite filtrar, publicar, ocultar, rechazar, responder y eliminar. El comentario y la calificación originales no se modifican desde el panel.
- El formulario público tiene limitador de solicitudes y un máximo de una opinión por IP y día argentino, garantizado por un índice único. Se guarda un hash del IP, no la dirección original. El contenido se renderiza como texto mediante React.
- No se marca ninguna reseña como verificada. Un enlace de reseña vinculado a una reserva finalizada requiere una fase posterior.

## Verificación

`cd apps/api && npm test` ejecuta pruebas de horarios, validación, autorización y las pruebas previas. Las pruebas de MongoDB que crean registros temporales se ejecutan con `TEST_MONGO_URI` y limpian exclusivamente sus propios documentos: `npx tsx --test src/modules/reservations/reservations.db.test.ts src/modules/reservations/reservations.flow.test.ts src/modules/reviews/reviews.db.test.ts`.

`cd apps/web && npm run build` comprueba las rutas y el tipado del frontend. Los módulos nuevos no agregan dependencias.
