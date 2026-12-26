import type { LocalIcon } from '../../local-icons.js';

/**
 * The brands of Simple Icons whose logo Oak does not carry, with the icon of Oak that is drawn in its place: a file that
 * names one is still good. Chia, Dify, Douban, Graphite, Quasar and RustFS ask for a permission for every use, or do not
 * allow other colours or use in a product. The others have a licence that does not allow commercial use or changes, or
 * that asks for itself (GPL, AGPL) in the work that has the logo: somebody who puts a diagram in a product needs the first
 * two, and Oak has another licence.
 */
export const WITHHELD_BRANDS: Readonly<Partial<Record<string, LocalIcon>>> = {
  akaunting: 'payment',
  anki: 'layers',
  appmanager: 'mobile',
  chianetwork: 'payment',
  cocoapods: 'container',
  deluge: 'sync',
  dify: 'ai',
  douban: 'browser',
  doubanread: 'browser',
  fishshell: 'monitor',
  freedesktopdotorg: 'monitor',
  gamebanana: 'store',
  garudalinux: 'monitor',
  gnuemacs: 'file',
  gnuprivacyguard: 'key',
  graphite_editor: 'layers',
  greasyfork: 'browser',
  hedgedoc: 'file',
  jpeg: 'file',
  kicad: 'chip',
  kitty: 'monitor',
  lemmy: 'network',
  letsencrypt: 'cert',
  mercurial: 'git',
  monkeytype: 'browser',
  mxlinux: 'monitor',
  nodebb: 'server',
  pleroma: 'network',
  pycqa: 'check',
  quasar: 'browser',
  quicklook: 'search',
  rubocop: 'check',
  rustfs: 'bucket',
  sass: 'file',
  slint: 'monitor',
  tauri: 'monitor',
  vuedotjs: 'browser',
  weblate: 'browser',
};

/** The same for the `cloud:` icons: Oracle and Microsoft ask for a permission for every use of these logos. */
export const WITHHELD_VENDORS: Readonly<Partial<Record<string, LocalIcon>>> = {
  oracle: 'db',
  windows: 'monitor',
};
