// filepath: apps/web/src/components/Sheet.tsx
// Hand-built edge sheet animated with Animate UI's tokens: slides in on transition.sheet,
// leaves at once on transition.dismiss, overlay fades on transition.overlay.
import { AnimatePresence, motion } from 'motion/react';
import { transition, useShouldReduceMotion } from '@animate-ui/react/utils/motion';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  meta?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function Sheet({ open, onClose, title, meta, footer, children }: SheetProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const reduce = useShouldReduceMotion();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-ink/25"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: transition.overlay }}
            exit={{ opacity: 0, transition: transition.dismiss }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col border-l border-line bg-card shadow-float"
            initial={reduce ? { opacity: 0 } : { x: '100%' }}
            animate={reduce ? { opacity: 1, transition: transition.fade } : { x: 0, transition: transition.sheet }}
            exit={reduce ? { opacity: 0, transition: transition.fade } : { x: '100%', transition: transition.dismiss }}
          >
            <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-6">
              <div>
                <h2 id={titleId} className="text-[15px] font-medium text-ink">{title}</h2>
                {meta && <p className="font-mono text-xs text-ink-3">{meta}</p>}
              </div>
              <button ref={closeRef} type="button" onClick={onClose} className="btn btn-ghost size-9 px-0" aria-label="Close">
                <X className="size-4" strokeWidth={1.5} />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
            {footer && <footer className="border-t border-line px-6 py-4">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
