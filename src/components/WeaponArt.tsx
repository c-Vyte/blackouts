import type { CSSProperties } from 'react';

interface WeaponSilhouetteProps {
  weaponId: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Custom silver tactical weapon silhouettes mapped by weapon ID/archetype.
 */
export function WeaponSilhouette({ weaponId, className = 'w-full h-full', style }: WeaponSilhouetteProps) {
  const id = weaponId.toLowerCase();

  // Sniper / Anti-materiel rifles
  if (id === 'sniper' || id === 'vks') {
    return (
      <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
        {/* Barrel & suppressor/muzzle brake */}
        <path d="M138 35 H242 V39 H138 Z" fill="currentColor" opacity="0.92" />
        <rect x="236" y="33" width="14" height="8" rx="1" fill="currentColor" />
        {/* Long scope */}
        <path d="M98 20 H152 V27 H98 Z" fill="currentColor" />
        <rect x="90" y="18.5" width="12" height="10" rx="1" fill="currentColor" opacity="0.85" />
        <rect x="148" y="18" width="16" height="11" rx="1" fill="currentColor" opacity="0.85" />
        <rect x="108" y="27" width="4" height="6" fill="currentColor" opacity="0.7" />
        <rect x="136" y="27" width="4" height="6" fill="currentColor" opacity="0.7" />
        {/* Receiver & chassis */}
        <path d="M68 33 H146 V46 H82 L70 50 H42 L20 55 V38 L44 37 L68 33 Z" fill="currentColor" />
        {/* Grip & magazine */}
        <path d="M84 46 L78 65 H88 L93 46 Z" fill="currentColor" opacity="0.9" />
        <path d="M108 46 L112 63 H130 L128 46 Z" fill="currentColor" opacity="0.85" />
        {/* Bipod */}
        <path d="M174 39 L186 58 M174 39 L166 58" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.75" />
      </svg>
    );
  }

  // Marksman rifles (DMR, SKS, Tabuk)
  if (id === 'dmr' || id === 'sks' || id === 'tabuk') {
    return (
      <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
        <path d="M148 34 H238 V38 H148 Z" fill="currentColor" />
        <rect x="234" y="33" width="10" height="6" rx="1" fill="currentColor" opacity="0.85" />
        {/* Medium optic */}
        <rect x="102" y="21" width="42" height="7" rx="1.5" fill="currentColor" />
        <rect x="112" y="28" width="20" height="4" fill="currentColor" opacity="0.7" />
        {/* Receiver & handguard */}
        <path d="M72 32 H178 V43 H82 L68 47 H24 L18 56 V40 L48 36 L72 32 Z" fill="currentColor" />
        {/* Grip & mag */}
        <path d="M86 43 L80 62 H90 L95 43 Z" fill="currentColor" />
        <path d="M118 43 L122 59 H136 L133 43 Z" fill="currentColor" opacity="0.85" />
      </svg>
    );
  }

  // LMG
  if (id === 'lmg') {
    return (
      <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
        <path d="M168 33 H236 V38 H168 Z" fill="currentColor" />
        <rect x="116" y="21" width="38" height="6" rx="1" fill="currentColor" opacity="0.8" />
        {/* Heavy receiver + shroud */}
        <path d="M68 30 H182 V46 H68 Z" fill="currentColor" />
        {/* Stock */}
        <path d="M22 36 H68 V48 L22 54 Z" fill="currentColor" opacity="0.9" />
        {/* Box drum magazine */}
        <rect x="108" y="46" width="34" height="22" rx="2" fill="currentColor" opacity="0.92" />
        {/* Grip */}
        <path d="M82 46 L76 64 H87 L92 46 Z" fill="currentColor" />
        {/* Bipod */}
        <path d="M180 44 L192 64 M180 44 L170 64" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.75" />
      </svg>
    );
  }

  // Shotgun
  if (id === 'shotgun') {
    return (
      <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
        {/* Barrel + underbarrel tube */}
        <path d="M128 31 H238 V36 H128 Z" fill="currentColor" />
        <path d="M132 38 H222 V43 H132 Z" fill="currentColor" opacity="0.85" />
        {/* Pump grip */}
        <rect x="148" y="37" width="44" height="8" rx="1.5" fill="currentColor" />
        {/* Receiver & stock */}
        <path d="M76 31 H134 V45 H76 L30 56 L22 44 L76 31 Z" fill="currentColor" />
        <path d="M82 45 L76 61 H86 L92 45 Z" fill="currentColor" opacity="0.9" />
      </svg>
    );
  }

  // SMGs / PDWs
  if (id === 'smg' || id === 'pp2000' || id === 'honeybadger') {
    return (
      <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
        {/* Compact barrel / integrated suppressor */}
        <path d="M156 32 H218 V41 H156 Z" fill="currentColor" opacity="0.92" />
        {/* Reflex dot */}
        <rect x="106" y="21" width="22" height="7" rx="1" fill="currentColor" opacity="0.85" />
        <rect x="112" y="28" width="10" height="3" fill="currentColor" opacity="0.7" />
        {/* Receiver & compact rail */}
        <path d="M68 30 H164 V45 H68 Z" fill="currentColor" />
        {/* Folding wire/compact stock */}
        <path d="M36 33 H68 V37 H38 V49 H68" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" />
        {/* Pistol grip + stick mag */}
        <path d="M84 45 L79 64 H89 L94 45 Z" fill="currentColor" />
        <path d="M116 45 L122 69 H132 L126 45 Z" fill="currentColor" opacity="0.9" />
        <path d="M144 45 L146 57 H152 L151 45 Z" fill="currentColor" opacity="0.8" />
      </svg>
    );
  }

  // Revolver
  if (id === 'revolver') {
    return (
      <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
        {/* Long heavy barrel */}
        <path d="M118 27 H204 V37 H118 Z" fill="currentColor" />
        {/* Cylinder */}
        <rect x="92" y="27" width="24" height="15" rx="2" fill="currentColor" opacity="0.92" />
        {/* Frame & curved grip */}
        <path d="M74 30 H96 V45 H84 L74 66 H60 L72 42 L74 30 Z" fill="currentColor" />
        {/* Trigger guard */}
        <circle cx="93" cy="48" r="6" stroke="currentColor" strokeWidth="2.5" />
      </svg>
    );
  }

  // Pistols
  if (id === 'pistol' || id === 'tacpistol') {
    return (
      <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
        {/* Slide */}
        <path d="M78 24 H178 V36 H78 Z" fill="currentColor" />
        {id === 'tacpistol' && (
          <rect x="178" y="26" width="32" height="8" rx="1" fill="currentColor" opacity="0.88" />
        )}
        {/* Frame & grip */}
        <path d="M80 36 H166 V42 H110 L98 66 H78 L86 42 H80 Z" fill="currentColor" opacity="0.92" />
        <rect x="108" y="42" width="16" height="8" rx="2" stroke="currentColor" strokeWidth="2.2" />
      </svg>
    );
  }

  // Assault Rifles & Burst Rifles (AR, AUG, Zastava, Burst)
  return (
    <svg viewBox="0 0 260 80" className={className} style={style} fill="none" aria-hidden="true">
      {/* Barrel & muzzle */}
      <path d="M170 33 H236 V37 H170 Z" fill="currentColor" />
      <rect x="232" y="31.5" width="12" height="7" rx="1" fill="currentColor" />
      {/* Optic */}
      <rect x="104" y="20" width="28" height="8" rx="1.5" fill="currentColor" opacity="0.88" />
      <rect x="112" y="28" width="12" height="3" fill="currentColor" opacity="0.7" />
      {/* Receiver & handguard */}
      <path d="M68 31 H178 V44 H68 Z" fill="currentColor" />
      {/* Tactical Stock */}
      <path d="M22 33 H68 V43 L44 49 L22 52 Z" fill="currentColor" opacity="0.92" />
      {/* Grip & curved 30-rd magazine */}
      <path d="M84 44 L78 63 H88 L94 44 Z" fill="currentColor" />
      <path d="M116 44 L121 66 C125 66 130 65 133 64 L128 44 Z" fill="currentColor" opacity="0.92" />
      <path d="M146 44 L149 56 H156 L154 44 Z" fill="currentColor" opacity="0.8" />
    </svg>
  );
}

/**
 * Clean tactical geometric emblem for each game mode card in the bottom playlist strip.
 */
export function ModeEmblem({ modeId, className = 'w-8 h-8' }: { modeId: string; className?: string }) {
  switch (modeId) {
    case 'tdm':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M8 28 L28 8 M23 8 H28 V13" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M28 28 L8 8 M8 13 V8 H13" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
          <circle cx="18" cy="18" r="3.5" fill="currentColor" />
        </svg>
      );
    case 'dom':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M10 6 V30" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M10 8 H27 L23 14 L27 20 H10" fill="currentColor" opacity="0.85" />
        </svg>
      );
    case 'gungame':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M6 26 H14 V20 H22 V14 H30" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="30" cy="14" r="3" fill="currentColor" />
        </svg>
      );
    case 'ffa':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="10" stroke="currentColor" strokeWidth="2" />
          <circle cx="18" cy="18" r="3" fill="currentColor" />
          <path d="M18 4 V10 M18 26 V32 M4 18 H10 M26 18 H32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'survival':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M18 5 L29 10 V18 C29 24.5 24.2 29.5 18 32 C11.8 29.5 7 24.5 7 18 V10 L18 5 Z" stroke="currentColor" strokeWidth="2.2" />
          <path d="M18 12 V24 M12 18 H24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    default:
      // Battle Royale parachute / drop ring
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <path d="M6 15 C6 8.5 11.4 5 18 5 C24.6 5 30 8.5 30 15 H6 Z" stroke="currentColor" strokeWidth="2.2" />
          <path d="M8 15 L18 28 L28 15 M18 15 V28" stroke="currentColor" strokeWidth="1.6" opacity="0.8" />
          <circle cx="18" cy="30" r="2.2" fill="currentColor" />
        </svg>
      );
  }
}
