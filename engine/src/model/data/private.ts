const TERMS = ['correo', 'mail', 'email', 'token', 'clave', 'password', 'contrasena', 'tarjeta', 'card', 'secret', 'rut', 'pass', 'cvv'];
const WORDS = new Set(TERMS.flatMap((term) => [term, `${term}s`, `${term}es`]));
const CAMEL = /(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/;

/** What is drawn in place of a private value. */
export const HIDDEN = '•••';

/** Whether what is under this name is hidden until a person asks to see it. */
export function isPrivateName(name: string): boolean {
  const chunks = name.normalize('NFD').replace(/\p{M}/gu, '').split(/[^A-Za-z]+/);
  return chunks.some((chunk) => [chunk, ...chunk.split(CAMEL)].some((word) => WORDS.has(word.toLowerCase())));
}
