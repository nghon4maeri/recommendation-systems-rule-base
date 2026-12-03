// filepath: apps/web/src/lib/catalog.ts
import { CATALOG, ITEMS } from '../data/catalog';
import type { Product, Swatch } from '../types';

const RED = '#c8372d';
const PINK = '#d9718a';
const KRAFT = '#efe6d6';

/** Picks a print for items outside the demo catalog from words in their description. */
function guessSwatch(key: string): Swatch {
  const has = (...words: string[]) => words.some((w) => key.includes(w));
  if (has('retrospot', 'strawberry')) return { pattern: 'dots', ink: RED, ground: '#f6efe6' };
  if (has('polkadot', 'spot')) return { pattern: 'dots', ink: PINK, ground: '#f7eef0' };
  if (has('skull', 'baroque')) return { pattern: 'crosses', ink: '#efe9de', ground: '#262421' };
  if (has('spaceboy', 'space')) return { pattern: 'stars', ink: '#f1d48a', ground: '#24324d' };
  if (has('paisley', 'suki', 'rose', 'floral')) return { pattern: 'flowers', ink: '#b5523b', ground: '#f4ead9' };
  if (has('leaf', 'woodland', 'apple')) return { pattern: 'leaves', ink: '#5c7a45', ground: '#eef0e4' };
  if (has('heart')) return { pattern: 'hearts', ink: '#b3322a', ground: '#fbf8f3' };
  if (has('bunting', 'christmas', 'paper chain')) return { pattern: 'bunting', ink: RED, ground: '#f4efe6' };
  if (has('regency', 'teacup', 'cakestand')) return { pattern: 'stripes', ink: '#b88a9b', ground: '#f6eff0' };
  if (has('cars', 'blue')) return { pattern: 'checks', ink: '#3c6aa6', ground: '#e8eef5' };
  return { pattern: 'plain', ink: '#a08c70', ground: KRAFT };
}

function titleCase(key: string): string {
  return key
    .replace(/\./g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i > 0 && ['of', 'and', 'the', 'a'].includes(w) ? w : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

const byKey = new Map<string, Product>();

for (const entry of CATALOG) {
  const facts = ITEMS[entry.key];
  byKey.set(entry.key, {
    key: entry.key,
    category: entry.category,
    swatch: entry.swatch,
    code: facts?.code ?? '',
    name: facts?.name ?? titleCase(entry.key),
    price: facts?.price ?? 0,
    orders: facts?.orders ?? 0,
  });
}

export const CATALOG_PRODUCTS: Product[] = CATALOG.map((c) => byKey.get(c.key)!);

export const CATEGORIES = ['All', ...Array.from(new Set(CATALOG.map((c) => c.category)))];

/** Resolves any item key (from the API or offline data) to a displayable product. */
export function productFor(rawKey: string): Product {
  const key = rawKey.trim().toLowerCase();
  const known = byKey.get(key);
  if (known) return known;

  const facts = ITEMS[key];
  const product: Product = {
    key,
    category: 'Catalogue',
    swatch: guessSwatch(key),
    code: facts?.code ?? '',
    name: facts?.name ?? titleCase(key),
    price: facts?.price ?? 0,
    orders: facts?.orders ?? 0,
  };
  byKey.set(key, product);
  return product;
}

export const formatPrice = (value: number) =>
  value > 0 ? `£${value.toFixed(2)}` : '—';

export const formatCount = (value: number) => value.toLocaleString('en-GB');
