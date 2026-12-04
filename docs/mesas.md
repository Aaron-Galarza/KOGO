# Mesas y consumo en el local

## Uso

En `/admin/mesas`, un usuario `admin` u `owner` crea zonas y distribuye mesas y barras. La vista de lista muestra capacidad, estado, pedidos activos e importe activo. La vista de mapa permite seleccionar un lugar; **Editar plano** habilita moverlo, rotarlo, cambiar sus dimensiones y propiedades. **Guardar plano** aplica todos los cambios de la zona en una transacción; **Cancelar** descarta el borrador local.

La rueda del mouse desplaza la página. El zoom del mapa se controla con los botones. Las marcas de asientos se dibujan a partir de `capacity`: no son registros de MongoDB ni se seleccionan, mueven o reservan por separado. Si quedan documentos antiguos de tipo `chair`, la API los conserva para compatibilidad, pero no los muestra ni permite crear o editar nuevos.

En el POS, **En el local** requiere una zona y una mesa o barra disponible. Una mesa con pedidos activos puede recibir más pedidos. Retiro y delivery no requieren mesa. El checkout público mantiene su comportamiento anterior.

## Datos y estados

- `TableZone`: nombre y orden de la zona.
- `Furniture`: zona, tipo `table` o `bar`, identificador, nombre, capacidad, forma, disponibilidad manual y geometría (`x`, `y`, `width`, `height`, `rotation`). El plano usa coordenadas de 0 a 1200, independientes de pantalla y zoom.
- `Order`: los pedidos nuevos del POS guardan `source`, `serviceType`, `tableId` y `tableSnapshot` con nombre de zona y lugar. Los pedidos históricos sin mesa siguen siendo válidos. El snapshot permite leer el historial aunque cambie el nombre o se elimine la mesa.
- Estado **Libre**: sin pedidos activos. **Ocupada**: uno o más pedidos `pending`, `confirmed`, `preparing` o `ready`. **No disponible**: flag manual. Los estados `delivered` y `cancelled` dejan de ocupar la mesa.

La API calcula cantidad e importe activo mediante una agregación de MongoDB; el navegador no almacena otro estado operativo. El panel escucha eventos de pedidos por Socket.IO y refresca cada 15 segundos como respaldo. La asociación con mesa se valida también en la ruta protegida `POST /api/orders/admin/pos`.

## API administrativa

Todas las rutas de `/api/tables` requieren JWT con rol `admin` u `owner`:

| Método | Ruta | Propósito |
| --- | --- | --- |
| GET, POST | `/zones` | Listar y crear zonas |
| PUT, DELETE | `/zones/:id` | Editar y eliminar una zona |
| GET | `/zones/:id/furniture` | Lugares con métricas operativas |
| PUT | `/zones/:id/layout` | Guardar el plano completo de la zona de forma atómica |
| POST | `/furniture` | Crear una mesa o barra |
| PUT, DELETE | `/furniture/:id` | Editar o eliminar un lugar |
| GET | `/furniture/:id/orders` | Consultar los pedidos asociados |

El cuerpo de `PUT /zones/:id/layout` es `{ "items": [...] }`. Cada elemento lleva `id` si ya existe y las propiedades `kind`, `code`, `name`, `capacity`, `shape`, `unavailable`, `x`, `y`, `width`, `height`, `rotation`. Omitir un elemento existente lo elimina, salvo que tenga pedidos activos. La transacción valida IDs, códigos, geometría y pedidos activos antes de confirmar altas, cambios y bajas. Tampoco se pueden eliminar zonas o lugares con pedidos activos. Las operaciones no crean estados de cocina ni cambian pagos.

## Archivos principales

- API: `apps/api/src/modules/tables/` y la extensión acotada de `apps/api/src/modules/orders/`.
- Página: `apps/web/src/app/(admin)/admin/mesas/page.tsx`.
- Interfaz y estado: `apps/web/src/features/admin/mesas/`.
- POS: `apps/web/src/features/admin/pos/components/POSCheckout.tsx` y `POSTableSelector.tsx`.
- Cliente HTTP: `apps/web/src/services/tables.service.ts`.

## Verificación

Ejecutar `npm test` en `apps/api` y `npm run build` en `apps/web`. Las pruebas de la API cubren la obligatoriedad de mesa en POS, la conservación del contrato público, la geometría, el rechazo de sillas persistidas y la autorización de rutas. Para probar el plano manualmente, crear una zona de prueba, guardar varios elementos, recargar, moverlos, cancelar una edición y comprobar que el plano anterior se mantiene.

No se agregó una colección de reservas ni una integración externa. Esta primera versión no asigna una mesa automáticamente ni registra sesiones de comensales.
