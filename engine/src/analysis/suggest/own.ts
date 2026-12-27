/** What a table has for a word that a person wrote, which can also be one that every object has, like `constructor`. */
export const ownOf = <T>(table: Readonly<Partial<Record<string, T>>> | undefined, word: string | undefined): T | undefined => (table !== undefined && word !== undefined && Object.hasOwn(table, word) ? table[word] : undefined);
