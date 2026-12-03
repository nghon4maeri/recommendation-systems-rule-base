// filepath: apps/web/src/components/EventLogSheet.tsx
import type { EventKind, EventLogEntry } from '../types';
import { Sheet } from './Sheet';

const KIND_LABEL: Record<EventKind, string> = {
  add_to_cart: 'add_to_cart',
  remove_from_cart: 'remove',
  recommend: 'recommend',
  checkout: 'checkout',
  customer: 'customer',
};

interface EventLogSheetProps {
  open: boolean;
  onClose: () => void;
  events: EventLogEntry[];
}

export function EventLogSheet({ open, onClose, events }: EventLogSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Event log" meta={`${events.length} events this session`}>
      <p className="mb-4 text-[13px] leading-5 text-ink-2">
        What this page sent to the API and what came back. Cart events go to <code className="font-mono text-xs">POST /cart/add</code>, which
        writes the Redis hash the FP-Growth lookup reads.
      </p>
      {events.length === 0 ? (
        <p className="py-12 text-center text-sm text-ink-3">No events yet</p>
      ) : (
        <ol className="divide-y divide-line">
          {events.map((e) => (
            <li key={e.id} className="grid grid-cols-[64px_96px_1fr] gap-3 py-2.5 text-[13px] leading-5">
              <time className="font-mono text-xs leading-5 text-ink-3 tabular-nums">
                {e.at.toLocaleTimeString('en-GB', { hour12: false })}
              </time>
              <span className="font-mono text-xs leading-5 text-ink">{KIND_LABEL[e.kind]}</span>
              <span className="text-ink-2">
                {e.detail}
                {e.latencyMs !== undefined && (
                  <span className="ml-1 font-mono text-xs text-ink-3 tabular-nums">{Math.round(e.latencyMs)} ms</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
