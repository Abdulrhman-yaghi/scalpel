/** The element with this id; throws when the page does not have it. */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from the page`);
  return node as T;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Replays the `.flash` animation on a node. */
export function flash(node: Element | null): void {
  if (!node) return;
  node.classList.remove('flash');
  void (node as HTMLElement).offsetWidth;
  node.classList.add('flash');
  setTimeout(() => node.classList.remove('flash'), 500);
}
