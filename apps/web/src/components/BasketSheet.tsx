// filepath: apps/web/src/components/BasketSheet.tsx
import { AnimatePresence, motion } from 'motion/react';
import { scale, spring, transition } from '@animate-ui/react/utils/motion';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { formatPrice } from '../lib/catalog';
import type { CartLine } from '../types';
import { Sheet } from './Sheet';
import { ProductArt } from './ProductArt';

interface BasketSheetProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  lines: CartLine[];
  onQuantity: (key: string, quantity: number) => void;
  onClear: () => void;
  onCheckout: () => void;
}

export function BasketSheet({ open, onClose, sessionId, lines, onQuantity, onClear, onCheckout }: BasketSheetProps) {
  const total = lines.reduce((n, l) => n + l.quantity * l.product.price, 0);
  const units = lines.reduce((n, l) => n + l.quantity, 0);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Basket"
      meta={`${sessionId} · cart TTL 3600 s`}
      footer={
        <div className="space-y-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-ink-2">Subtotal, {units} {units === 1 ? 'unit' : 'units'}</span>
            <span className="font-mono text-[17px] text-ink tabular-nums">{formatPrice(total)}</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClear} disabled={lines.length === 0} className="btn btn-secondary btn-lg disabled:opacity-50">
              Clear
            </button>
            <motion.button
              type="button"
              onClick={onCheckout}
              disabled={lines.length === 0}
              whileTap={lines.length ? { scale: scale.press } : undefined}
              transition={spring.press}
              className="btn btn-primary btn-lg flex-1 disabled:opacity-50"
            >
              Place order
            </motion.button>
          </div>
        </div>
      }
    >
      {lines.length === 0 ? (
        <p className="py-12 text-center text-sm text-ink-3">The basket is empty</p>
      ) : (
        <ul className="divide-y divide-line">
          <AnimatePresence initial={false}>
            {lines.map((line) => (
              <motion.li
                key={line.product.key}
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: transition.popOut }}
                transition={spring.reflow}
                className="flex items-center gap-3 py-3"
              >
                <ProductArt tight product={line.product} className="size-12 shrink-0 overflow-hidden rounded-[6px] ring-1 ring-line" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{line.product.name}</p>
                  <div className="mt-1 flex items-center gap-2">
                    {line.product.code && <span className="stock-tag">{line.product.code}</span>}
                    <span className="font-mono text-xs text-ink-2 tabular-nums">{formatPrice(line.product.price)}</span>
                  </div>
                </div>
                <div className="flex items-center rounded-control border border-line-strong">
                  <button
                    type="button"
                    onClick={() => onQuantity(line.product.key, line.quantity - 1)}
                    className="flex size-8 items-center justify-center text-ink-2 hover:text-ink"
                    aria-label={line.quantity === 1 ? `Remove ${line.product.name}` : `One fewer ${line.product.name}`}
                  >
                    {line.quantity === 1 ? <Trash2 className="size-4" strokeWidth={1.5} /> : <Minus className="size-4" strokeWidth={1.5} />}
                  </button>
                  <span className="w-6 text-center font-mono text-[13px] tabular-nums" aria-live="polite">{line.quantity}</span>
                  <button
                    type="button"
                    onClick={() => onQuantity(line.product.key, line.quantity + 1)}
                    className="flex size-8 items-center justify-center text-ink-2 hover:text-ink"
                    aria-label={`One more ${line.product.name}`}
                  >
                    <Plus className="size-4" strokeWidth={1.5} />
                  </button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Sheet>
  );
}
