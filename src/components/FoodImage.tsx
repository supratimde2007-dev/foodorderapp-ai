import { useState } from 'react';
import { Icon } from './Icon';
import type { Category } from '../types';

interface FoodImageProps {
  src: string;
  alt: string;
  category: Category;
  className?: string;
}

const FALLBACK_ICON: Record<Category, string> = {
  thali: 'lunch_dining',
  truck: 'fastfood',
  bowl: 'ramen_dining',
  coffee: 'local_cafe',
};

export function FoodImage({
  src,
  alt,
  category,
  className = 'w-full aspect-[4/3] object-cover',
}: FoodImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`${className} bg-gradient-to-br from-bistro-parchment via-bistro-gold-soft to-light-surface-container flex flex-col items-center justify-center gap-gutter-xs text-light-on-surface-variant px-gutter-md text-center`}
      >
        <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest border border-bistro-gold-border text-light-primary">
          <Icon name={FALLBACK_ICON[category]} className="text-title-lg" />
        </span>
        <span className="text-label-sm text-light-on-surface-variant line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
