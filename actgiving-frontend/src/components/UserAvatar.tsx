import React, { useEffect, useState } from 'react';

interface UserAvatarProps {
  user?: {
    name?: string | null;
    avatarUrl?: string | null;
    avatar_url?: string | null;
  } | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-16 h-16 sm:w-20 sm:h-20 text-2xl',
};

function getInitials(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].charAt(0).toUpperCase();
  }
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  user,
  size = 'sm',
  className = '',
}) => {
  const src = user?.avatarUrl || user?.avatar_url || '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const sizeClass = SIZE_CLASSES[size];
  const initials = getInitials(user?.name);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={user?.name || 'Foto Profil'}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-blue-600 text-white flex items-center justify-center font-bold shrink-0 select-none ${className}`}
      aria-label={user?.name || 'Avatar'}
    >
      {initials}
    </div>
  );
};
