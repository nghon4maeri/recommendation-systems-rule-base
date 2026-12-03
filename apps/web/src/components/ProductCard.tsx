// filepath: apps/web/src/components/ProductCard.tsx
import { motion } from 'motion/react';
import { scale, spring } from '@animate-ui/react/utils/motion';
import { Check, Plus } from 'lucide-react';
import { formatCount, formatPrice } from '../lib/catalog';
import type { Product } from '../types';
import { Swatch } from './Swatch';

interface ProductCardProps {
  product: Product;
  quantityInBasket: number;
  onAdd: (product: Product) => void;
}

export function ProductCard({ product, quantityInBasket, onAdd }: ProductCardProps) {
  const inBasket = quantityInBasket > 0;
  return (
    <article className="group flex flex-col overflow-hidden rounded-card border border-line bg-card transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-raise">
      <div className="relative">
        <Swatch swatch={product.swatch} className="aspect-[16/10] w-full" scale={1.5} />
        <span className="stock-tag absolute top-3 left-3">{product.code}</span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[13px] leading-5 text-ink-3">{product.category}</p>
        <h3 className="mt-1 text-[15px] leading-[22px] font-medium text-ink">{product.name}</h3>
        <p className="mt-1 text-[13px] leading-5 text-ink-2">
          In {formatCount(product.orders)} orders
        </p>

        <div className="mt-auto flex items-center justify-between pt-4">
          <span className="font-mono text-[15px] text-ink tabular-nums">{formatPrice(product.price)}</span>
          <motion.button
            type="button"
            onClick={() => onAdd(product)}
            whileTap={{ scale: scale.press }}
            transition={spring.press}
            className="btn btn-secondary h-9"
            aria-label={`Add ${product.name} to the basket`}
          >
            {inBasket ? <Check className="size-4" strokeWidth={1.5} /> : <Plus className="size-4" strokeWidth={1.5} />}
            {inBasket ? `In basket · ${quantityInBasket}` : 'Add'}
          </motion.button>
        </div>
      </div>
    </article>
  );
}
