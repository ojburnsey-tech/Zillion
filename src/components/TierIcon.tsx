import { TIERS, type TierId } from '../lib/tiers';
import tierSprites from '../assets/tier-sprites.webp';

export function TierIcon({ tier, className = '' }: { tier: TierId; className?: string }) {
  const index = TIERS.findIndex((item) => item.id === tier);
  return (
    <span
      aria-hidden="true"
      className={`tier-icon ${className}`}
      style={{
        backgroundImage: `url("${tierSprites}")`,
        backgroundPosition: `${(index % 3) * 50}% ${index < 3 ? 0 : 100}%`,
      }}
    />
  );
}
