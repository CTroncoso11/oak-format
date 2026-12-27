import { ZodError } from 'zod';
import type { JsonObject } from '../model/model.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';

/** What the reader or the drawing refuses a diagram with: the drawing says only the first mistake. */
export async function thrownBy(diagram: JsonObject): Promise<string[]> {
  try {
    await renderDiagram(readDiagram(diagram).spec);
    return [];
  } catch (err) {
    if (err instanceof ZodError) return err.issues.map(({ message }) => message);
    return [err instanceof Error ? err.message : String(err)];
  }
}
