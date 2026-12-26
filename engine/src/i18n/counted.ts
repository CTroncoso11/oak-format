/** A number with its noun: "1 nodo", "2 nodos". */
export const counted = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
