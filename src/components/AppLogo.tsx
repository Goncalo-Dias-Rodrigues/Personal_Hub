import { useState } from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
}

export function AppLogo({ size = 28, className = '' }: AppLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <img
        src="/tempo-icon.svg"
        alt="Tempo calendar icon"
        width={size}
        height={size}
        className={`rounded-lg shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <img
      src="/src/assets/images/tempo_app_icon_1796648358134.jpg"
      alt="Tempo calendar icon"
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`rounded-lg object-cover border border-white/10 shrink-0 select-none ${className}`}
    />
  );
}
