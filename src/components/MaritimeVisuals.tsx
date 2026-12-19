import React from 'react';
import type { CarrierId } from '../shared/types';

export const SkShippingLogoMark: React.FC<{ className?: string }> = ({
  className = 'w-11 h-7',
}) => (
  <svg
    viewBox="0 0 64 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M14 23L20 12H42L48 23H14Z"
      fill="rgba(255,255,255,0.18)"
      stroke="#E2F1FF"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <rect x="24" y="6" width="12" height="6" rx="1" fill="#E2F1FF" />
    <rect x="27" y="2" width="4" height="4" rx="0.8" fill="#7DD3FC" />
    <path
      d="M8 23H56L49 31H14L8 23Z"
      fill="#F8FAFC"
      stroke="#BAE6FD"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M6 34.5C12 31.5 18 37.5 24 34.5C30 31.5 36 37.5 42 34.5C48 31.5 54 37.5 59 34.5"
      stroke="#38BDF8"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const CarrierLogoMark: React.FC<{
  carrierId: CarrierId;
  className?: string;
}> = ({ carrierId, className = 'w-8 h-8' }) => {
  switch (carrierId) {
    case 'maersk':
      return (
        <div
          className={`${className} rounded-lg bg-[#00A5DC] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#FFFFFF">
            <path d="M12 2.2L13.7 7.6L18.9 5.1L15.6 9.8L20.9 12L15.6 14.2L18.9 18.9L13.7 16.4L12 21.8L10.3 16.4L5.1 18.9L8.4 14.2L3.1 12L8.4 9.8L5.1 5.1L10.3 7.6L12 2.2Z" />
          </svg>
        </div>
      );
    case 'msc':
      return (
        <div
          className={`${className} rounded-lg bg-slate-900 text-amber-300 border border-slate-700 flex items-center justify-center shrink-0 font-display font-extrabold text-[10px] tracking-tighter shadow-xs`}
          aria-hidden="true"
        >
          MSC
        </div>
      );
    case 'cma':
      return (
        <div
          className={`${className} rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <span className="font-display font-extrabold text-[8px] leading-none text-[#0F2C59]">
            CMA
          </span>
          <span className="font-display font-bold text-[7px] leading-none text-[#D92D20] mt-0.5">
            CGM
          </span>
        </div>
      );
    case 'hlag':
      return (
        <div
          className={`${className} rounded-lg bg-[#FF6B1A] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
            <path
              d="M6 12H16M6 12L10.5 7.5M6 12L10.5 16.5M12 12L16.5 7.5M12 12L16.5 16.5"
              stroke="#0F2744"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      );
    case 'evergreen':
      return (
        <div
          className={`${className} rounded-lg bg-[#007B4B] flex items-center justify-center shrink-0 shadow-xs`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
            <circle cx="12" cy="12" r="8" stroke="#FFFFFF" strokeWidth="1.6" />
            <path d="M12 5V19M5 12H19" stroke="#FFFFFF" strokeWidth="1.5" />
            <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" />
          </svg>
        </div>
      );
    case 'one':
      return (
        <div
          className={`${className} rounded-lg bg-[#D71D6B] text-white flex items-center justify-center shrink-0 font-display font-extrabold text-[10px] tracking-tight shadow-xs`}
          aria-hidden="true"
        >
          ONE
        </div>
      );
    case 'onego':
      return (
        <div
          className={`${className} rounded-lg bg-[#164E63] text-sky-100 flex items-center justify-center shrink-0 font-display font-bold text-[10px] tracking-tight shadow-xs`}
          aria-hidden="true"
        >
          ONG
        </div>
      );
    case 'wanhai':
      return (
        <div
          className={`${className} rounded-lg bg-[#B91C1C] text-white flex items-center justify-center shrink-0 font-display font-extrabold text-[10px] tracking-tight shadow-xs`}
          aria-hidden="true"
        >
          WHL
        </div>
      );
    case 'cosco':
    default:
      return (
        <div
          className={`${className} rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 font-display font-extrabold text-[9px] tracking-tight shadow-xs`}
          aria-hidden="true"
        >
          COSCO
        </div>
      );
  }
};

export const SidebarHarborArtwork: React.FC = () => (
  <svg
    viewBox="0 0 256 170"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-full h-36 pointer-events-none select-none opacity-90"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="harborSky" x1="0" y1="0" x2="0" y2="170" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#09172B" stopOpacity="0" />
        <stop offset="65%" stopColor="#071324" stopOpacity="0.65" />
        <stop offset="100%" stopColor="#050E1B" stopOpacity="0.96" />
      </linearGradient>
      <linearGradient id="lighthouseBeam" x1="68" y1="54" x2="250" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#93C5FD" stopOpacity="0" />
      </linearGradient>
    </defs>
    <rect width="256" height="170" fill="url(#harborSky)" />
    <path d="M68 48L256 16V78L68 62V48Z" fill="url(#lighthouseBeam)" />
    <path d="M138 148V64H148L204 82V88H148V148" stroke="#3B5B82" strokeWidth="2.4" />
    <path d="M143 64L192 84" stroke="#5379A8" strokeWidth="1.4" />
    <rect x="172" y="106" width="22" height="12" rx="1" fill="#D97706" fillOpacity="0.6" stroke="#F59E0B" strokeOpacity="0.45" />
    <rect x="148" y="120" width="32" height="14" rx="1" fill="#1E40AF" fillOpacity="0.5" stroke="#60A5FA" strokeOpacity="0.35" />
    <rect x="184" y="120" width="34" height="14" rx="1" fill="#0F766E" fillOpacity="0.5" stroke="#5EEAD4" strokeOpacity="0.35" />
    <path d="M46 144L52 62H68L74 144H46Z" fill="#E2E8F0" fillOpacity="0.88" />
    <path d="M50 96H70L71 112H49L50 96Z" fill="#1E3A5F" />
    <rect x="53" y="48" width="14" height="14" rx="2" fill="#0F2744" stroke="#BAE6FD" strokeWidth="1.2" />
    <circle cx="60" cy="55" r="4" fill="#FDE68A" />
    <path d="M22 146C42 134 78 134 94 146H22Z" fill="#172A45" />
    <path
      d="M0 154C36 149 70 158 108 153C146 148 184 157 256 152V170H0V154Z"
      fill="#0B1B31"
    />
  </svg>
);

export const DashboardHeroIllustration: React.FC = () => (
  <svg
    viewBox="0 0 540 176"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-full h-full object-cover select-none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="seaGrad" x1="0" y1="118" x2="540" y2="176" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#A9CBE4" />
        <stop offset="100%" stopColor="#7EAACE" />
      </linearGradient>
      <linearGradient id="hullGrad" x1="110" y1="100" x2="365" y2="145" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#123052" />
        <stop offset="100%" stopColor="#0A1D35" />
      </linearGradient>
    </defs>
    {/* Distant cranes */}
    <path d="M398 124V22H420L522 48V56H420V124" stroke="#466B91" strokeWidth="4" />
    <path d="M408 24L492 50M418 24V124" stroke="#5A81A8" strokeWidth="2" />
    <rect x="444" y="76" width="32" height="16" rx="1.5" fill="#D97706" fillOpacity="0.82" />
    <line x1="460" y1="53" x2="460" y2="76" stroke="#334E6E" strokeWidth="2" />
    {/* Waterline */}
    <rect x="0" y="124" width="540" height="52" fill="url(#seaGrad)" />
    <path d="M0 132H540" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.5" />
    {/* Stacked cargo containers on deck */}
    <rect x="172" y="62" width="44" height="16" rx="1" fill="#1D4ED8" />
    <rect x="218" y="62" width="46" height="16" rx="1" fill="#0F766E" />
    <rect x="266" y="62" width="42" height="16" rx="1" fill="#D97706" />
    <rect x="150" y="79" width="46" height="16" rx="1" fill="#0369A1" />
    <rect x="198" y="79" width="48" height="16" rx="1" fill="#B45309" />
    <rect x="248" y="79" width="48" height="16" rx="1" fill="#1E40AF" />
    <rect x="298" y="79" width="42" height="16" rx="1" fill="#047857" />
    {/* Ship bridge */}
    <path d="M342 96V42H372L382 96H342Z" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.2" />
    <rect x="348" y="49" width="20" height="6" rx="1" fill="#0F2744" />
    <rect x="364" y="29" width="7" height="13" fill="#1E3A5F" />
    {/* Hull */}
    <path d="M108 98H390L366 136H130L108 98Z" fill="url(#hullGrad)" />
    <path d="M122 126H372L366 136H130L122 126Z" fill="#B91C1C" />
    <text
      x="208"
      y="117"
      fill="#E2E8F0"
      fontSize="11"
      fontWeight="700"
      letterSpacing="2"
      fontFamily="Plus Jakarta Sans, sans-serif"
    >
      SK SHIPPING
    </text>
    {/* Bow wake */}
    <path d="M88 137C120 132 146 141 180 137" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const RateComparisonGlobeIllustration: React.FC = () => (
  <svg
    viewBox="0 0 280 210"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-full h-full select-none"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="globeGrad" cx="42%" cy="34%" r="65%">
        <stop offset="0%" stopColor="#E0F2FE" />
        <stop offset="48%" stopColor="#3880AE" />
        <stop offset="100%" stopColor="#0E2E4E" />
      </radialGradient>
    </defs>
    {/* Globe */}
    <circle cx="145" cy="94" r="68" fill="url(#globeGrad)" stroke="#BAE6FD" strokeWidth="1.5" />
    <ellipse cx="145" cy="94" rx="68" ry="24" stroke="#E0F2FE" strokeOpacity="0.35" strokeWidth="1.2" />
    <ellipse cx="145" cy="94" rx="28" ry="68" stroke="#E0F2FE" strokeOpacity="0.35" strokeWidth="1.2" />
    {/* Continents silhouette */}
    <path
      d="M112 56C124 50 138 56 146 67C154 78 142 96 130 98C118 100 105 80 112 56Z"
      fill="#7DD3FC"
      fillOpacity="0.38"
    />
    <path
      d="M160 66C174 62 192 72 194 88C196 102 180 112 168 106C158 100 154 74 160 66Z"
      fill="#7DD3FC"
      fillOpacity="0.38"
    />
    {/* Trade Route Arc */}
    <path
      d="M114 82C136 60 166 64 186 86"
      stroke="#FCD34D"
      strokeWidth="2.2"
      strokeDasharray="4 3"
      strokeLinecap="round"
    />
    <circle cx="114" cy="82" r="4" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.2" />
    <circle cx="186" cy="86" r="4" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.2" />
    {/* Vessel foreground */}
    <path d="M58 158H228L212 184H72L58 158Z" fill="#0F2744" />
    <rect x="92" y="142" width="32" height="15" rx="1" fill="#0284C7" />
    <rect x="126" y="142" width="32" height="15" rx="1" fill="#D97706" />
    <rect x="160" y="142" width="30" height="15" rx="1" fill="#0F766E" />
    <rect x="194" y="132" width="20" height="25" rx="1" fill="#F8FAFC" />
    <path d="M36 186C96 180 176 190 250 184" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const TariffBinderIllustration: React.FC = () => (
  <svg
    viewBox="0 0 260 148"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-56 h-32 select-none shrink-0"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="goldTab" x1="26" y1="54" x2="184" y2="112" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F8E2AF" />
        <stop offset="100%" stopColor="#DBA84C" />
      </linearGradient>
      <linearGradient id="metalTray" x1="16" y1="86" x2="238" y2="142" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#CBD5E1" />
        <stop offset="50%" stopColor="#94A3B8" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
    </defs>
    {/* Back cards */}
    <rect x="64" y="14" width="150" height="80" rx="8" fill="#F1F5F9" stroke="#94A3B8" />
    <text x="150" y="30" fill="#475569" fontSize="9.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
      History
    </text>
    <rect x="48" y="28" width="152" height="80" rx="8" fill="#F8FAFC" stroke="#94A3B8" />
    <text x="128" y="44" fill="#334155" fontSize="9.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
      Surcharges
    </text>
    <rect x="34" y="42" width="154" height="80" rx="8" fill="#FFFFFF" stroke="#94A3B8" />
    <text x="112" y="58" fill="#1E293B" fontSize="9.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
      Contracts
    </text>
    {/* Front gold tariff card */}
    <rect x="20" y="56" width="156" height="68" rx="9" fill="url(#goldTab)" stroke="#B7791F" />
    <text x="64" y="88" fill="#0F2744" fontSize="14" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
      Tariffs
    </text>
    {/* Metal organizer tray */}
    <path d="M12 94H242C242 124 226 136 196 136H58C28 136 12 124 12 94Z" fill="url(#metalTray)" stroke="#475569" />
    <circle cx="127" cy="116" r="13" fill="#0F2744" stroke="#E7BC67" strokeWidth="2.5" />
    <path d="M127 109V122M122 117C122 120 124 122 127 122C130 122 132 120 132 117M123 112H131" stroke="#F8DC9C" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const ConnectorUnitIllustration: React.FC = () => (
  <svg
    viewBox="0 0 260 138"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-56 h-28 select-none shrink-0"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="hubCase" x1="36" y1="22" x2="236" y2="112" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B5B82" />
        <stop offset="55%" stopColor="#1B3654" />
        <stop offset="100%" stopColor="#0E2036" />
      </linearGradient>
    </defs>
    <rect x="44" y="24" width="196" height="84" rx="12" fill="url(#hubCase)" stroke="#6488B0" strokeWidth="1.5" />
    {/* Anchor seal */}
    <circle cx="204" cy="64" r="16" fill="#0D223C" stroke="#E7BC67" strokeWidth="1.8" />
    <path d="M204 55V72M198 66C198 70 201 72 204 72C207 72 210 70 210 66M199 59H209" stroke="#F8DC9C" strokeWidth="1.7" strokeLinecap="round" />
    {/* 3 glowing data ports & cables */}
    {[76, 114, 152].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy={68} r="12" fill="#09192D" stroke="#38BDF8" strokeWidth="1.8" />
        <circle cx={cx} cy={68} r="5.5" fill="#38BDF8" />
        <path
          d={`M${cx} 74C${cx} 102 ${cx - 26} 112 ${cx - 38} 134`}
          stroke="#38BDF8"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d={`M${cx} 74C${cx} 102 ${cx - 26} 112 ${cx - 38} 134`}
          stroke="#E0F2FE"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>
    ))}
  </svg>
);

export const SavedLanesMapIllustration: React.FC<{
  originCode?: string;
  destinationCode?: string;
  compact?: boolean;
}> = ({ originCode = 'INNSA', destinationCode = 'NLRTM', compact = false }) => (
  <svg
    viewBox="0 0 380 144"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={compact ? 'w-full h-24 select-none' : 'w-full h-36 select-none'}
    aria-hidden="true"
  >
    {/* Abstract stylized continent map */}
    <path
      d="M28 42C44 30 74 28 84 44C94 60 72 78 66 96C60 114 48 112 38 92C28 72 14 54 28 42Z"
      fill="#C5D8EC"
      fillOpacity="0.7"
    />
    <path
      d="M128 32C168 22 222 24 268 38C284 44 294 60 278 72C264 82 240 76 226 92C212 108 190 110 174 96C158 82 132 76 128 32Z"
      fill="#BDD3EA"
      fillOpacity="0.75"
    />
    <path
      d="M294 84C314 78 342 84 348 102C354 118 334 128 312 122C292 116 280 92 294 84Z"
      fill="#C5D8EC"
      fillOpacity="0.68"
    />
    {/* Sea route arc */}
    <path
      d="M110 78C164 42 228 42 282 74"
      stroke="#0284C7"
      strokeWidth="2.4"
      strokeDasharray="5 4"
      strokeLinecap="round"
    />
    {/* Origin Pin */}
    <circle cx="110" cy="78" r="6" fill="#0F2744" stroke="#F8FAFC" strokeWidth="2" />
    <rect x="76" y="42" width="68" height="22" rx="6" fill="#0F2744" />
    <text
      x="110"
      y="56"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="10"
      fontWeight="700"
      fontFamily="JetBrains Mono, monospace"
    >
      {originCode}
    </text>
    {/* Destination Pin */}
    <circle cx="282" cy="74" r="6" fill="#D97706" stroke="#FFFFFF" strokeWidth="2" />
    <rect x="248" y="38" width="68" height="22" rx="6" fill="#0F2744" />
    <text
      x="282"
      y="52"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="10"
      fontWeight="700"
      fontFamily="JetBrains Mono, monospace"
    >
      {destinationCode}
    </text>
    {/* Small vessel on arc */}
    <path d="M182 54H212L207 62H186L182 54Z" fill="#0F2744" />
    <rect x="188" y="49" width="8" height="5" fill="#0284C7" />
    <rect x="197" y="49" width="8" height="5" fill="#D97706" />
  </svg>
);

export const ContainerIcon3D: React.FC<{
  variant?: 'blue' | 'amber' | 'slate';
  className?: string;
}> = ({ variant = 'blue', className = 'w-12 h-9' }) => {
  const palette =
    variant === 'amber'
      ? { front: '#C28236', side: '#A16220', top: '#DDA258', rib: '#854D0E' }
      : variant === 'slate'
        ? { front: '#64748B', side: '#475569', top: '#94A3B8', rib: '#334155' }
        : { front: '#1E619D', side: '#124372', top: '#3B82C4', rib: '#0D2F52' };

  return (
    <svg
      viewBox="0 0 64 46"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Top */}
      <polygon points="18,6 56,12 42,19 4,13" fill={palette.top} />
      {/* Front Doors */}
      <polygon points="4,13 18,16 18,38 4,34" fill={palette.side} />
      {/* Side wall */}
      <polygon points="18,16 56,12 56,33 18,38" fill={palette.front} />
      {/* Corrugation ribs */}
      {[24, 30, 36, 42, 48].map((x) => (
        <line
          key={x}
          x1={x}
          y1={15}
          x2={x}
          y2={35}
          stroke={palette.rib}
          strokeOpacity="0.48"
          strokeWidth="1.6"
        />
      ))}
    </svg>
  );
};
