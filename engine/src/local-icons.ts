/** The icons drawn by this package, apart from `icons.ts` so that code for the browser can list them without the platform. */
export const LOCAL_ICONS = [
  'db', 'server', 'cloud', 'pubsub', 'run', 'cache', 'scale', 'store', 'shield', 'lock', 'key', 'user',
  'file', 'clock', 'alert', 'check', 'monitor', 'network', 'sync', 'api', 'history', 'analytics', 'layers',
  'filter', 'trash', 'gear',
  'queue', 'function', 'bucket', 'container', 'lb', 'cdn', 'gateway', 'firewall', 'browser', 'mobile', 'mail',
  'search', 'ai', 'stream', 'registry', 'warehouse', 'vm', 'erp', 'chip', 'bell', 'dashboard', 'scheduler',
  'cert', 'cluster', 'payment', 'git',
] as const;
export type LocalIcon = (typeof LOCAL_ICONS)[number];
