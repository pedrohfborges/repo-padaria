import React, { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-14 w-14 text-lg',
};

const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);

  const initials = (name || 'EP')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const cleanSrc =
    src && !src.includes('picsum.photos') && !failed ? src : '';

  if (!cleanSrc) {
    return (
      <div
        className={`${sizeMap[size]} rounded-lg bg-orange-50 border border-orange-200/80 text-orange-700 font-display font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
        aria-label={name}
      >
        {initials || 'EP'}
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeMap[size]} rounded-lg object-cover border border-slate-200 bg-white shrink-0 ${className}`}
    />
  );
};

export default Avatar;
