// filepath: apps/web/src/services/api.ts
//
// Client for the FastAPI gateway (apps/api/main.py). Field names follow apps/api/schemas.py.
// When the API is unreachable, recommendations fall back to the real FP-Growth rules and
// NCF picks exported into src/data/catalog.ts, and the response says so (origin: 'offline').

import { CUSTOMERS, OFFLINE_RULES } from '../data/catalog';
import { productFor } from '../lib/catalog';
import type { CartLine, Recommendation, RecommendationSet, ServiceHealth } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const TOP_K = 6;
const DEFAULT_ALPHA = 0.6; // backend default: weight of the cart signal in the hybrid blend

interface ApiRecommendation {
  item_name: string;
  score: number;
  type?: string;
  lift?: number | null;
  triggered_by?: string | null;
}

interface ApiHybridItem {
  item_name: string;
  combined_score: number;
}

async function getJson<T>(path: string, init?: RequestInit, timeoutMs = 2500): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json() as Promise<T>;
}

export async function checkHealth(): Promise<ServiceHealth> {
  try {
    const data = await getJson<{ status: string; redis_connected: boolean; ncf_model_loaded: boolean }>('/health', undefined, 2000);
    return { online: true, redis: data.redis_connected, model: data.ncf_model_loaded };
  } catch {
    return { online: false, redis: false, model: false };
  }
}

export async function addCartItem(sessionId: string, userId: string, line: CartLine): Promise<boolean> {
  try {
    await getJson('/cart/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sessionId,
        user_id: Number(userId),
        item_id: line.product.code || line.product.key,
        item_name: line.product.key, // rule keys are lower-cased descriptions
        price: line.product.price,
        quantity: line.quantity,
      }),
    }, 3000);
    return true;
  } catch {
    return false;
  }
}

function blend(cart: Recommendation[], user: Recommendation[], alpha: number): Recommendation[] {
  const merged = new Map<string, Recommendation>();
  for (const r of cart) merged.set(r.product.key, { ...r, source: 'hybrid', score: r.score * alpha });
  for (const r of user) {
    const prev = merged.get(r.product.key);
    if (prev) prev.score += r.score * (1 - alpha);
    else merged.set(r.product.key, { ...r, source: 'hybrid', score: r.score * (1 - alpha) });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, TOP_K);
}

function offlineRecommendations(userId: string, cart: CartLine[]): Omit<RecommendationSet, 'latencyMs' | 'origin'> {
  const inCart = new Set(cart.map((l) => l.product.key));
  const scores = new Map<string, Recommendation>();

  // Same scoring as HybridRecommenderService.recommend_for_cart: confidences add up across cart items
  for (const line of cart) {
    for (const rule of OFFLINE_RULES[line.product.key] ?? []) {
      if (inCart.has(rule.item)) continue;
      const prev = scores.get(rule.item);
      if (prev) prev.score += rule.confidence;
      else
        scores.set(rule.item, {
          product: productFor(rule.item),
          score: rule.confidence,
          confidence: rule.confidence,
          lift: rule.lift,
          triggeredBy: line.product.key,
          source: 'fp-growth',
        });
    }
  }
  const boughtTogether = [...scores.values()].sort((a, b) => b.score - a.score).slice(0, TOP_K);

  const customer = CUSTOMERS.find((c) => c.id === userId);
  const forCustomer: Recommendation[] = (customer?.picks ?? [])
    .filter((p) => !inCart.has(p.item))
    .slice(0, TOP_K)
    .map((p) => ({ product: productFor(p.item), score: p.score, source: 'ncf' }));

  return { boughtTogether, forCustomer, hybrid: blend(boughtTogether, forCustomer, DEFAULT_ALPHA) };
}

export async function fetchRecommendations(
  sessionId: string,
  userId: string,
  cart: CartLine[],
): Promise<RecommendationSet> {
  const start = performance.now();
  try {
    const [cartRes, userRes, hybridRes] = await Promise.all([
      getJson<{ recommendations: ApiRecommendation[] }>(`/recommend/cart/${encodeURIComponent(sessionId)}?top_k=${TOP_K}`),
      getJson<{ recommendations: ApiRecommendation[] }>(`/recommend/user/${encodeURIComponent(userId)}?top_k=${TOP_K}`),
      getJson<{ recommendations: ApiHybridItem[]; latency_ms: number }>(
        `/recommend/hybrid?user_id=${encodeURIComponent(userId)}&session_id=${encodeURIComponent(sessionId)}&top_k=${TOP_K}&alpha=${DEFAULT_ALPHA}`,
      ),
    ]);

    const boughtTogether: Recommendation[] = cartRes.recommendations.map((r) => ({
      product: productFor(r.item_name),
      score: r.score,
      lift: r.lift ?? undefined,
      triggeredBy: r.triggered_by ?? undefined,
      source: 'fp-growth',
    }));
    const forCustomer: Recommendation[] = userRes.recommendations.map((r) => ({
      product: productFor(r.item_name),
      score: r.score,
      source: 'ncf',
    }));
    const facts = new Map([...boughtTogether, ...forCustomer].map((r) => [r.product.key, r]));
    const hybrid: Recommendation[] = hybridRes.recommendations.map((r) => ({
      ...(facts.get(r.item_name.toLowerCase()) ?? { product: productFor(r.item_name) }),
      score: r.combined_score,
      source: 'hybrid',
    }));

    return { boughtTogether, forCustomer, hybrid, latencyMs: performance.now() - start, origin: 'api' };
  } catch {
    return { ...offlineRecommendations(userId, cart), latencyMs: performance.now() - start, origin: 'offline' };
  }
}
