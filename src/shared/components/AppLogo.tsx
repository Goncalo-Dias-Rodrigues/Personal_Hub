import { useState } from 'react';
import tempoAppIcon from '../../assets/images/tempo_app_icon_1796648358134.png';

interface AppLogoProps {
  size?: number;
  className?: string;
}

export function AppLogo({ size = 28, className = '' }: AppLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <img
        src="/tempo-icon.png"
        alt="Tempo calendar icon"
        width={size}
        height={size}
        className={`rounded-lg object-cover shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <img
      src={tempoAppIcon}
      alt="Tempo calendar icon"
      width={size}
      height={size}
      onError={() => setImgFailed(true)}
      className={`rounded-lg object-cover border border-white/10 shrink-0 select-none ${className}`}
    />
  );
}
