import { z } from 'zod';
import { Base, IconSchema } from './common.js';
import { TransitionsShape } from './four.js';

/* ---------- Wireframe ---------- */

export const WIRE_CONTROLS = [
  'row', 'column', 'card', 'section',
  'navbar', 'sidebar', 'header', 'footer', 'tabs', 'breadcrumb', 'menu', 'pagination', 'stepper',
  'title', 'text', 'link', 'badge', 'alert', 'divider', 'spacer',
  'button', 'input', 'textarea', 'select', 'search', 'checkbox', 'radio', 'toggle', 'slider', 'datepicker',
  'image', 'avatar', 'icon', 'video', 'map', 'chart',
  'list', 'table', 'progress', 'modal',
] as const;
export const WireControlSchema = z.enum(WIRE_CONTROLS);
export type WireControl = z.infer<typeof WireControlSchema>;

export const WireVariantSchema = z.enum(['default', 'primary', 'secondary', 'danger', 'ghost']);

export interface WireElement {
  kind: WireControl;
  text?: string;
  items: string[];
  icon?: string;
  variant: z.infer<typeof WireVariantSchema>;
  width?: number | 'fill';
  height?: number;
  checked?: boolean;
  value?: number;
  note?: string;
  children: WireElement[];
}
type WireElementInput = Omit<WireElement, 'items' | 'variant' | 'children'> & {
  items?: string[];
  variant?: WireElement['variant'];
  children?: WireElementInput[];
};

export const WireElementSchema: z.ZodType<WireElement, WireElementInput> = z.lazy(() =>
  z.object({
    kind: WireControlSchema,
    text: z.string().optional(),
    items: z.array(z.string()).default([]),
    icon: IconSchema.optional(),
    variant: WireVariantSchema.default('default'),
    width: z.union([z.number().positive(), z.literal('fill')]).optional(),
    height: z.number().positive().optional(),
    checked: z.boolean().optional(),
    value: z.number().min(0).max(100).optional(),
    note: z.string().optional(),
    children: z.array(WireElementSchema).default([]),
  }),
);

export const WireDeviceSchema = z.enum(['phone', 'tablet', 'desktop']);
export type WireDevice = z.infer<typeof WireDeviceSchema>;

export const WireScreenSchema = z.object({
  title: z.string().optional(),
  device: WireDeviceSchema.optional(),
  elements: z.array(WireElementSchema),
});
export type WireScreen = z.infer<typeof WireScreenSchema>;

export const WireframeSpecSchema = Base.extend({
  type: z.literal('wireframe'),
  ...TransitionsShape,
  device: WireDeviceSchema.default('desktop'),
  screens: z.array(WireScreenSchema),
});
export type WireframeSpec = z.infer<typeof WireframeSpecSchema>;
