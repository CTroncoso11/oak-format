export function make<K extends keyof HTMLElementTagNameMap>(tag: K, name = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (name) made.className = `oak-body-${name}`;
  made.append(...children);
  return made;
}

export function button(name: string, onPress: () => void, ...children: (Node | string)[]): HTMLButtonElement {
  const made = make('button', name, ...children);
  made.type = 'button';
  made.addEventListener('click', onPress);
  return made;
}

/** Puts the first ones, and a button that brings the ones that follow: a body can have thousands of lines. */
export function paged<T>(place: HTMLElement, items: readonly T[], size: number, build: (item: T, index: number) => Node, more: (rest: number) => string, moreAt: HTMLElement = place): void {
  let count = 0;
  const next = button('more', () => add());
  const add = (): void => {
    next.remove();
    place.append(...items.slice(count, count + size).map((item, i) => build(item, count + i)));
    count += size;
    const rest = items.length - count;
    if (rest <= 0) return;
    next.textContent = more(rest);
    moreAt.append(next);
  };
  add();
}
