const FNV_BASIS = 0x811c9dc5;

/** 32-bit FNV-1a over the UTF-16 units of a text. Another `basis` gives another number for the same text. */
export function fnv1a(text: string, basis = FNV_BASIS): number {
  let hash = basis;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}
