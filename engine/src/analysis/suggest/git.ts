import { formatWord } from '../../dsl/lexer.js';
import type { JsonObject } from '../../dsl/values.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { objects, str } from '../../model/parts/common.js';
import { knownNames } from '../names.js';
import { gitgraphIssues } from '../names/gitgraph.js';
import { tail, textThenTail, type Ctx } from './ctx.js';
import { fresh, type Facts } from './facts.js';
import { glyph, type Option } from './option.js';

/* The history of a gitgraph: each line only names what is there when the story gets to it. */

const WAITS = ['checkout', 'merge', 'cherry-pick'] as const;
type Verb = (typeof WAITS)[number];

export const newBranch = ({ diagram }: Facts): string => fresh(suggestTexts().samples.branch, objects(diagram.actions).map(({ name }) => str(name)));

/** The branches or the commits that go after a word of git, without those that would do nothing. */
export function gitNames({ facts: { diagram }, spot }: Ctx, verb: Verb): Option[] {
  const { lines } = suggestTexts();
  const at = spot.above.filter(({ kind, env }) => kind === 'git' && env.page === spot.env?.page).length;
  const before = objects(diagram.actions).slice(0, at);
  const field = verb === 'cherry-pick' ? 'id' : 'name';
  const withLast = (name: string): JsonObject => ({ ...diagram, actions: [...before, { do: verb, [field]: name }] });
  const isRight = (name: string): boolean => !gitgraphIssues(withLast(name)).some(({ path }) => path[1] === before.length);
  return [...(knownNames(withLast(''), ['actions', before.length, field]) ?? [])].filter(isRight).map((label) => ({ label, insert: formatWord(label), help: verb === 'cherry-pick' ? lines.commit : lines.branch, picture: glyph('word') }));
}

/** The words that name something, when there is something to name. */
export const gitWords = (ctx: Ctx): Verb[] => WAITS.filter((verb) => gitNames(ctx, verb).length > 0);

export function gitPlaces(ctx: Ctx): Option[] {
  const { done, facts } = ctx;
  const word = done[0]?.value;
  const { lines, text } = suggestTexts();
  if (word === 'commit') return textThenTail(ctx, 1, text);
  if (done.length > 1) return done.length === 2 && word !== 'branch' && word !== 'checkout' ? tail(ctx) : [];
  if (word === 'branch') return [{ label: newBranch(facts), help: lines.branch, picture: glyph('word') }];
  const verb = WAITS.find((known) => known === word);
  return verb ? gitNames(ctx, verb) : [];
}
