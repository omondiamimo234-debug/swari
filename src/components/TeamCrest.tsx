import React, { useState } from 'react';

interface TeamCrestProps {
  name: string;
  logo?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const TeamCrest: React.FC<TeamCrestProps> = ({ name, logo, size = 'sm' }) => {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'lg'
      ? 'w-10 h-10 text-xs'
      : size === 'md'
      ? 'w-7 h-7 text-[10px]'
      : 'w-5 h-5 text-[9px]';

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={`${name} crest`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} object-contain shrink-0 rounded-sm`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold font-mono inline-flex items-center justify-center shrink-0`}
    >
      {initials || 'SB'}
    </span>
  );
};
