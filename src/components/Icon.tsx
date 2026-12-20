import type { CSSProperties } from 'react';

interface IconProps {
  name: string;
  filled?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function Icon({ name, filled = false, className = '', style }: IconProps) {
  return (
    <span
      className={`material-symbols-outlined ${filled ? 'material-symbols-filled' : ''} ${className}`}
      aria-hidden="true"
      style={style}
    >
      {name}
    </span>
  );
}
