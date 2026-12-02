import type { Horse } from '../config/horses';

/** The jockey's head: an emoji, or a drawn caganer / gingerbread face. */
export function JockeyHead({ horse, size = 24 }: { horse: Horse; size?: number }) {
  if (horse.head === 'emoji') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <text x="12" y="13" textAnchor="middle" dominantBaseline="central" fontSize="19">{horse.emoji}</text>
      </svg>
    );
  }
  if (horse.head === 'caganer') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="14" r="8" fill="#f1c27d" />
        <path d="M4.5 11 Q6 3 15 3.5 Q20 4 21 9 Q14 8 4.5 11Z" fill="#c8323b" />
        <circle cx="21" cy="9.5" r="1.6" fill="#c8323b" />
        <circle cx="9.5" cy="14" r="1" fill="#2b1d14" /><circle cx="14.5" cy="14" r="1" fill="#2b1d14" />
        <path d="M9 17.5 Q12 20 15 17.5" stroke="#2b1d14" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="9.5" fill="#b5651d" />
      <circle cx="8.8" cy="10" r="1.3" fill="#fbf6ec" /><circle cx="15.2" cy="10" r="1.3" fill="#fbf6ec" />
      <path d="M7.5 14 Q12 18.5 16.5 14" stroke="#fbf6ec" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="12" cy="5.2" r="0.9" fill="#e5484d" />
    </svg>
  );
}

/**
 * A galloping horse seen from the side, facing right. `phase` drives the legs and the bob;
 * the caller advances it faster when the horse runs faster.
 */
export function HorseFigure({ horse, phase = 0, width = 150, number }: { horse: Horse; phase?: number; width?: number; number?: number }) {
  const leg = (x: number, off: number) => {
    const a = Math.sin(phase + off) * 32;
    return <line x1={x} y1={56} x2={x} y2={84} stroke={horse.coat} strokeWidth={5.5} strokeLinecap="round" transform={`rotate(${a} ${x} 56)`} />;
  };
  const bob = Math.sin(phase * 2) * 2.2;
  return (
    <svg width={width || undefined} height={width ? width * 0.78 : undefined} viewBox="0 0 130 100" aria-label={`Caballo de ${horse.name}`} role="img"
      style={{ overflow: 'visible', ...(width ? {} : { height: '100%', width: 'auto' }) }}>
      <g transform={`translate(0 ${bob})`}>
        {leg(38, Math.PI)}{leg(78, 0.4)}
        <path d="M26 46 Q8 48 6 66" stroke={horse.coat} strokeWidth={6} fill="none" strokeLinecap="round" />
        <ellipse cx="57" cy="48" rx="33" ry="15" fill={horse.coat} />
        <path d="M80 42 L96 18 L106 22 L88 52 Z" fill={horse.coat} />
        <ellipse cx="106" cy="24" rx="13" ry="7" fill={horse.coat} transform="rotate(22 106 24)" />
        <path d="M95 16 L98 7 L101 17 Z" fill={horse.coat} />
        <path d="M84 40 L95 17" stroke="#1a120c" strokeWidth={4} strokeLinecap="round" opacity={0.55} />
        <circle cx="108" cy="22" r="1.4" fill="#120c08" />
        {leg(44, 0)}{leg(84, Math.PI + 0.4)}
        <rect x="44" y="37" width="24" height="15" rx="3" fill={horse.silk} />
        {number !== undefined && <text x="56" y="48" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{number}</text>}
        <path d="M50 36 L54 20 L66 20 L64 36 Z" fill={horse.silk} />
        <line x1="62" y1="24" x2="84" y2="30" stroke={horse.silk} strokeWidth={4} strokeLinecap="round" />
        <g transform="translate(42 -15)"><JockeyHead horse={horse} size={36} /></g>
      </g>
    </svg>
  );
}
