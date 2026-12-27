import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { iconKeyOf } from '../engine/src/model/icons/names.js';
import { ICON_LIB_LABEL, type IconBody, type IconLibId, type IconLibMeta, type IconLicence } from '../engine/src/model/icons/types.js';
import { lighterBody, symbolOf } from './icon-svg.js';
import { MOVED, NETWORK_WORDS, SCREEN } from './icon-old-names.js';
import { CISCO_GROUPS, CISCO_NAMES, CISCO_SHORT } from './cisco-names.js';
import { OWN_NETWORK, ownNetworkBody } from './own-network-icons.js';

/*
 * tsx scripts/official-icons.ts <folder>
 *
 * Writes `engine/assets/icons` from the files of the owners, each package open in its own folder of <folder>:
 *   aws         https://aws.amazon.com/architecture/icons/
 *   azure       https://learn.microsoft.com/azure/architecture/icons/
 *   gcpcore, gcpcat, gcplegacy   https://cloud.google.com/icons
 *   carbon      npm @carbon/icons
 *   slds        npm @salesforce-ux/design-system
 *   material    npm @material-symbols/svg-400
 *   cisco       what scripts/cisco-svg.ts writes
 */
const from = process.argv[2];
if (from === undefined || !existsSync(from)) throw new Error('Say the folder that has the official packages.');
const OUT = join(import.meta.dirname, '../engine/assets/icons');
const SHARD_SIZE = 120;

interface Source { key: string; title: string; category: string; tags?: string; file?: string; body?: IconBody }
interface Library { licence: IconLicence; icons: Source[] }

const svgsIn = (folder: string): string[] =>
  readdirSync(join(from, folder), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.svg') && !file.includes('__MACOSX'))
    .map((file) => join(from, folder, file).replaceAll('\\', '/'))
    .sort();
const words = (text: string): string => text.replace(/[-_]+/g, ' ').trim();
const folderOf = (file: string, up: number): string => file.split('/').at(-1 - up) ?? '';

function aws(): Source[] {
  const files = svgsIn('aws');
  const named = (file: string): string => basename(file, '.svg').replace(/^(?:Arch-Category|Arch|Res)_/, '').replace(/_(?:16|32|48|64)(?:_(?:Light|Dark))?$/, '').replace(/^(?:Amazon|AWS)-/, '');
  const pick = (test: RegExp, category: (file: string) => string): Source[] =>
    files.filter((file) => test.test(file)).map((file) => ({ key: iconKeyOf(named(file)), title: words(named(file)), category: words(category(file)), file }));
  return [
    ...pick(/\/Architecture-Service-Icons[^/]*\/[^/]+\/64\//, (file) => folderOf(file, 2).replace('Arch_', '')),
    ...pick(/\/Architecture-Group-Icons[^/]*\/(?!.*_Dark)/, () => 'Groups'),
    ...pick(/\/Res_General-Icons\/Res_48_Light\//, () => 'General'),
    ...pick(/\/Resource-Icons[^/]*\/(?!Res_General-Icons)/, (file) => folderOf(file, 1).replace('Res_', '')),
    ...pick(/\/Arch-Category_64\//, () => 'Categories'),
  ];
}

const azure = (): Source[] =>
  svgsIn('azure').map((file) => {
    const name = basename(file, '.svg').replace(/^\d+-icon-service-/, '').replace(/^\d+-icon-service-/, '');
    return { key: iconKeyOf(name), title: words(name), category: folderOf(file, 1).replace(/^./, (c) => c.toUpperCase()), file };
  });

function gcp(): Source[] {
  const byFolder = (folder: string, category: string): Source[] =>
    svgsIn(folder).map((file) => ({ key: iconKeyOf(folderOf(file, 2)), title: words(folderOf(file, 2)), category, file }));
  const legacy = svgsIn('gcplegacy').map((file) => ({ key: iconKeyOf(basename(file, '.svg')), title: words(basename(file, '.svg')).replace(/\b[a-z]/g, (c) => c.toUpperCase()), category: 'Products', file }));
  return [...byFolder('gcpcore', 'Core products'), ...byFolder('gcpcat', 'Categories'), ...legacy];
}

interface CarbonIcon { name: string; friendlyName: string; aliases?: string[]; assets: { size: number | string; source: string }[] }
interface Carbon { icons: CarbonIcon[]; categories: { subcategories: { name: string; members: string[] }[] }[] }
const CARBON_GROUPS = ['IBM', 'Systems', 'AI', 'Data', 'Technology', 'User', 'File'];

function ibm(): Source[] {
  const data = JSON.parse(readFileSync(join(from ?? '', 'carbon/package/metadata.json'), 'utf8')) as Carbon;
  const groupOf = new Map(data.categories.flatMap(({ subcategories }) => subcategories.flatMap(({ name, members }) => members.map((member) => [member, name] as const))));
  return data.icons.flatMap((icon) => {
    const group = /^ibm/i.test(icon.name) ? 'IBM' : (groupOf.get(icon.name) ?? '');
    const asset = icon.assets.find(({ size }) => Number(size) === 32);
    if (!asset || !CARBON_GROUPS.includes(group)) return [];
    const key = iconKeyOf(icon.name);
    const { vb, body } = symbolOf(asset.source, `ix-ibm--${key}`);
    return [{ key, title: icon.friendlyName, category: group, tags: (icon.aliases ?? []).join(' '), body: { vb, body: `<g fill="#0f62fe">${body}</g>` } }];
  });
}

/** The file of Salesforce has the drawing in white, and its design system says the colour that goes behind. */
function salesforce(): Source[] {
  const colors = JSON.parse(readFileSync(join(from ?? '', 'slds/package/design-tokens/dist/bg-standard.json'), 'utf8')) as Record<string, string>;
  return svgsIn('slds/package/assets/icons/standard').flatMap((file) => {
    const name = basename(file, '.svg');
    const color = colors[name.toUpperCase()];
    if (color === undefined) return [];
    const { vb, body } = symbolOf(readFileSync(file, 'utf8'), `ix-salesforce--${iconKeyOf(name)}`);
    const [, , w = '100', h = '100'] = vb.split(' ');
    return [{ key: iconKeyOf(name), title: words(name).replace(/^./, (c) => c.toUpperCase()), category: 'Objects', body: { vb, body: `<rect width="${w}" height="${h}" rx="${Number(w) / 8}" fill="${color}"/>${body}` } }];
  });
}

const android = (): Source[] =>
  [...new Set(Object.values(SCREEN))].flatMap((name) => {
    const file = join(from ?? '', 'material/package/outlined', `${name}.svg`);
    if (!existsSync(file)) {
      console.warn(`Material has no ${name}`);
      return [];
    }
    const { vb, body } = symbolOf(readFileSync(file, 'utf8'), `ix-android--${iconKeyOf(name)}`);
    return [{ key: iconKeyOf(name), title: words(name).replace(/^./, (c) => c.toUpperCase()), category: 'Screen', body: { vb, body: `<g fill="#3c6e47">${body}</g>` } }];
  });

const cisco = (): Source[] =>
  svgsIn('cisco').map((file) => {
    const name = CISCO_NAMES[basename(file, '.svg')] ?? words(basename(file, '.svg')).replace(/[()]/g, '');
    const title = name.split(' ').map((word) => (CISCO_SHORT.has(word.toLowerCase()) ? word.toUpperCase() : word)).join(' ').replace(/^./, (c) => c.toUpperCase());
    return { key: iconKeyOf(name), title, category: CISCO_GROUPS.find(([test]) => test.test(name))?.[1] ?? 'Devices', file };
  });

const network = (): Source[] =>
  Object.entries(OWN_NETWORK).map(([key, icon]) => ({ key, title: icon.title, category: { net: 'Network', machine: 'Machines', safe: 'Security', office: 'Office' }[icon.tile], tags: icon.tags, body: { vb: '0 0 48 48', body: ownNetworkBody(icon) } }));

const LIBRARIES: Partial<Record<IconLibId, Library>> = {
  aws4: {
    icons: aws(),
    licence: { holder: 'Amazon Web Services, Inc.', source: 'AWS Architecture Icons, package of 2026-07-31', sourceLicence: 'Terms of the owner', terms: 'The page of the owner says (read on 2026-12-27): "We allow customers and partners to use these toolkits and assets to create architecture diagrams." It does not speak of putting them inside another program.', trademark: 'AWS and the product names are trademarks of Amazon.com, Inc. or its affiliates.', url: 'https://aws.amazon.com/architecture/icons/' },
  },
  azure: {
    icons: azure(),
    licence: { holder: 'Microsoft Corporation', source: 'Azure Public Service Icons V25', sourceLicence: 'Terms of the owner', terms: 'The page of the owner says (read on 2026-12-25): "Microsoft permits the use of these icons in architectural diagrams, training materials, or documentation. You can copy, distribute, and display the icons only for the permitted use unless granted explicit permission by Microsoft." Do not crop, flip or rotate them, and do not change their form.', trademark: 'Microsoft, Azure and the product names are trademarks of Microsoft Corporation.', url: 'https://learn.microsoft.com/azure/architecture/icons/' },
  },
  gcp: {
    icons: gcp(),
    licence: { holder: 'Google LLC', source: 'Google Cloud product icons: core products, categories and legacy console icons', sourceLicence: 'Terms of the owner', terms: 'The page of the owner says (read on 2026-12-27): "Here you can find the Google Cloud product icons you need for your diagrams, technical documentation, and more." It does not speak of putting them inside another program.', trademark: 'Google Cloud and the product names are trademarks of Google LLC.', url: 'https://cloud.google.com/icons' },
  },
  ibm: {
    icons: ibm(),
    licence: { holder: 'IBM Corp.', source: '@carbon/icons 11.94.0', sourceLicence: 'Apache-2.0', terms: 'Under the Apache License 2.0: the text is in notices/Apache-2.0.txt. Oak draws them in the blue of IBM.', trademark: 'IBM and the product names are trademarks of International Business Machines Corporation.', url: 'https://github.com/carbon-design-system/carbon' },
  },
  salesforce: {
    icons: salesforce(),
    licence: { holder: 'Salesforce, Inc.', source: '@salesforce-ux/design-system 2.264.3, standard icons', sourceLicence: 'CC-BY-ND-4.0', terms: 'Under the Creative Commons Attribution-NoDerivatives 4.0 licence (https://creativecommons.org/licenses/by-nd/4.0/): nobody may share a changed drawing. The drawings have no changes; behind each one goes the colour that the design system gives it.', trademark: 'Salesforce and the product names are trademarks of Salesforce, Inc.', url: 'https://github.com/salesforce-ux/design-system' },
  },
  android: {
    icons: android(),
    licence: { holder: 'Google LLC', source: '@material-symbols/svg-400 0.51.0, Material Symbols', sourceLicence: 'Apache-2.0', terms: 'Under the Apache License 2.0: the text is in notices/Apache-2.0.txt. Oak gives them a colour.', trademark: 'Android is a trademark of Google LLC.', url: 'https://github.com/google/material-design-icons' },
  },
  cisco19: {
    icons: cisco(),
    licence: { holder: 'Cisco Systems, Inc.', source: 'Cisco network topology icons, .eps files in PMS 3015', sourceLicence: 'Terms of the owner', terms: 'The page of the owner on copyright says (read on 2026-12-27): "Use of these element icons (in an unmodified format) is authorized, without additional permission from Cisco". Do not change the drawings; here only the format of the files is another. It does not speak of putting them inside another program.', trademark: 'Cisco and the product names are trademarks of Cisco Systems, Inc. or its affiliates.', url: 'https://www.cisco.com/c/en/us/about/brand-center/copyright-use.html' },
  },
  network: {
    icons: network(),
    licence: { holder: 'Cristian Troncoso', source: 'Drawn for Oak', sourceLicence: 'Apache-2.0', terms: 'Part of Oak.', trademark: 'None.', url: 'https://openarchkit.dev' },
  },
};

const withoutIcons = (id: IconLibId, holder: string, reason: string, substitutes: string[]): IconLibMeta => ({
  id, label: ICON_LIB_LABEL[id], status: 'blocked', reason, substitutes, count: 0, shards: 0, categories: [], version: '0', skipped: 0,
  licence: { holder, source: 'None', sourceLicence: 'None', terms: 'Oak has no icons of this library.', trademark: `The names are trademarks of ${holder}.`, url: '' },
});
const BLOCKED: IconLibMeta[] = [
  withoutIcons('cisco-safe', 'Cisco Systems, Inc.', 'Oak draws its own network icons in place of these.', ['network:firewall', 'network:shield']),
  withoutIcons('active-directory', 'Microsoft Corporation', 'Oak draws its own network icons in place of these.', ['network:directory', 'network:server']),
  withoutIcons('ios', 'Apple Inc.', 'Apple allows its symbols only on its own systems. Oak draws those of Material in their place.', ['android:smartphone']),
];

const save = (path: string, value: object, spaces?: number): void => writeFileSync(path, `${JSON.stringify(value, null, spaces)}\n`);
/** Those of Cisco come light from scripts/cisco-svg.ts. The licence of Salesforce does not allow changes, and its files are already small. */
const LIGHTER: ReadonlySet<IconLibId> = new Set(['aws4', 'azure', 'gcp', 'ibm']);
const known = new Map<IconLibId, Set<string>>();

function writeLibrary(id: IconLibId, { icons, licence }: Library): void {
  const unique = new Map<string, Source>();
  for (const icon of icons) if (!unique.has(icon.key)) unique.set(icon.key, icon);
  const drawn = [...unique.values()].map((icon) => {
    const body = icon.body ?? symbolOf(readFileSync(icon.file ?? '', 'utf8'), `ix-${id}--${icon.key}`);
    return { ...icon, body: LIGHTER.has(id) ? lighterBody(body) : body };
  });
  const categories = [...new Set(drawn.map(({ category }) => category))];
  const shards = Math.ceil(drawn.length / SHARD_SIZE);
  const version = createHash('sha256').update(JSON.stringify(drawn.map(({ key, body }) => [key, body]))).digest('hex').slice(0, 12);
  const folder = join(OUT, id);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  save(join(folder, 'index.json'), { lib: id, version, rows: drawn.map(({ key, title, category, tags }, i) => [key, title, categories.indexOf(category), Math.floor(i / SHARD_SIZE), tags ?? '']) });
  for (let shard = 0; shard < shards; shard += 1) {
    const part = drawn.slice(shard * SHARD_SIZE, (shard + 1) * SHARD_SIZE);
    save(join(folder, `bodies-${shard}.json`), { lib: id, shard, icons: Object.fromEntries(part.map(({ key, body }) => [key, body])) });
  }
  save(join(folder, 'meta.json'), { id, label: ICON_LIB_LABEL[id], status: 'ready', count: drawn.length, shards, categories, version, skipped: icons.length - unique.size, licence } satisfies IconLibMeta, 2);
  known.set(id, new Set(unique.keys()));
  console.log(id, drawn.length, 'icons,', shards, 'files');
}

const OLD: Record<string, string[]> = JSON.parse(readFileSync(join(import.meta.dirname, 'icon-old-names.json'), 'utf8'));
for (const [id, library] of Object.entries(LIBRARIES)) writeLibrary(id as IconLibId, library);
for (const meta of BLOCKED) {
  rmSync(join(OUT, meta.id), { recursive: true, force: true });
  mkdirSync(join(OUT, meta.id));
  save(join(OUT, meta.id, 'meta.json'), meta, 2);
}

const FALLBACK: Readonly<Record<string, string>> = { aws4: 'aws4:cloud-logo', azure: 'azure:all-resources', gcp: 'gcp:cloud-generic', ibm: 'ibm:ibm-cloud', salesforce: 'salesforce:default', android: 'android:apps', ios: 'android:apps' };
for (const [from_, to] of Object.entries(MOVED)) if (!known.get(to.split(':')[0] as IconLibId)?.has(to.split(':')[1] ?? '')) console.warn(`MOVED: ${from_} goes to ${to}, which does not exist`);
const exists = (name: string): boolean => {
  const [lib = '', key = ''] = name.split(':');
  return known.get(lib as IconLibId)?.has(key) ?? false;
};
const singular = (word: string): string => word.replace(/(?<=..)s$/, '');
const NOISE = new Set(['aws', 'amazon', 'azure', 'cloud', 'google', 'ibm', 'and', 'for', 'of', 'service', 'services', 'icon']);
const wordsOf = (key: string): string[] => key.split('-').map(singular).filter((word) => !NOISE.has(word) && word !== '');

interface Words { keys: { other: string; has: string[] }[]; rarity(word: string): number }
const wordsByLibrary = new Map<string, Words>();

/** The words of each key of a library, and how much each word says: one that few icons have says more. */
function wordsIn(lib: string): Words {
  const ready = wordsByLibrary.get(lib);
  if (ready) return ready;
  const keys = [...(known.get(lib as IconLibId) ?? [])].map((other) => ({ other, has: wordsOf(other) }));
  const times = new Map<string, number>();
  for (const { has } of keys) for (const word of new Set(has)) times.set(word, (times.get(word) ?? 0) + 1);
  const made: Words = { keys, rarity: (word) => Math.log(1 + keys.length / (1 + (times.get(word) ?? 0))) };
  wordsByLibrary.set(lib, made);
  return made;
}

/** The key with the same words, or the shortest one that ends like it. */
function sameWords(lib: string, key: string): string | undefined {
  const wanted = wordsOf(key);
  if (wanted.length === 0) return undefined;
  const { keys: found, rarity } = wordsIn(lib);
  const weight = (list: Iterable<string>): number => [...list].reduce((sum, word) => sum + rarity(word), 0);
  const equal = found.find(({ has }) => has.length === wanted.length && wanted.every((word) => has.includes(word)));
  const ending = found.filter(({ has }) => has.length > wanted.length && has.slice(-wanted.length).join() === wanted.join()).sort((a, b) => a.other.length - b.other.length)[0];
  const near = found.map(({ other, has }) => ({ other, share: weight(wanted.filter((word) => has.includes(word))) / weight(new Set([...wanted, ...has])) })).sort((a, b) => b.share - a.share)[0];
  return (equal ?? ending ?? (near && near.share >= 0.5 ? near : undefined))?.other;
}

/** The product that a piece belongs to: `sagemaker-train` is a part of `sagemaker`. */
function productOf(lib: string, key: string): string | undefined {
  const parts = key.split('-');
  return parts.map((_, i) => parts.slice(0, parts.length - 1 - i).join('-')).find((start) => start !== '' && exists(`${lib}:${start}`));
}

const report = new Map<string, { moved: number; fallback: string[] }>();
const EC2_TYPE = /^(?:ec2-)?(?:[a-z]{1,3}\d[a-z]*(?:-\d*xl)?|high-memory|optimized|mac|m1-mac|rdn|trainium|habana-gaudi|inferentia)(?:-instance)?$/;
const DATABASE_INSTANCE = /^(?:rds-|aurora-)?(?:db-|mysql|ms-sql|oracle|sql-|instance-alt|mariadb|postgresql|piops)/;
const letters = (key: string): string => key.replace(/-/g, '');

function nameNow(lib: string, key: string): string {
  const once = key.replace(/-\d+$/, '');
  const twice = once.replace(/-\d+$/, '');
  const forms = [...new Set([key, once, twice, twice.replace(/(?<=[a-z]{2})\d$/, '')])];
  const plain = forms.at(-1) ?? key;
  if (lib === 'cisco19') {
    const drawn = forms.flatMap((one) => [`cisco19:${one}`, MOVED[`cisco19:${one}`] ?? '']).find(exists);
    if (drawn !== undefined) return drawn;
  }
  if (['cisco19', 'cisco-safe', 'active-directory'].includes(lib)) return `network:${NETWORK_WORDS.find(([test]) => test.test(plain))?.[1] ?? 'device'}`;
  for (const name of forms.flatMap((one) => [`${lib}:${one}`, MOVED[`${lib}:${one}`] ?? ''])) if (exists(name)) return name;
  if (lib === 'aws4' && DATABASE_INSTANCE.test(plain)) return 'aws4:aurora-amazon-rds-instance';
  if (lib === 'aws4' && EC2_TYPE.test(once)) return 'aws4:ec2-instance';
  const joined = [...(known.get(lib as IconLibId) ?? [])].find((other) => letters(other) === letters(plain));
  const same = lib === 'ios' || lib === 'android' ? undefined : (joined ?? sameWords(lib, plain) ?? productOf(lib, plain));
  if (same !== undefined) return `${lib}:${same}`;
  const symbol = lib === 'aws4' || lib === 'azure' ? undefined : (SCREEN[key] ?? SCREEN[plain] ?? Object.entries(SCREEN).find(([start]) => plain.startsWith(start) && (start.endsWith('-') || !/^[a-z]/.test(plain.slice(start.length))))?.[1]);
  return symbol !== undefined && exists(`android:${iconKeyOf(symbol)}`) ? `android:${iconKeyOf(symbol)}` : (FALLBACK[lib] ?? '');
}
const moved: Record<string, string> = {};
for (const [lib, keys] of Object.entries(OLD)) {
  const row = { moved: 0, fallback: [] as string[] };
  for (const key of keys) {
    const now = nameNow(lib, key);
    if (now === `${lib}:${key}`) continue;
    if (!exists(now)) throw new Error(`${lib}:${key} goes to ${now}, which does not exist`);
    moved[`${lib}:${key}`] = now;
    row.moved += 1;
    if (now === FALLBACK[lib] || now === 'network:device') row.fallback.push(key);
  }
  report.set(lib, row);
}
save(join(OUT, 'moved.json'), moved);
for (const [lib, { moved: count, fallback }] of report) console.log(lib, `${OLD[lib]?.length} names, ${count} moved, ${fallback.length} to the general icon:`, fallback.join(' '));

for (const [id, { licence }] of Object.entries(LIBRARIES)) {
  writeFileSync(join(OUT, id, 'NOTICE.md'), `# ${ICON_LIB_LABEL[id as IconLibId]}\n\n- Source: ${licence.source}\n- Licence of the source: ${licence.sourceLicence}\n- Owner: ${licence.holder}\n- Terms: ${licence.terms}\n- Trademarks: ${licence.trademark}\n- Address: ${licence.url}\n\nGenerated by scripts/official-icons.ts. Do not edit.\n`);
}
