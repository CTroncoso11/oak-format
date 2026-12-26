export type BodyNodeKind = 'object' | 'list' | 'text' | 'number' | 'bool' | 'null';
/** `value` is the text of a leaf as written, so a long number keeps its digits. */
export type BodyNode = { key?: string; kind: BodyNodeKind; value?: string; children?: BodyNode[]; private: boolean; line: number };

export type BodyTokenKind = 'key' | 'string' | 'number' | 'word' | 'punct' | 'comment' | 'plain';
export type BodyToken = { text: string; kind: BodyTokenKind; private?: boolean };

/** A private column is told by `isPrivateName` of its name. */
export type BodyTable = { columns: string[]; rows: string[][] };

export type BodyView = { tree: BodyNode; table?: BodyTable; tokens: BodyToken[][]; graphql?: BodyToken[][] };

export type BodyProblemCode =
  | 'json-syntax'
  | 'xml-syntax'
  | 'xml-tag'
  | 'yaml-syntax'
  | 'yaml-indent'
  | 'yaml-unsupported'
  | 'csv-quote'
  | 'csv-cells'
  | 'form-encoding'
  | 'multipart-boundary'
  | 'multipart-part'
  | 'too-deep';
/** `tokens` let the text be shown; every line is private when the text names something private. */
export type BodyProblem = { problem: BodyProblemCode; line?: number; tokens: BodyToken[][] };

/** A piece of the text, by its offsets, that is hidden. */
export type Span = [start: number, end: number];
export type Parsed = { tree: BodyNode; hidden: Span[]; table?: BodyTable };
