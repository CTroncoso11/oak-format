import type { JsonObject } from '../../model/model.js';
import { chartMaker } from './chart.js';
import { meterSources } from './meter.js';
import { tableSources } from './table.js';
import type { ContentSource } from './types.js';

/** Finds in a diagram, with its final look, the pieces of one kind whose drawing follows the data. */
export type ContentMaker = (diagram: JsonObject) => readonly ContentSource[];

export const CONTENT_MAKERS: readonly ContentMaker[] = [tableSources, meterSources, chartMaker];
