/** Tiny DOM helpers. Text always goes in as text nodes, never as HTML. */

type Child = Node | string;

interface ElementOptions {
  class?: string;
  attrs?: Record<string, string>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: string | ElementOptions,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  const { class: className, attrs }: ElementOptions =
    typeof options === 'string' ? { class: options } : options;
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attrs ?? {})) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

export function button(
  options: string | ElementOptions,
  onClick: (event: MouseEvent) => void,
  ...children: Child[]
): HTMLButtonElement {
  const node = el('button', options, ...children);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** Text for screen readers only. */
export function srText(text: string): HTMLElement {
  return el('span', 'c-sr', text);
}

/** Calls `apply` only when the value differs from the last one. */
export function onChange<T extends string | number | boolean>(
  apply: (value: T, previous: T | undefined) => void
): (value: T) => void {
  let last: T | undefined;
  return value => {
    if (value === last) return;
    const previous = last;
    last = value;
    apply(value, previous);
  };
}

export interface Bar {
  element: HTMLElement;
  /** 0 to 1. */
  set(value: number): void;
}

/** A horizontal bar. Text next to it says the same, so it is decoration. */
export function createBar(className: string): Bar {
  const fill = el('span', 'c-bar__fill');
  const element = el(
    'span',
    { class: `c-bar ${className}`, attrs: { 'aria-hidden': 'true' } },
    fill
  );
  const apply = onChange<number>(value => {
    fill.style.transform = `scaleX(${value})`;
  });
  return {
    element,
    set: value =>
      apply(Math.round(Math.min(Math.max(value, 0), 1) * 1000) / 1000),
  };
}

export function matchesMedia(query: string): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false;
}

/** "Tap" on touch screens, "Click" on all others. */
export function pressWord(): 'Tap' | 'Click' {
  return matchesMedia('(pointer: coarse)') ? 'Tap' : 'Click';
}
