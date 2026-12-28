import { menuEn } from './en/menu.js';
import { menuEs } from './es/menu.js';
import { inLang } from './lang.js';

/** The words of the menu of an empty line of `.oak`. */
export const menuTexts = inLang(menuEs, menuEn);

/** Both languages: a person can write the action in any of them. */
export const MENU_LANGS = [menuEs, menuEn] as const;
