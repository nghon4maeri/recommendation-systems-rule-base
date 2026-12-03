// filepath: apps/web/src/types/index.ts

export type SwatchPattern =
  | 'dots'
  | 'crosses'
  | 'stars'
  | 'checks'
  | 'flowers'
  | 'leaves'
  | 'stripes'
  | 'bunting'
  | 'hearts'
  | 'plain';

export interface Swatch {
  pattern: SwatchPattern;
  ink: string;
  ground: string;
}

/** Facts about one product, taken from data/online_retail.csv. */
export interface ItemFacts {
  code: string;
  name: string;
  price: number;
  orders: number;
}

export interface CatalogEntry {
  /** Lower-cased dataset description: the key used by FP-Growth rules and the NCF model. */
  key: string;
  category: string;
  swatch: Swatch;
}

export interface Product extends ItemFacts {
  key: string;
  category: string;
  swatch: Swatch;
}

export interface OfflineRule {
  item: string;
  confidence: number;
  lift: number;
}

export interface CustomerProfile {
  id: string;
  country: string;
  orders: number;
  picks: { item: string; score: number }[];
}

export interface CartLine {
  product: Product;
  quantity: number;
}

export type RecommendationSource = 'fp-growth' | 'ncf' | 'hybrid';

export interface Recommendation {
  product: Product;
  score: number;
  source: RecommendationSource;
  confidence?: number;
  lift?: number;
  triggeredBy?: string;
}

export interface RecommendationSet {
  boughtTogether: Recommendation[];
  forCustomer: Recommendation[];
  hybrid: Recommendation[];
  latencyMs: number;
  origin: 'api' | 'offline';
}

export interface ServiceHealth {
  online: boolean;
  redis: boolean;
  model: boolean;
}

export type EventKind = 'add_to_cart' | 'remove_from_cart' | 'recommend' | 'checkout' | 'customer';

export interface EventLogEntry {
  id: string;
  at: Date;
  kind: EventKind;
  detail: string;
  latencyMs?: number;
}
