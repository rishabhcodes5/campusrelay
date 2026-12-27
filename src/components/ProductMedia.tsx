import { useState } from 'react';
import { GENERATED_IMAGES } from '../data/storeCatalog';
import type { ImageKey } from '../types/marketplace';

interface ProductMediaProps {
  imageKey: ImageKey;
  imageUrl?: string;
  alt: string;
  className?: string;
}

function ArchitecturalIllustration({ imageKey }: { imageKey: ImageKey }) {
  switch (imageKey) {
    case 'clothing_hoodie':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <path d="M126 112 L152 92 L248 92 L274 112 L292 184 L258 192 L248 148 L248 232 L152 232 L152 148 L142 192 L108 184 Z" fill="#D9D5CC" stroke="#65594E" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M168 92 Q200 66 232 92" fill="#CBC6BC" stroke="#65594E" strokeWidth="1.5" />
          <path d="M174 92 Q200 112 226 92" fill="none" stroke="#65594E" strokeWidth="1.5" />
          <line x1="192" y1="104" x2="192" y2="146" stroke="#2F4A3A" strokeWidth="1.5" />
          <line x1="208" y1="104" x2="208" y2="142" stroke="#2F4A3A" strokeWidth="1.5" />
          <path d="M166 178 L234 178 L240 212 L160 212 Z" fill="#CBC6BC" stroke="#65594E" strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="152" y1="222" x2="248" y2="222" stroke="#65594E" strokeWidth="1.2" />
        </svg>
      );
    case 'clothing_tote':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <path d="M168 118 C168 62 232 62 232 118" fill="none" stroke="#2F4A3A" strokeWidth="8" strokeLinecap="round" />
          <path d="M158 118 C158 70 222 70 222 118" fill="none" stroke="#2F4A3A" strokeWidth="2" opacity="0.25" />
          <path d="M128 116 L272 116 L282 238 L118 238 Z" fill="#FAF7F0" stroke="#65594E" strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="126" y1="138" x2="274" y2="138" stroke="#65594E" strokeWidth="1" strokeDasharray="3 3" />
          <rect x="166" y="160" width="68" height="40" fill="none" stroke="#2F4A3A" strokeWidth="1.2" />
          <line x1="176" y1="176" x2="224" y2="176" stroke="#2F4A3A" strokeWidth="1.5" />
          <line x1="184" y1="186" x2="216" y2="186" stroke="#65594E" strokeWidth="1" />
        </svg>
      );
    case 'electronics_keyboard':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <rect x="68" y="96" width="264" height="108" rx="10" fill="#2A2724" stroke="#2B241E" strokeWidth="1.5" />
          <rect x="78" y="106" width="244" height="88" rx="5" fill="#2B241E" />
          {Array.from({ length: 12 }).map((_, i) => (
            <rect key={`r1-${i}`} x={86 + i * 19} y={114} width={15} height={15} rx="2" fill={i === 11 ? '#2F4A3A' : '#F6F3EC'} />
          ))}
          {Array.from({ length: 11 }).map((_, i) => (
            <rect key={`r2-${i}`} x={94 + i * 19} y={134} width={15} height={15} rx="2" fill={i === 0 ? '#D4CEC2' : '#F6F3EC'} />
          ))}
          {Array.from({ length: 10 }).map((_, i) => (
            <rect key={`r3-${i}`} x={102 + i * 19} y={154} width={15} height={15} rx="2" fill={i === 9 ? '#2F4A3A' : '#F6F3EC'} />
          ))}
          <rect x="86" y="174" width="32" height={12} rx="2" fill="#D4CEC2" />
          <rect x="124" y="174" width="118" height={12} rx="2" fill="#F6F3EC" />
          <rect x="248" y="174" width="66" height={12} rx="2" fill="#D4CEC2" />
        </svg>
      );
    case 'electronics_stand':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <path d="M108 186 L286 112 L298 124 L132 194 L126 216 L262 216 L262 226 L108 226 L108 186 Z" fill="#D6D2C9" stroke="#65594E" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M150 186 L254 142 L254 216 L150 216 Z" fill="#E6E2D9" stroke="#65594E" strokeWidth="1.2" />
          <ellipse cx="204" cy="186" rx="14" ry="18" fill="#ECE4D7" stroke="#65594E" strokeWidth="1.2" />
          <line x1="108" y1="226" x2="278" y2="226" stroke="#2B241E" strokeWidth="2" opacity="0.2" />
          <line x1="114" y1="184" x2="286" y2="112" stroke="#2F4A3A" strokeWidth="2" />
        </svg>
      );
    case 'stationery_pen':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <g transform="rotate(-28 200 150)">
            <rect x="76" y="138" width="176" height="24" rx="2" fill="#2B241E" />
            <rect x="252" y="141" width="38" height="18" rx="1" fill="#B5975B" />
            <path d="M290 142 L332 150 L290 158 Z" fill="#D9D5CC" stroke="#65594E" strokeWidth="1" />
            <line x1="298" y1="150" x2="328" y2="150" stroke="#2B241E" strokeWidth="1" />
            <circle cx="305" cy="150" r="1.8" fill="#2B241E" />
            <rect x="92" y="132" width="56" height="4" rx="1" fill="#B5975B" />
            <line x1="76" y1="145" x2="252" y2="145" stroke="#65594E" strokeWidth="1" opacity="0.5" />
          </g>
          <rect x="86" y="218" width="228" height="1" fill="#65594E" opacity="0.25" />
        </svg>
      );
    case 'dorm_lamp':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <path d="M138 232 L222 232 L218 220 L142 220 Z" fill="#23201D" />
          <line x1="176" y1="220" x2="142" y2="148" stroke="#23201D" strokeWidth="6" strokeLinecap="round" />
          <circle cx="142" cy="148" r="7" fill="#B5975B" />
          <line x1="142" y1="148" x2="230" y2="96" stroke="#23201D" strokeWidth="5" strokeLinecap="round" />
          <path d="M214 96 L262 72 L278 128 L224 128 Z" fill="#2F4A3A" stroke="#2B241E" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M226 128 L276 128 L294 218 L208 218 Z" fill="#FCF9F4" opacity="0.25" />
        </svg>
      );
    case 'dorm_flask':
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <ellipse cx="200" cy="240" rx="46" ry="7" fill="#2B241E" opacity="0.1" />
          <rect x="164" y="102" width="72" height="136" rx="14" fill="#2F4A3A" />
          <rect x="174" y="114" width="12" height="110" rx="6" fill="#FCF9F4" opacity="0.12" />
          <rect x="174" y="84" width="52" height="22" rx="3" fill="#D6D2C9" stroke="#65594E" strokeWidth="1.2" />
          <rect x="170" y="68" width="60" height="20" rx="5" fill="#23201D" />
          <path d="M180 68 C180 50 220 50 220 68" fill="none" stroke="#23201D" strokeWidth="4" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          <rect width="400" height="300" fill="#ECE4D7" />
          <rect x="130" y="80" width="140" height="140" fill="none" stroke="#65594E" strokeWidth="1.5" />
          <line x1="130" y1="80" x2="270" y2="220" stroke="#2F4A3A" strokeWidth="1.2" opacity="0.4" />
        </svg>
      );
  }
}

export function ProductMedia({ imageKey, imageUrl, alt, className = '' }: ProductMediaProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = imageUrl || GENERATED_IMAGES[imageKey];

  if (!src || failedSrc === src) {
    return (
      <div className={`relative overflow-hidden bg-[#ECE4D7] ${className}`}>
        <ArchitecturalIllustration imageKey={imageKey} />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#ECE4D7] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
