// filepath: apps/web/src/App.tsx
import { AnimatePresence, motion } from 'motion/react';
import { ReducedMotionConfig, spring, transition } from '@animate-ui/react/utils/motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BasketSheet } from './components/BasketSheet';
import { EventLogSheet } from './components/EventLogSheet';
import { Header } from './components/Header';
import { PackingSlip } from './components/PackingSlip';
import { ProductCard } from './components/ProductCard';
import { CUSTOMERS, DATASET } from './data/catalog';
import { CATALOG_PRODUCTS, CATEGORIES, formatCount, productFor } from './lib/catalog';
import { addCartItem, checkHealth, fetchRecommendations } from './services/api';
import type { CartLine, EventKind, EventLogEntry, Product, RecommendationSet, ServiceHealth } from './types';

const newSessionId = () => `sess_${Math.random().toString(36).slice(2, 8)}`;

export function App() {
  const [sessionId, setSessionId] = useState(newSessionId);
  const [customerId, setCustomerId] = useState(CUSTOMERS[0].id);
  const [lines, setLines] = useState<CartLine[]>(() => [{ product: productFor('lunch bag red retrospot'), quantity: 1 }]);

  const [recs, setRecs] = useState<RecommendationSet | null>(null);
  const [loading, setLoading] = useState(false);
  const [health, setHealth] = useState<ServiceHealth | null>(null);
  const [events, setEvents] = useState<EventLogEntry[]>([]);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [basketOpen, setBasketOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const log = useCallback((kind: EventKind, detail: string, latencyMs?: number) => {
    setEvents((prev) => [{ id: crypto.randomUUID(), at: new Date(), kind, detail, latencyMs }, ...prev].slice(0, 100));
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    checkHealth().then(setHealth);
  }, []);

  // Keep the API's Redis cart in step with this page. The API has no remove endpoint, so
  // removals start a fresh session and replay the remaining lines into it.
  const syncLines = useCallback(
    async (sid: string, toSync: CartLine[]) => {
      const results = await Promise.all(toSync.map((l) => addCartItem(sid, customerId, l)));
      return results.every(Boolean);
    },
    [customerId],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    const result = await fetchRecommendations(sessionId, customerId, lines);
    setRecs(result);
    setLoading(false);
    log('recommend', `${result.hybrid.length} blended, ${result.boughtTogether.length} rules, ${result.forCustomer.length} NCF (${result.origin})`, result.latencyMs);
  }, [sessionId, customerId, lines, log]);

  const firstSync = useRef(false);
  useEffect(() => {
    if (firstSync.current) return;
    firstSync.current = true;
    syncLines(sessionId, lines).then(() => refresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendingRefresh = useRef(false);
  useEffect(() => {
    if (!pendingRefresh.current) return;
    pendingRefresh.current = false;
    refresh();
  }, [lines, sessionId, customerId, refresh]);

  const addProduct = async (product: Product) => {
    const existing = lines.find((l) => l.product.key === product.key);
    const line = { product, quantity: (existing?.quantity ?? 0) + 1 };
    const next = existing ? lines.map((l) => (l.product.key === product.key ? line : l)) : [...lines, line];
    const start = performance.now();
    const ok = await addCartItem(sessionId, customerId, line);
    log('add_to_cart', `${product.code || product.key} × ${line.quantity}${ok ? '' : ' (kept locally, API offline)'}`, performance.now() - start);
    pendingRefresh.current = true;
    setLines(next);
    notify(`Added ${product.name}`);
  };

  const setQuantity = async (key: string, quantity: number) => {
    const target = lines.find((l) => l.product.key === key);
    if (!target) return;
    if (quantity > target.quantity) {
      await addProduct(target.product);
      return;
    }
    const next = quantity <= 0 ? lines.filter((l) => l.product.key !== key) : lines.map((l) => (l.product.key === key ? { ...l, quantity } : l));
    const sid = newSessionId();
    await syncLines(sid, next);
    log('remove_from_cart', `${target.product.code || key} → ${Math.max(0, quantity)}, session ${sid}`);
    pendingRefresh.current = true;
    setSessionId(sid);
    setLines(next);
  };

  const clearBasket = () => {
    const sid = newSessionId();
    log('remove_from_cart', `Basket cleared, session ${sid}`);
    pendingRefresh.current = true;
    setSessionId(sid);
    setLines([]);
  };

  const checkout = () => {
    const units = lines.reduce((n, l) => n + l.quantity, 0);
    log('checkout', `${units} units, ${lines.length} lines (demo order, not sent to Kafka)`);
    clearBasket();
    setBasketOpen(false);
    notify('Order placed');
  };

  const changeCustomer = async (id: string) => {
    const sid = newSessionId();
    log('customer', `Switched to customer ${id}`);
    await Promise.all(lines.map((l) => addCartItem(sid, id, l)));
    pendingRefresh.current = true;
    setSessionId(sid);
    setCustomerId(id);
  };

  const quantities = useMemo(() => new Map(lines.map((l) => [l.product.key, l.quantity])), [lines]);
  const units = lines.reduce((n, l) => n + l.quantity, 0);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CATALOG_PRODUCTS.filter(
      (p) =>
        (category === 'All' || p.category === category) &&
        (!q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)),
    );
  }, [search, category]);

  return (
    <ReducedMotionConfig>
      <div id="top" className="min-h-screen">
        <Header
          customerId={customerId}
          onCustomerChange={changeCustomer}
          search={search}
          onSearchChange={setSearch}
          basketCount={units}
          onOpenBasket={() => setBasketOpen(true)}
          onOpenLog={() => setLogOpen(true)}
          health={health}
        />

        <main className="mx-auto max-w-[1440px] px-6 lg:px-8">
          {/* Hero: copy on the left, the live packing slip as the product view */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={transition.reveal}
            className="grid items-center gap-12 py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-20"
          >
            <div className="max-w-xl">
              <h1 className="text-[40px] leading-[1.06] font-medium tracking-[-0.02em] text-ink lg:text-[56px] lg:tracking-[-0.03em]">
                What goes in the basket next
              </h1>
              <p className="mt-6 text-lg leading-[30px] text-ink-2">
                Rules mined with FP-Growth from {formatCount(DATASET.invoices)} invoices of a UK giftware wholesaler, blended with an NCF
                model of each customer&apos;s past orders. Add a product and the slip re-ranks.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#catalogue" className="btn btn-primary btn-lg">Browse the catalogue</a>
                <button type="button" onClick={() => setLogOpen(true)} className="btn btn-secondary btn-lg">
                  Event log
                </button>
              </div>
              <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-6">
                {[
                  ['Order lines', DATASET.lines],
                  ['Customers', DATASET.customers],
                  ['Items with rules', DATASET.ruleItems],
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <dt className="text-[13px] leading-5 text-ink-3">{label}</dt>
                    <dd className="mt-1 font-mono text-[17px] text-ink tabular-nums">{formatCount(value as number)}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <PackingSlip
              sessionId={sessionId}
              customerId={customerId}
              lines={lines}
              recommendations={recs}
              loading={loading}
              onAdd={addProduct}
            />
          </motion.section>

          <section id="catalogue" aria-labelledby="catalogue-title" className="scroll-mt-20 border-t border-line py-12">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="catalogue-title" className="text-[28px] leading-[1.15] font-medium text-ink">Catalogue</h2>
                <p className="mt-1 text-sm text-ink-2">
                  {visible.length} of {CATALOG_PRODUCTS.length} best sellers from the dataset, priced at their median invoice price
                </p>
              </div>
              <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-1 rounded-control bg-raised p-1">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    aria-pressed={category === c}
                    className={`relative h-8 rounded-[6px] px-3 text-[13px] font-medium transition-colors duration-150 ${
                      category === c ? 'text-ink' : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    {category === c && (
                      <motion.span
                        layoutId="category-highlight"
                        transition={spring.selection}
                        className="absolute inset-0 rounded-[6px] bg-card shadow-raise ring-1 ring-line"
                      />
                    )}
                    <span className="relative">{c}</span>
                  </button>
                ))}
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="py-16 text-center text-sm text-ink-3">Nothing matches “{search}”</p>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map((p) => (
                  <ProductCard key={p.key} product={p} quantityInBasket={quantities.get(p.key) ?? 0} onAdd={addProduct} />
                ))}
              </div>
            )}
          </section>
        </main>

        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-6 py-8 text-[13px] text-ink-3 sm:flex-row sm:justify-between lg:px-8">
            <span>Hybrid RS · data: UCI Online Retail, Dec 2010 to Dec 2011</span>
            <span className="font-mono text-xs">FastAPI · Redis · Kafka · FP-Growth · PyTorch NCF</span>
          </div>
        </footer>

        <BasketSheet
          open={basketOpen}
          onClose={() => setBasketOpen(false)}
          sessionId={sessionId}
          lines={lines}
          onQuantity={setQuantity}
          onClear={clearBasket}
          onCheckout={checkout}
        />
        <EventLogSheet open={logOpen} onClose={() => setLogOpen(false)} events={events} />

        <div className="pointer-events-none fixed right-6 bottom-6 z-40" aria-live="polite">
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0, transition: spring.toast }}
                exit={{ opacity: 0, transition: transition.dismiss }}
                className="rounded-control bg-ink px-4 py-3 text-sm text-card shadow-float"
              >
                {toast}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </ReducedMotionConfig>
  );
}

export default App;
