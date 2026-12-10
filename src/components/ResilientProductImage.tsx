import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

interface ResilientProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  iconClassName?: string;
}

export function ResilientProductImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackClassName = 'w-full h-full flex items-center justify-center bg-slate-100 text-slate-400',
  iconClassName = 'w-4 h-4 text-slate-400',
}: ResilientProductImageProps) {
  const cleanSrc = typeof src === 'string' ? src.trim() : '';
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [cleanSrc]);

  if (!cleanSrc || failed) {
    return (
      <div className={fallbackClassName} aria-label={alt}>
        <Package className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
