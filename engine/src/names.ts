import { ZodError } from 'zod';
import { dslTexts } from './i18n/dsl.js';

const isPathSeparator = (code: number): boolean => code === 47 || code === 92;
const isWindowsDeviceRoot = (code: number): boolean => (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
const hasDrivePrefix = (path: string): boolean =>
  path.length >= 3 && isWindowsDeviceRoot(path.charCodeAt(0)) && path.charCodeAt(1) === 58 && isPathSeparator(path.charCodeAt(2));

/** The extension of the last path segment with its dot, or '' when there is none (Windows separators; a drive is a letter and colon before one). */
export function extname(path: string): string {
  let start = 0;
  let startDot = -1;
  let startPart = 0;
  let end = -1;
  let matchedSlash = true;
  let preDotState = 0;
  if (hasDrivePrefix(path)) start = startPart = 2;
  for (let i = path.length - 1; i >= start; --i) {
    const code = path.charCodeAt(i);
    if (isPathSeparator(code)) {
      if (!matchedSlash) {
        startPart = i + 1;
        break;
      }
      continue;
    }
    if (end === -1) {
      matchedSlash = false;
      end = i + 1;
    }
    if (code === 46) {
      if (startDot === -1) startDot = i;
      else if (preDotState !== 1) preDotState = 1;
    } else if (startDot !== -1) {
      preDotState = -1;
    }
  }
  if (startDot === -1 || end === -1 || preDotState === 0 || (preDotState === 1 && startDot === end - 1 && startDot === startPart + 1)) {
    return '';
  }
  return path.slice(startDot, end);
}

function basename(path: string, suffix?: string): string {
  let start = 0;
  let end = -1;
  let matchedSlash = true;
  if (hasDrivePrefix(path)) start = 2;
  if (suffix !== undefined && suffix.length > 0 && suffix.length <= path.length) {
    if (suffix === path) return '';
    let extIdx = suffix.length - 1;
    let firstNonSlashEnd = -1;
    for (let i = path.length - 1; i >= start; --i) {
      const code = path.charCodeAt(i);
      if (isPathSeparator(code)) {
        if (!matchedSlash) {
          start = i + 1;
          break;
        }
      } else {
        if (firstNonSlashEnd === -1) {
          matchedSlash = false;
          firstNonSlashEnd = i + 1;
        }
        if (extIdx >= 0) {
          if (code === suffix.charCodeAt(extIdx)) {
            if (--extIdx === -1) end = i;
          } else {
            extIdx = -1;
            end = firstNonSlashEnd;
          }
        }
      }
    }
    if (start === end) end = firstNonSlashEnd;
    else if (end === -1) end = path.length;
    return path.slice(start, end);
  }
  for (let i = path.length - 1; i >= start; --i) {
    if (isPathSeparator(path.charCodeAt(i))) {
      if (!matchedSlash) {
        start = i + 1;
        break;
      }
    } else if (end === -1) {
      matchedSlash = false;
      end = i + 1;
    }
  }
  if (end === -1) return '';
  return path.slice(start, end);
}

/** The file name without its directory or last extension (Windows separators; a drive is a letter and colon before one). */
export function nameFrom(path: string): string {
  return basename(path, extname(path));
}

export function slug(text: string, fallback = dslTexts().files.defaultName): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 60)
      .replace(/^-|-$/g, '') || fallback
  );
}

export function formatError(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues.map((i) => `• ${i.path.length > 0 ? `${i.path.join('.')}: ` : ''}${i.message}`).join('\n');
  }
  return err instanceof Error ? err.message : String(err);
}
