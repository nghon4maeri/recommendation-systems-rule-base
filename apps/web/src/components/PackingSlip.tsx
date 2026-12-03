// filepath: apps/web/src/components/PackingSlip.tsx
// The page's one rich moment: the basket written up like a wholesaler's packing slip,
// with the ranked additions underneath it.
import { AnimatePresence, motion } from 'motion/react';
import {
  Tabs,
  TabsContent,
  TabsContents,
  TabsHighlight,
  TabsHighlightItem,
  TabsList,
  TabsTrigger,
} from '@animate-ui/react/primitives/tabs';
import { SlidingNumber } from '@animate-ui/react/primitives/texts/sliding-number';
import { scale, spring, transition } from '@animate-ui/react/utils/motion';
import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { formatPrice, productFor } from '../lib/catalog';
import type { CartLine, Product, Recommendation, RecommendationSet } from '../types';
import { ProductArt } from './ProductArt';

type TabValue = 'hybrid' | 'together' | 'customer';

const TABS: { value: TabValue; label: string }[] = [
  { value: 'hybrid', label: 'Blended' },
  { value: 'together', label: 'Bought together' },
  { value: 'customer', label: 'For this customer' },
];

const EMPTY_COPY: Record<TabValue, string> = {
  hybrid: 'Add something to the basket to see suggestions',
  together: 'No co-purchase rule fires for these items yet',
  customer: 'The NCF model has no history for this customer',
};

interface PackingSlipProps {
  sessionId: string;
  customerId: string;
  lines: CartLine[];
  recommendations: RecommendationSet | null;
  loading: boolean;
  onAdd: (product: Product) => void;
}

function reason(rec: Recommendation): string {
  if (rec.source === 'fp-growth' || rec.lift !== undefined) {
    // Score is the sum of rule confidences over every basket item that triggers it
    const parts = [`rule score ${rec.score.toFixed(2)}`];
    if (rec.lift !== undefined) parts.push(`lift ${rec.lift.toFixed(1)}×`);
    if (rec.triggeredBy) parts.unshift(`With ${productFor(rec.triggeredBy).name}`);
    return parts.join(' · ');
  }
  if (rec.source === 'ncf') return `Match ${Math.round(rec.score * 100)}% from past orders`;
  return `Blended score ${rec.score.toFixed(2)}`;
}

function RecommendationRow({
  rec,
  rank,
  max,
  inBasket,
  onAdd,
}: {
  rec: Recommendation;
  rank: number;
  max: number;
  inBasket: boolean;
  onAdd: (p: Product) => void;
}) {
  const share = max > 0 ? Math.min(1, rec.score / max) : 0;
  return (
    <li className="grid grid-cols-[20px_44px_1fr_auto] items-center gap-3 py-3">
      <span className="font-mono text-xs text-ink-3 tabular-nums">{String(rank).padStart(2, '0')}</span>
      <ProductArt tight product={rec.product} className="size-11 overflow-hidden rounded-[6px] ring-1 ring-line" />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium text-ink">{rec.product.name}</p>
          {rec.product.code && <span className="stock-tag hidden sm:inline-flex">{rec.product.code}</span>}
        </div>
        <p className="mt-0.5 truncate text-[13px] leading-5 text-ink-2">{reason(rec)}</p>
        <div className="mt-2 h-1 w-full max-w-60 overflow-hidden rounded-full bg-raised" aria-hidden="true">
          <motion.div
            className={`h-full rounded-full ${rank === 1 ? 'bg-accent' : 'bg-ink-3/60'}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: share }}
            transition={spring.progress}
            style={{ originX: 0 }}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden font-mono text-[13px] text-ink-2 tabular-nums sm:inline">{formatPrice(rec.product.price)}</span>
        <motion.button
          type="button"
          onClick={() => onAdd(rec.product)}
          disabled={inBasket}
          whileTap={inBasket ? undefined : { scale: scale.press }}
          transition={spring.press}
          className="btn btn-secondary h-8 px-3 text-[13px] disabled:border-transparent disabled:bg-transparent disabled:text-ink-3"
          aria-label={inBasket ? `${rec.product.name} is in the basket` : `Add ${rec.product.name} to the basket`}
        >
          {inBasket ? <Check className="size-4" strokeWidth={1.5} /> : <Plus className="size-4" strokeWidth={1.5} />}
          {inBasket ? 'In basket' : 'Add'}
        </motion.button>
      </div>
    </li>
  );
}

export function PackingSlip({ sessionId, customerId, lines, recommendations, loading, onAdd }: PackingSlipProps) {
  const [tab, setTab] = useState<TabValue>('hybrid');
  const inBasket = new Set(lines.map((l) => l.product.key));
  const lists: Record<TabValue, Recommendation[]> = {
    hybrid: recommendations?.hybrid ?? [],
    together: recommendations?.boughtTogether ?? [],
    customer: recommendations?.forCustomer ?? [],
  };
  const signature = [loading, ...Object.values(lists).map((l) => l.map((r) => r.product.key).join('|'))].join('/');
  const units = lines.reduce((n, l) => n + l.quantity, 0);
  const total = lines.reduce((n, l) => n + l.quantity * l.product.price, 0);

  return (
    <section
      aria-labelledby="slip-title"
      className="overflow-hidden rounded-panel border border-line bg-card shadow-float"
    >
      {/* Slip header on kraft, like the paper tucked into a parcel */}
      <div className="flex items-center justify-between gap-4 border-b border-dashed border-line-strong bg-kraft/60 px-5 py-3">
        <h2 id="slip-title" className="text-sm font-medium text-ink">Packing slip</h2>
        <p className="font-mono text-xs text-ink-2">
          {sessionId} · customer {customerId}
        </p>
      </div>

      <div className="px-5 pt-4">
        <div className="flex items-baseline justify-between text-[13px] text-ink-2">
          <span>In basket</span>
          <span className="font-mono tabular-nums">
            {units} {units === 1 ? 'unit' : 'units'} · {formatPrice(total)}
          </span>
        </div>
        <ul className="mt-2 divide-y divide-line">
          <AnimatePresence initial={false}>
            {lines.length === 0 && (
              <motion.li
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={transition.fade}
                className="py-3 text-sm text-ink-3"
              >
                Nothing yet
              </motion.li>
            )}
            {lines.map((line) => (
              <motion.li
                key={line.product.key}
                layout="position"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={spring.reflow}
                className="flex items-center gap-3 py-2"
              >
                <ProductArt tight product={line.product} className="size-8 shrink-0 overflow-hidden rounded-[4px] ring-1 ring-line" />
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{line.product.name}</span>
                <span className="font-mono text-[13px] text-ink-2 tabular-nums">
                  {line.quantity} × {formatPrice(line.product.price)}
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="mt-4 border-t border-line">
        <div className="flex items-center justify-between gap-3 overflow-x-auto px-5 pt-4">
          <TabsHighlight className="absolute inset-0 z-0 rounded-[6px] bg-card shadow-raise ring-1 ring-line">
            <TabsList aria-label="Suggestion source" className="inline-flex h-9 items-center rounded-control bg-raised p-1">
              {TABS.map((t) => (
                <TabsHighlightItem key={t.value} value={t.value} className="h-full">
                  <TabsTrigger
                    value={t.value}
                    className="relative z-10 inline-flex h-full items-center gap-2 rounded-[6px] px-3 text-[13px] font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:text-ink data-[state=active]:text-ink"
                  >
                    {t.label}
                    <span className="font-mono text-xs text-ink-3 tabular-nums">{lists[t.value].length}</span>
                  </TabsTrigger>
                </TabsHighlightItem>
              ))}
            </TabsList>
          </TabsHighlight>
        </div>

        {/* Remount when the result set changes so the panes are measured with their rows */}
        <div className="px-5">
        <TabsContents key={signature}>
          {TABS.map((t) => (
            <TabsContent key={t.value} value={t.value} className="outline-none">
              {lists[t.value].length === 0 ? (
                <p className="py-8 text-sm text-ink-3">{loading ? 'Scoring' : EMPTY_COPY[t.value]}</p>
              ) : (
                <ol className="mt-1 divide-y divide-line">
                  {lists[t.value].map((rec, i) => (
                    <RecommendationRow
                      key={`${t.value}-${rec.product.key}`}
                      rec={rec}
                      rank={i + 1}
                      max={lists[t.value][0].score}
                      inBasket={inBasket.has(rec.product.key)}
                      onAdd={onAdd}
                    />
                  ))}
                </ol>
              )}
            </TabsContent>
          ))}
        </TabsContents>
        </div>
      </Tabs>

      <div className="mt-2 flex items-center justify-between gap-3 border-t border-line px-5 py-3 font-mono text-xs text-ink-3">
        <span>
          {recommendations?.origin === 'offline'
            ? 'Offline: exported rules and NCF picks'
            : 'Live: FastAPI gateway'}
        </span>
        <span className="flex items-baseline gap-1 tabular-nums text-ink-2" aria-live="polite">
          Served in
          <SlidingNumber number={Math.max(1, Math.round(recommendations?.latencyMs ?? 0))} />
          ms
        </span>
      </div>
    </section>
  );
}
