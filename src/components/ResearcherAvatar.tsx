import React, { useState } from 'react';
import { AXIS_MAP } from '../data/axes';
import { Researcher } from '../types';

interface ResearcherAvatarProps {
  researcher: Researcher;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showAxisRing?: boolean;
}

const SIZE_CLASSES = {
  xs: 'w-6 h-6 text-[9px]',
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-12 h-12 text-xs',
  xl: 'w-16 h-16 text-sm',
};

export const ResearcherAvatar: React.FC<ResearcherAvatarProps> = ({
  researcher,
  size = 'md',
  className = '',
  showAxisRing = true,
}) => {
  const [imgError, setImgError] = useState(false);
  const axis = AXIS_MAP[researcher.primaryAxis];
  const parts = researcher.name.trim().split(/\s+/);
  const initials = (
    parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : parts[0].slice(0, 2)
  ).toUpperCase();

  const ringStyle = showAxisRing
    ? {
        boxShadow: `0 0 0 1.5px ${axis.color}`,
      }
    : undefined;

  if (researcher.photoUrl && !imgError) {
    return (
      <div
        className={`relative rounded-full overflow-hidden shrink-0 bg-slate-200 dark:bg-slate-800 ${SIZE_CLASSES[size]} ${className}`}
        style={ringStyle}
      >
        <img
          src={researcher.photoUrl}
          alt={researcher.name}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover object-top"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 flex items-center justify-center select-none font-mono-code font-bold tracking-tight ${SIZE_CLASSES[size]} ${className}`}
      style={{
        ...ringStyle,
        background: `linear-gradient(135deg, ${axis.color}28 0%, rgba(15, 23, 42, 0.92) 100%)`,
        color: '#F8FAFC',
      }}
      title={researcher.name}
    >
      <span>{initials}</span>
    </div>
  );
};
