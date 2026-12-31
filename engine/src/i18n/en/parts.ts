import type { partsEs } from '../es/parts.js';

export const partsEn: typeof partsEs = {
  notRecord: 'The parts go by name: { version: { kind: text }, sql: { kind: port, side: right } }',
  badName: (name) => `Wrong name of a part "${name}": use lowercase letters, numbers and hyphens, and start with a letter`,
  tooManyParts: (max) => `An element has at most ${max} parts, without its ports`,
  tooManyPorts: (max) => `An element has at most ${max} ports`,
  oneOf: (key, values) => `"${key}" is one of: ${values.join(', ')}`,
  number: (key, min, max) => `"${key}" is a number from ${min} to ${max}`,
  text: (key, max) => `"${key}" is a text of up to ${max} letters`,
  color: (key) => `"${key}" is a colour: "#2f5d50" or the name of one`,
  group: (key) => `"${key}" is the name of a group of parts: lower case letters, numbers and hyphens`,
  unknownField: (key, kind, hint) => `A "${kind}" part does not have the field "${key}"${hint}`,
  boxValue: 'A box fills a part with a text or a number',
  unknownPart: (name, known) => (known.length > 0 ? `The element does not have the part "${name}". It has: ${known.join(', ')}` : `The element does not have the part "${name}": the template of the box has no parts`),
  unknownPort: (box, name, known) => (known.length > 0 ? `"${box}" does not have the port "${name}". It has: ${known.join(', ')}` : `"${box}" has no ports: the line goes to the box`),
  badLine: 'A part is written: part version [kind: text, at: top-right]. A port: port sql [side: right]',
  repeated: (name) => `The part "${name}" is already in this element`,
  onlyParts: 'Under a template go only its parts (part) and its ports (port)',
  part: 'the part',
  port: 'the port',
};
