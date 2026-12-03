import React, { useState, useEffect } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeMap = {
  sm: 'h-8 w-8 text-xs rounded-lg',
  md: 'h-10 w-10 text-sm rounded-lg',
  lg: 'h-12 w-12 text-base rounded-xl',
};

const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initials = (name || 'EP')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  // Fallback for missing or legacy external placeholder URLs
  const isUnreliableExternal = !src || src.includes('picsum.photos');

  if (failed || isUnreliableExternal) {
    return (
      <div
        className={`${sizeMap[size]} bg-orange-50 border border-orange-200/70 text-orange-700 font-display font-semibold flex items-center justify-center flex-shrink-0 select-none ${className}`}
        aria-label={name}
      >
        {initials || 'EP'}
      </div>
    );
  }

  return (
    <div
      className={`${sizeMap[size]} bg-slate-100 border border-slate-200/80 overflow-hidden flex-shrink-0 ${className}`}
    >
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
};

export default Avatar;
