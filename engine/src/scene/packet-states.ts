import type { Cell } from '../model/data/types.js';
import { isPrivateName } from '../model/data/private.js';
import { DATA_LIMITS } from '../model/data/types.js';
import type { DataAction, PacketDefinition } from '../model/scene/data.js';
import type { PacketState } from './content/types.js';
import { inTime } from './content/data.js';
import { lastWhere } from './last.js';
import type { TimedAction } from './schedule.js';
import type { PacketChange } from './types.js';

/* What each packet is during the round: `data` changes its title and its fields from then on. */

export interface PacketStates {
  /** The packet as it is at an instant; undefined for one without a definition. */
  at: (name: string, atMs: number) => PacketState | undefined;
  /** What changes in it after an instant and before another one. */
  between: (name: string, fromMs: number, toMs: number) => (PacketChange & PacketState)[];
}

const NO_MARKS: PacketState['marks'] = new Map();
type Field = NonNullable<PacketDefinition['fields']>[number];

/** A field that comes on the way cannot say that it is private: its name does, or its definition for one that comes back. */
const newField = (name: string, value: Cell, isPrivate: boolean): Field => ({ name, value, ...(isPrivate || isPrivateName(name) ? { private: true } : {}) });

const NO_NAMES: ReadonlySet<string> = new Set();
const privateNames = (packet: PacketDefinition | undefined): ReadonlySet<string> => new Set((packet?.fields ?? []).flatMap((field) => (field.private ? [field.name] : [])));

export function changedPacket({ packet }: PacketState, { title, fields: changes = {} }: DataAction, isPrivate: ReadonlySet<string> = NO_NAMES): PacketState {
  const marks = new Map<string, 'new' | 'other' | 'gone'>();
  const fields = [...(packet.fields ?? [])];
  for (const [name, value] of Object.entries(changes)) {
    const at = fields.findIndex((field) => field.name === name);
    const known = fields[at];
    if (value === null) {
      if (known) marks.set(name, 'gone');
    } else if (known) {
      if (known.value !== value) marks.set(name, 'other');
      fields[at] = { ...known, value };
    } else if (fields.length < DATA_LIMITS.packetFields) {
      fields.push(newField(name, value, isPrivate.has(name)));
      marks.set(name, 'new');
    }
  }
  const kept = fields.filter(({ name }) => marks.get(name) !== 'gone');
  return { packet: { ...packet, ...(title === undefined ? {} : { label: title }), ...(kept.length > 0 || packet.fields ? { fields: kept } : {}) }, marks };
}

const isData = (timed: TimedAction): timed is TimedAction & { action: DataAction } => timed.action.do === 'data';

export function packetStates(actions: readonly TimedAction[], packets: Readonly<Record<string, PacketDefinition>>, start: ReadonlyMap<string, PacketState> | undefined, lost: (timed: TimedAction, name: string) => void): PacketStates {
  const changes = new Map<string, (PacketChange & PacketState)[]>();
  const firstOf = (name: string): PacketState | undefined => {
    const known = start?.get(name);
    if (known) return known;
    const packet = Object.hasOwn(packets, name) ? packets[name] : undefined;
    return packet && { packet, marks: NO_MARKS };
  };
  for (const timed of inTime(actions.filter(isData))) {
    const { packet: name } = timed.action;
    const own = changes.get(name) ?? [];
    const before = own.at(-1) ?? firstOf(name);
    if (!before) lost(timed, name);
    else changes.set(name, [...own, { atMs: timed.beginMs, ...changedPacket(before, timed.action, privateNames(Object.hasOwn(packets, name) ? packets[name] : undefined)) }]);
  }
  return {
    at: (name, atMs) => lastWhere(changes.get(name) ?? [], (change) => change.atMs <= atMs) ?? firstOf(name),
    between: (name, fromMs, toMs) => (changes.get(name) ?? []).filter(({ atMs }) => atMs > fromMs && atMs < toMs),
  };
}
