// filepath: apps/web/src/components/Header.tsx
import { motion } from 'motion/react';
import { scale, spring } from '@animate-ui/react/utils/motion';
import { ListTree, Search, ShoppingBasket } from 'lucide-react';
import { CUSTOMERS } from '../data/catalog';
import type { ServiceHealth } from '../types';

interface HeaderProps {
  customerId: string;
  onCustomerChange: (id: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  basketCount: number;
  onOpenBasket: () => void;
  onOpenLog: () => void;
  health: ServiceHealth | null;
}

function ServiceStatus({ health }: { health: ServiceHealth | null }) {
  if (!health) return <span className="font-mono text-xs text-ink-3">Checking API</span>;
  const label = health.online
    ? `API online${health.redis ? ' · Redis' : ''}${health.model ? ' · NCF' : ''}`
    : 'API offline · local rules';
  return (
    <span className="flex items-center gap-2 font-mono text-xs text-ink-2" title={label}>
      <span
        className={`size-2 rounded-full ${health.online ? 'bg-positive' : 'bg-ink-3'}`}
        aria-hidden="true"
      />
      <span className="hidden lg:inline">{label}</span>
      <span className="sr-only lg:hidden">{label}</span>
    </span>
  );
}

export function Header({
  customerId,
  onCustomerChange,
  search,
  onSearchChange,
  basketCount,
  onOpenBasket,
  onOpenLog,
  health,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-page/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <a href="#top" className="flex shrink-0 items-center gap-2 text-[17px] font-semibold text-ink">
          <img src="/favicon.svg" alt="" className="size-6" />
          <span className="hidden sm:inline">Hybrid RS</span>
          <span className="sr-only sm:hidden">Hybrid RS</span>
        </a>

        <label className="relative ml-4 hidden max-w-md flex-1 md:block">
          <span className="sr-only">Search the catalogue</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.5} />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search"
            className="h-9 w-full rounded-control border border-line-strong bg-card pr-3 pl-9 text-sm text-ink placeholder:text-ink-3 focus:border-ink-3 focus:outline-none"
          />
        </label>

        <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
          <ServiceStatus health={health} />

          <label className="flex min-w-0 items-center gap-2 text-sm text-ink-2 sm:ml-2">
            <span className="hidden xl:inline">Customer</span>
            <span className="sr-only xl:hidden">Customer</span>
            <select
              value={customerId}
              onChange={(e) => onCustomerChange(e.target.value)}
              className="h-9 w-24 rounded-control border border-line-strong bg-card px-2 font-mono text-[13px] text-ink focus:border-ink-3 focus:outline-none sm:w-auto"
            >
              {CUSTOMERS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.orders} orders
                </option>
              ))}
            </select>
          </label>

          <button type="button" onClick={onOpenLog} className="btn btn-ghost px-2 sm:px-4" aria-label="Open event log">
            <ListTree className="size-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">Event log</span>
          </button>

          <motion.button
            type="button"
            onClick={onOpenBasket}
            whileTap={{ scale: scale.press }}
            transition={spring.press}
            className="btn btn-secondary px-3 sm:px-4"
            aria-label={`Open basket, ${basketCount} items`}
          >
            <ShoppingBasket className="size-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">Basket</span>
            <span className="min-w-5 rounded-[4px] bg-ink px-1.5 font-mono text-xs leading-5 text-card tabular-nums">
              {basketCount}
            </span>
          </motion.button>
        </div>
      </div>
    </header>
  );
}
