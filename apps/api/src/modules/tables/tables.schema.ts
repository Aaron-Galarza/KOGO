import { z } from 'zod';

const id = z.string().regex(/^[a-f\d]{24}$/i, 'Id inválido');
const position = z.number().finite().min(0).max(1200);
const dimension = z.number().finite().min(24).max(600);

export const zoneInput = z.object({
  name: z.string().trim().min(1).max(80),
  order: z.number().int().optional(),
});

const furnitureFields = z.object({
  kind: z.enum(['table', 'bar']),
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(80),
  capacity: z.number().int().min(1).max(100),
  shape: z.enum(['square', 'rectangle', 'circle']),
  unavailable: z.boolean(),
  x: position,
  y: position,
  width: dimension,
  height: dimension,
  rotation: z.number().finite().min(-360).max(360),
});

function validateFurniture(
  item: z.infer<typeof furnitureFields>,
  ctx: z.RefinementCtx,
) {
  if (item.kind === 'bar' && item.shape !== 'rectangle') {
    ctx.addIssue({
      code: 'custom',
      path: ['shape'],
      message: 'La barra debe ser rectangular',
    });
  }
  if (item.x + item.width > 1200 || item.y + item.height > 1200) {
    ctx.addIssue({
      code: 'custom',
      path: ['x'],
      message: 'El elemento debe quedar dentro del plano',
    });
  }
}

// Las sillas se dibujan en el cliente según la capacidad; no se persisten.
export const furnitureInput = furnitureFields
  .extend({ zoneId: id })
  .superRefine(validateFurniture);
export const furnitureUpdate = furnitureFields
  .partial()
  .extend({ zoneId: id.optional() });
export const layoutInput = z.object({
  items: z
    .array(
      furnitureFields
        .extend({ id: id.optional() })
        .superRefine(validateFurniture),
    )
    .max(500),
});
export type LayoutItem = z.infer<typeof layoutInput>['items'][number];
