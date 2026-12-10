//apps/web/src/lib/i18n/translator.ts

/**
 * Shows the interface in another language by replacing the text on the page.
 *
 * Every screen is written in English. This module looks at the text the page shows, finds it in a
 * dictionary and puts the translation in its place, then keeps watching so text that appears later
 * (a dialog, a new page, a message after saving) is translated too. Switching back puts the
 * original text back. Text that is not in the dictionary, such as a customer's name or a number,
 * is left exactly as it is.
 *
 * The dictionary has two kinds of entry. A plain entry matches a whole piece of text. An entry with
 * `{0}`, `{1}` … in it matches text with values in the middle, such as "Page {0} of {1}": the values
 * are carried over and translated themselves when they are known words.
 */
export type DictionarySource = Readonly<Record<string, string>>;

interface Pattern {
  readonly expression: RegExp;
  readonly output: string;
  /** Which `{n}` of the entry each bracket of the expression stands for, in order. */
  readonly slots: readonly number[];
}

export interface CompiledDictionary {
  readonly exact: ReadonlyMap<string, string>;
  readonly patterns: readonly Pattern[];
}

const PLACEHOLDER = /\{(\d+)\}/g;

/** Collapses runs of whitespace so text that wraps in the source still matches. */
export function normaliseText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function escapeForExpression(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function compileDictionary(source: DictionarySource): CompiledDictionary {
  const exact = new Map<string, string>();
  const patterns: Pattern[] = [];
  for (const [english, translation] of Object.entries(source)) {
    if (!translation) continue;
    if (/\{\d+\}/.test(english)) {
      const slots: number[] = [];
      let body = '';
      let last = 0;
      for (const match of english.matchAll(PLACEHOLDER)) {
        body += escapeForExpression(english.slice(last, match.index));
        body += '(.+?)';
        slots.push(Number(match[1]));
        last = match.index + match[0].length;
      }
      body += escapeForExpression(english.slice(last));
      patterns.push({ expression: new RegExp(`^${body}$`, 's'), output: translation, slots });
    } else {
      exact.set(normaliseText(english), translation);
    }
  }
  // Longer patterns first, so the most specific one wins.
  patterns.sort((a, b) => b.expression.source.length - a.expression.source.length);
  return { exact, patterns };
}

/** The translation of a piece of text, or undefined when it is not known. */
export function translateText(dictionary: CompiledDictionary, text: string): string | undefined {
  const key = normaliseText(text);
  if (!key) return undefined;
  const direct = dictionary.exact.get(key);
  if (direct !== undefined) return direct;
  for (const pattern of dictionary.patterns) {
    const match = pattern.expression.exec(key);
    if (!match) continue;
    const values = new Map<number, string>();
    pattern.slots.forEach((slot, index) => {
      const captured = match[index + 1] ?? '';
      values.set(slot, dictionary.exact.get(captured) ?? captured);
    });
    return pattern.output.replace(
      PLACEHOLDER,
      (_whole, slot: string) => values.get(Number(slot)) ?? '',
    );
  }
  return undefined;
}

const SKIPPED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'CODE',
  'PRE',
  'TEMPLATE',
]);
const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'] as const;

function skipped(element: Element | null): boolean {
  if (!element) return true;
  if (SKIPPED_TAGS.has(element.tagName)) return true;
  return element.closest('[translate="no"], [contenteditable="true"]') !== null;
}

function leadingSpace(text: string): string {
  return /^\s*/.exec(text)?.[0] ?? '';
}
function trailingSpace(text: string): string {
  return /\s*$/.exec(text)?.[0] ?? '';
}

/**
 * Starts translating `root` and everything added to it later. Returns a function that stops and puts
 * the original text back.
 */
export function startTranslating(
  dictionary: CompiledDictionary,
  root: HTMLElement = document.documentElement,
) {
  const originals = new WeakMap<Text, string>();
  const written = new WeakMap<Text, string>();
  const touchedText = new Set<WeakRef<Text>>();
  const originalAttributes = new WeakMap<Element, Map<string, string>>();
  const writtenAttributes = new WeakMap<Element, Map<string, string>>();
  const touchedElements = new Set<WeakRef<Element>>();

  /** What the text node says in the source language, whether or not it is shown translated now. */
  const logical = (node: Text): string => {
    const shown = written.get(node);
    return shown !== undefined && node.nodeValue === shown
      ? (originals.get(node) ?? '')
      : (node.nodeValue ?? '');
  };

  const put = (node: Text, original: string, text: string) => {
    if (node.nodeValue === text && written.get(node) === text) return;
    if (!originals.has(node) || node.nodeValue !== written.get(node)) originals.set(node, original);
    written.set(node, text);
    node.nodeValue = text;
    touchedText.add(new WeakRef(node));
  };

  const translateElementText = (element: Element) => {
    if (skipped(element)) return;
    const nodes = [...element.childNodes].filter(
      (child): child is Text => child.nodeType === Node.TEXT_NODE,
    );
    if (nodes.length === 0) return;
    const onlyText = element.children.length === 0;

    if (onlyText && nodes.length > 1) {
      const joined = nodes.map(logical).join('');
      const translated = translateText(dictionary, joined);
      if (translated !== undefined) {
        nodes.forEach((node, index) => {
          const original = logical(node);
          if (index === 0)
            put(node, original, `${leadingSpace(joined)}${translated}${trailingSpace(joined)}`);
          else put(node, original, '');
        });
        return;
      }
    }
    for (const node of nodes) {
      const original = logical(node);
      const translated = translateText(dictionary, original);
      if (translated === undefined) {
        if (written.has(node) && node.nodeValue === written.get(node)) {
          // It was translated as part of a group that no longer matches: show the source text again.
          node.nodeValue = original;
          written.delete(node);
        }
        continue;
      }
      put(node, original, `${leadingSpace(original)}${translated}${trailingSpace(original)}`);
    }
  };

  const translateAttributes = (element: Element) => {
    if (skipped(element)) return;
    for (const name of ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (value === null) continue;
      const mine = writtenAttributes.get(element)?.get(name);
      const original =
        mine !== undefined && value === mine ? originalAttributes.get(element)?.get(name) : value;
      if (original === undefined) continue;
      const translated = translateText(dictionary, original);
      if (translated === undefined) continue;
      if (!originalAttributes.has(element)) originalAttributes.set(element, new Map());
      if (!writtenAttributes.has(element)) writtenAttributes.set(element, new Map());
      originalAttributes.get(element)?.set(name, original);
      writtenAttributes.get(element)?.set(name, translated);
      element.setAttribute(name, translated);
      touchedElements.add(new WeakRef(element));
    }
  };

  const translateTree = (start: Node) => {
    if (start.nodeType === Node.TEXT_NODE) {
      if (start.parentElement) translateElementText(start.parentElement);
      return;
    }
    if (start.nodeType !== Node.ELEMENT_NODE) return;
    const element = start as Element;
    translateElementText(element);
    translateAttributes(element);
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      translateElementText(node as Element);
      translateAttributes(node as Element);
    }
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') {
        const node = record.target as Text;
        if (node.nodeValue === written.get(node)) continue;
        if (node.parentElement) translateElementText(node.parentElement);
      } else if (record.type === 'attributes') {
        const element = record.target as Element;
        const name = record.attributeName ?? '';
        if (element.getAttribute(name) === writtenAttributes.get(element)?.get(name)) continue;
        translateAttributes(element);
      } else {
        record.addedNodes.forEach((added) => translateTree(added));
        if (record.target.nodeType === Node.ELEMENT_NODE)
          translateElementText(record.target as Element);
      }
    }
  });

  translateTree(root);
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRIBUTES],
  });

  return () => {
    observer.disconnect();
    for (const reference of touchedText) {
      const node = reference.deref();
      if (node && node.nodeValue === written.get(node))
        node.nodeValue = originals.get(node) ?? node.nodeValue;
    }
    for (const reference of touchedElements) {
      const element = reference.deref();
      if (!element) continue;
      for (const [name, shown] of writtenAttributes.get(element) ?? []) {
        if (element.getAttribute(name) === shown)
          element.setAttribute(name, originalAttributes.get(element)?.get(name) ?? shown);
      }
    }
  };
}
