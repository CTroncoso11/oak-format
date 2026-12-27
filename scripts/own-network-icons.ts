/** Network and office objects, drawn for Oak in a box of 48: white lines on a tile. */
const TILE: Readonly<Record<'net' | 'machine' | 'safe' | 'office', string>> = { net: '#0f6e8c', machine: '#3f4f7a', safe: '#a8321f', office: '#6b4a86' };

interface OwnIcon {
  title: string;
  tile: keyof typeof TILE;
  tags: string;
  /** Lines; `solid` is what goes full. */
  d: string;
  solid?: string;
}

const dots = (...points: readonly (readonly [number, number])[]): string => points.map(([x, y]) => `M${x - 1.5} ${y}a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0`).join('');
const circle = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const box = (x: number, y: number, w: number, h: number, r = 2): string =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const CLOUD = 'M15 34a7 7 0 0 1 -.5 -14a10 10 0 0 1 19 -1.5a7.8 7.8 0 0 1 .5 15.500z';
const SHIELD = 'M24 9l12 4.500v9c0 8 -5 13.500 -12 16.500c-7 -3 -12 -8.500 -12 -16.500v-9z';

export const OWN_NETWORK: Readonly<Record<string, OwnIcon>> = {
  router: { title: 'Router', tile: 'net', tags: 'gateway routing', d: `${circle(24, 24, 14)}M24 21v-8m-3 3l3 -3l3 3M24 27v8m-3 -3l3 3l3 -3M12.500 24h7.500m-3 -3l3 3l-3 3M35.500 24h-7.500m3 -3l-3 3l3 3` },
  switch: { title: 'Switch', tile: 'net', tags: 'l2 layer 2 lan', d: `${box(9, 13, 30, 22, 3)}M15 20h15m-3.500 -3.500l3.500 3.500l-3.500 3.500M33 28h-15m3.500 -3.500l-3.500 3.500l3.500 3.500` },
  'l3-switch': { title: 'Layer 3 switch', tile: 'net', tags: 'multilayer routing', d: `${box(9, 9, 30, 30, 3)}M24 20v-6m-2.500 2.500l2.500 -2.500l2.500 2.500M24 28v6m-2.500 -2.500l2.500 2.500l2.500 -2.500M20 24h-6m2.500 -2.500l-2.500 2.500l2.500 2.500M28 24h6m-2.500 -2.500l2.500 2.500l-2.500 2.500` },
  hub: { title: 'Hub', tile: 'net', tags: 'concentrator wiring', d: `${circle(24, 24, 4)}${circle(24, 11, 3)}${circle(24, 37, 3)}${circle(11, 24, 3)}${circle(37, 24, 3)}M24 14v6M24 28v6M14 24h6M28 24h6` },
  'access-point': { title: 'Access point', tile: 'net', tags: 'wifi wireless', d: `${box(12, 29, 24, 8)}M18 23a8.500 8.500 0 0 1 12 0M13.500 18.500a15 15 0 0 1 21 0M24 29v-2`, solid: dots([18, 33], [24, 33]) },
  modem: { title: 'Modem', tile: 'net', tags: 'dsl cable', d: `${box(9, 24, 30, 12)}M15 24l-3 -12M33 24l3 -12M28 30h6`, solid: dots([15, 30], [20, 30]) },
  'load-balancer': { title: 'Load balancer', tile: 'net', tags: 'balancing traffic', d: `${circle(24, 13, 4)}${box(9, 30, 8, 8)}${box(20, 30, 8, 8)}${box(31, 30, 8, 8)}M24 17v13M13 30v-6h22v6` },
  vpn: { title: 'VPN tunnel', tile: 'net', tags: 'tunnel encrypted', d: 'M10 33v-6a14 14 0 0 1 28 0v6M17 33v-6a7 7 0 0 1 14 0v6M8 33h32M24 33v5M19 38h10' },
  internet: { title: 'Internet', tile: 'net', tags: 'globe web world', d: `${circle(24, 24, 14)}M10 24h28M24 10c5 4 6.500 9 6.500 14s-1.500 10 -6.500 14c-5 -4 -6.500 -9 -6.500 -14s1.500 -10 6.500 -14` },
  cloud: { title: 'Cloud', tile: 'net', tags: 'wan provider', d: CLOUD },
  interface: { title: 'Network port', tile: 'net', tags: 'ethernet jack data rj45', d: `${box(10, 11, 28, 26, 3)}M16 31v-10h4v-4h8v4h4v10zM20.500 31v-4M24 31v-4M27.500 31v-4` },
  sensor: { title: 'Sensor', tile: 'net', tags: 'iot thing actuator', d: `${circle(24, 24, 4)}M17 17a10 10 0 0 0 0 14M31 17a10 10 0 0 1 0 14M12.500 12.500a16 16 0 0 0 0 23M35.500 12.500a16 16 0 0 1 0 23` },
  controller: { title: 'Controller', tile: 'net', tags: 'management sdn aci manager', d: `${box(10, 12, 28, 24, 3)}M16 19h16M16 24h16M16 29h16`, solid: `${circle(28, 19, 2.5)}${circle(20, 24, 2.5)}${circle(26, 29, 2.5)}` },
  server: { title: 'Server', tile: 'machine', tags: 'host machine', d: `${box(11, 9, 26, 13)}${box(11, 26, 26, 13)}M27 15.500h5M27 32.500h5`, solid: dots([17, 15.5], [17, 32.5]) },
  'blade-server': { title: 'Blade server', tile: 'machine', tags: 'chassis ucs', d: `${box(9, 11, 30, 26)}M16.500 11v26M24 11v26M31.500 11v26`, solid: dots([12.8, 32], [20.3, 32], [27.8, 32], [35.3, 32]) },
  rack: { title: 'Rack', tile: 'machine', tags: 'data center farm cluster', d: `${box(13, 8, 22, 32)}M13 16h22M13 24h22M13 32h22M25 12h5M25 20h5M25 28h5M25 36h5`, solid: dots([18, 12], [18, 20], [18, 28], [18, 36]) },
  database: { title: 'Database', tile: 'machine', tags: 'sql data', d: 'M12 14a12 4.500 0 1 0 24 0a12 4.500 0 1 0 -24 0v20a12 4.500 0 0 0 24 0v-20M12 24a12 4.500 0 0 0 24 0' },
  storage: { title: 'Storage', tile: 'machine', tags: 'disk array san nas', d: `${box(9, 11, 30, 8)}${box(9, 20, 30, 8)}${box(9, 29, 30, 8)}M14 15h12M14 24h12M14 33h12`, solid: dots([33, 15], [33, 24], [33, 33]) },
  disk: { title: 'Hard disk', tile: 'machine', tags: 'drive cd dvd', d: `${box(12, 8, 24, 32, 3)}${circle(24, 21, 8)}M24 21l6 10`, solid: circle(24, 21, 2) },
  mainframe: { title: 'Mainframe', tile: 'machine', tags: 'host legacy', d: `${box(9, 9, 13, 30)}${box(26, 9, 13, 30)}M13 15h5M13 20h5M30 15h5M30 20h5M30 25h5`, solid: dots([15.5, 33], [32.5, 33]) },
  chip: { title: 'Appliance', tile: 'machine', tags: 'processor device appliance', d: `${box(14, 14, 20, 20)}${box(20, 20, 8, 8, 1)}M19 14v-5M24 14v-5M29 14v-5M19 39v-5M24 39v-5M29 39v-5M14 19h-5M14 24h-5M14 29h-5M39 19h-5M39 24h-5M39 29h-5` },
  device: { title: 'Device', tile: 'machine', tags: 'generic node box', d: 'M24 9l13 7v16l-13 7l-13 -7v-16zM11 16l13 7l13 -7M24 23v16' },
  firewall: { title: 'Firewall', tile: 'safe', tags: 'security asa firepower', d: `${box(9, 11, 30, 26)}M9 19.700h30M9 28.300h30M19 11v8.700M29 11v8.700M14 19.700v8.600M24 19.700v8.600M34 19.700v8.600M19 28.300v8.700M29 28.300v8.700` },
  shield: { title: 'Protection', tile: 'safe', tags: 'security policy ips ids', d: `${SHIELD}M18.500 24l4 4l7.500 -8` },
  threat: { title: 'Threat', tile: 'safe', tags: 'attack malware warning', d: 'M24 10l15 27h-30zM24 20v8', solid: dots([24, 32.5]) },
  lock: { title: 'Lock', tile: 'safe', tags: 'secure encryption', d: `${box(12, 21, 24, 17, 3)}M17 21v-4a7 7 0 0 1 14 0v4M24 28v4` },
  key: { title: 'Key', tile: 'safe', tags: 'credential access', d: `${circle(17, 24, 7)}M24 24h15v6M32 24v5` },
  certificate: { title: 'Certificate', tile: 'safe', tags: 'x509 trust', d: `${box(9, 11, 30, 21)}M15 18h12M15 24h7${circle(32, 27, 4)}M29.500 31v8l2.500 -2l2.500 2v-8` },
  user: { title: 'User', tile: 'office', tags: 'person account', d: `${circle(24, 17, 7)}M10 39a14 12 0 0 1 28 0` },
  users: { title: 'Users', tile: 'office', tags: 'group people team meeting community', d: `${circle(18, 18, 6)}M7 37a11 10.500 0 0 1 22 0M29 12.500a6 6 0 0 1 0 11M33 27.500a11 10.500 0 0 1 8 9.500` },
  laptop: { title: 'Laptop', tile: 'office', tags: 'client notebook', d: `${box(12, 12, 24, 17)}M8 35h32M12 29l-4 6M36 29l4 6` },
  desktop: { title: 'Desktop computer', tile: 'office', tags: 'pc workstation client terminal', d: `${box(9, 10, 30, 21)}M24 31v7M17 38h14` },
  mobile: { title: 'Mobile phone', tile: 'office', tags: 'cell smartphone', d: `${box(16, 8, 16, 32, 3)}M22 35.500h4` },
  tablet: { title: 'Tablet', tile: 'office', tags: 'pad pda', d: `${box(12, 8, 24, 32, 3)}M22 35.500h4` },
  phone: { title: 'IP phone', tile: 'office', tags: 'telephone voice fax', d: `${box(10, 20, 28, 18, 3)}M9 18c0 -10 30 -10 30 0h-7v-3h-16v3z`, solid: dots([19, 26], [24, 26], [29, 26], [19, 32], [24, 32], [29, 32]) },
  printer: { title: 'Printer', tile: 'office', tags: 'print fax', d: `M15 19v-9h18v9${box(9, 19, 30, 13, 3)}M15 27h18v11h-18zM19 31h10M19 34.500h7` },
  camera: { title: 'Camera', tile: 'office', tags: 'video surveillance telepresence', d: `${box(8, 15, 22, 18, 3)}M30 22l10 -5v14l-10 -5` },
  building: { title: 'Building', tile: 'office', tags: 'branch office campus headquarters', d: 'M12 39v-29h16v29M28 20h8v19M8 39h32M17 16h2M22 16h2M17 22h2M22 22h2M17 28h2M22 28h2M18 39v-5h4v5' },
  folder: { title: 'Folder', tile: 'office', tags: 'directory shared', d: 'M9 35v-22h11l4 5h15v17zM9 23h30' },
  document: { title: 'Document', tile: 'office', tags: 'file paper list report', d: 'M13 8h15l8 8v24h-23zM28 8v8h8M18 23h13M18 28h13M18 33h8' },
  mail: { title: 'Mail', tile: 'office', tags: 'email message', d: `${box(9, 13, 30, 22)}M10 15l14 11l14 -11` },
  chart: { title: 'Monitoring', tile: 'office', tags: 'analytics flow log', d: 'M10 10v28h28M16 31l6 -9l6 5l8 -12' },
  directory: { title: 'Directory', tile: 'office', tags: 'active domain tree ldap', d: `${box(19, 9, 10, 8)}${box(8, 31, 10, 8)}${box(19, 31, 10, 8)}${box(30, 31, 10, 8)}M24 17v14M13 31v-7h22v7` },
};

export const ownNetworkBody = ({ tile, d, solid }: OwnIcon): string =>
  `<rect width="48" height="48" rx="6" fill="${TILE[tile]}"/><path d="${d}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${solid ? `<path d="${solid}" fill="#fff"/>` : ''}`;
