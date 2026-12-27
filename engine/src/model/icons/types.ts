export const ICON_LIB_IDS = [
  'aws4', 'gcp', 'azure', 'cisco19', 'cisco-safe', 'ibm', 'salesforce', 'atlassian', 'android', 'ios', 'active-directory', 'network',
] as const;
export type IconLibId = (typeof ICON_LIB_IDS)[number];

export const ICON_LIB_LABEL: Readonly<Record<IconLibId, string>> = {
  aws4: 'AWS',
  gcp: 'Google Cloud',
  azure: 'Microsoft Azure',
  cisco19: 'Cisco',
  'cisco-safe': 'Cisco SAFE',
  ibm: 'IBM Cloud',
  salesforce: 'Salesforce',
  atlassian: 'Atlassian',
  android: 'Android',
  ios: 'iOS',
  'active-directory': 'Active Directory',
  network: 'Network and office',
};

export type IconLibStatus = 'ready' | 'blocked';

export interface IconLicence {
  holder: string;
  terms: string;
  url: string;
  source: string;
  sourceLicence: string;
  trademark: string;
}

export interface IconLibMeta {
  id: IconLibId;
  label: string;
  status: IconLibStatus;
  reason?: string;
  substitutes?: readonly string[];
  count: number;
  shards: number;
  categories: readonly string[];
  version: string;
  skipped: number;
  licence: IconLicence;
}

export interface IconManifest {
  libs: readonly IconLibMeta[];
}

/** key, title, index into meta.categories, shard number, space-separated tags. */
export type IconIndexRow = readonly [key: string, title: string, category: number, shard: number, tags: string];

export interface IconIndexFile {
  lib: IconLibId;
  version: string;
  rows: readonly IconIndexRow[];
}

export interface IconBody {
  vb: string;
  body: string;
}

export interface IconBodiesFile {
  lib: IconLibId;
  shard: number;
  icons: Readonly<Record<string, IconBody>>;
}

export interface IconRef {
  lib: IconLibId;
  key: string;
}

export interface IconHit {
  lib: IconLibId;
  key: string;
  /** Full icon name, e.g. 'aws4:lambda'. */
  name: string;
  title: string;
  category: string;
  score: number;
}

export interface PreparedIndex {
  meta: IconLibMeta;
  rows: readonly IconIndexRow[];
  /** Normalised text per row (key, title, category, tags; lower case, accents removed). */
  haystack: readonly string[];
}

/** What the command core and MCP see: injected by the Node adapter (files) or the web store (HTTP). */
export interface IconCatalog {
  libs(): readonly IconLibMeta[];
  /** True for a known icon; a catalog whose library index is not loaded yet answers by name syntax only. */
  has(name: string): boolean;
  search(query: string, limit: number, lib?: IconLibId): readonly IconHit[];
}
