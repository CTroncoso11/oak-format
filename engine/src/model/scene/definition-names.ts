import { sceneTexts } from '../../i18n/scene.js';
import type { SceneDefinitions } from '../../specs/look.js';
import { suggest } from '../../suggest.js';
import { ownIconKey } from '../icons/own.js';
import { isLineRole, isSeenIn, roleProblem, type AnimatedRole } from '../look/animated.js';
import { issueAt, type LookIssue } from '../look/issues.js';
import { isOwnMotion } from '../look/table.js';
import type { Json } from '../model.js';

/* The names of animations, packets and own icons that a file does not have. */

type Path = LookIssue['path'];
type Missing = (name: string, hint: string) => string;

const missingIn = (at: Path, found: object | undefined, name: string, text: Missing, more: readonly string[] = []): LookIssue[] =>
  found !== undefined && Object.hasOwn(found, name) ? [] : issueAt(at, text(name, suggest(name, [...Object.keys(found ?? {}), ...more])));

export const packetIssues = (at: Path, name: Json | undefined, { packets }: SceneDefinitions): LookIssue[] => (typeof name === 'string' ? missingIn(at, packets, name, sceneTexts().missingPacket) : []);

export function iconIssues(at: Path, icon: Json | undefined, { icons }: SceneDefinitions): LookIssue[] {
  const name = ownIconKey(icon);
  return name === undefined ? [] : missingIn(at, icons, name, sceneTexts().missingIcon);
}

/** An animation of the file by its name; Oak's own movements always exist. */
export const motionIssues = (at: Path, name: Json | undefined, { motions }: SceneDefinitions, more?: readonly string[]): LookIssue[] =>
  isOwnMotion(name) ? missingIn(at, motions, name, sceneTexts().missingMotion, more) : [];

/** An animation can be for boxes and for lines, and each piece takes its own part; it is wrong only when it changes nothing in this one. */
export function motionFit(role: AnimatedRole, name: string, { motions = {} }: SceneDefinitions): string | undefined {
  const motion = Object.hasOwn(motions, name) ? motions[name] : undefined;
  const { frames = [], burst, ripple, shine } = motion ?? {};
  // A line has no shape that cuts the light.
  const hasLight = shine === true && !isLineRole(role);
  const [first] = [...frames.flatMap(({ at: _at, ease: _ease, ...look }) => Object.keys(look)), ...(shine === true ? ['shine'] : [])];
  return first === undefined || burst !== undefined || ripple !== undefined || hasLight || isSeenIn(role, frames) ? undefined : roleProblem(role, first);
}
