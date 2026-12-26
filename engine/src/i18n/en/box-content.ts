import type { boxContentEs } from '../es/box-content.js';

export const boxContentEn: typeof boxContentEs = {
  more: (hidden: number) => `and ${hidden} more`,
  moreChosen: (hidden: number, chosen: number) => `and ${hidden} more, ${chosen} marked`,
  noRows: 'No rows',
  noData: 'No data',
  yes: 'yes',
  no: 'no',
  state: { ok: 'OK', warn: 'Warning', crit: 'Critical' },
};
