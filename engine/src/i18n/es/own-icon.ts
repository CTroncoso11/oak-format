/** Why Oak does not take the .svg that a person drops. */
export const ownIconEs = {
  broken: 'el .svg está mal escrito: falta cerrar una etiqueta, una comilla o un comentario',
  doctype: 'el .svg trae una línea DOCTYPE: bórrala y prueba otra vez',
  cdata: 'el .svg trae un bloque CDATA: expórtalo con los colores como atributos',
  entity: 'el .svg usa una entidad que no es &amp; &lt; &gt; &quot; ni &apos;',
  backslash: 'un valor del .svg tiene una barra invertida (\\)',
  characters: 'el .svg tiene caracteres que no son texto',
  tooMany: (max: number) => `un ícono propio admite hasta ${max} elementos`,
  tooDeep: (max: number) => `un ícono propio admite hasta ${max} niveles de elementos`,
  noSize: 'el .svg no dice su tamaño: necesita viewBox, o width y height',
  nothingLeft: 'el .svg no tiene figuras que Oak pueda dibujar: las fotos, los textos y los enlaces no se usan',
};
