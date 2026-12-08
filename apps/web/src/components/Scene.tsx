"use client";
import { motion, useReducedMotion } from "framer-motion";

// A moored cargo ship at a berth under a harbour crane, an hourglass meter on the quay, violet water,
// and the ember ceiling that drops over a rising rate curve and flattens it. Hand-built, layered for parallax.
const UNCAPPED = "M 30 404 C 170 396, 300 352, 400 276 S 600 70, 730 22";
const CAPPED = "M 30 404 C 170 396, 300 352, 400 276 S 600 134, 730 132";
const AREA = (d: string) => `${d} L 730 470 L 30 470 Z`;

function Cuboid({ x, y, w, h, d = 16, fill, shade }: { x: number; y: number; w: number; h: number; d?: number; fill: string; shade: string }) {
  const dx = d * 0.866, dy = d * 0.5;
  return (
    <g stroke="#16121F" strokeOpacity=".7" strokeWidth="1.5" strokeLinejoin="round">
      <path d={`M${x} ${y} h${w} v${-h} h${-w} z`} fill={fill} />
      <path d={`M${x} ${y - h} l${dx} ${-dy} h${w} l${-dx} ${dy} z`} fill={shade} />
      <path d={`M${x + w} ${y} l${dx} ${-dy} v${-h} l${-dx} ${dy} z`} fill={shade} fillOpacity=".78" />
    </g>
  );
}

export function Scene({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  const once = { duration: 1.2, ease: [0.22, 1, 0.36, 1] as const };
  return (
    <svg viewBox="0 0 760 560" className={className} role="img" aria-label="A cargo ship moored at a berth under a harbour crane. A glowing ceiling line drops over a rising rate curve and flattens it.">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E6E2F3" stopOpacity=".0" /><stop offset="1" stopColor="#E6E2F3" stopOpacity=".7" /></linearGradient>
        <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6B2EE6" stopOpacity=".78" /><stop offset="1" stopColor="#2c1470" /></linearGradient>
        <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6B2EE6" stopOpacity=".20" /><stop offset="1" stopColor="#6B2EE6" stopOpacity="0" /></linearGradient>
        <radialGradient id="glowE" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FF6A1F" stopOpacity=".5" /><stop offset="1" stopColor="#FF6A1F" stopOpacity="0" /></radialGradient>
        <radialGradient id="glowV" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#6B2EE6" stopOpacity=".32" /><stop offset="1" stopColor="#6B2EE6" stopOpacity="0" /></radialGradient>
        <clipPath id="plot"><rect x="20" y="0" width="720" height="470" /></clipPath>
      </defs>
      {/* back layer: glows */}
      <ellipse cx="190" cy="250" rx="260" ry="200" fill="url(#glowV)" />
      <ellipse cx="560" cy="130" rx="240" ry="90" fill="url(#glowE)" />
      <rect x="0" y="0" width="760" height="470" fill="url(#sky)" />

      {/* rate curve and what it becomes under the ceiling */}
      <g clipPath="url(#plot)">
        <motion.path initial={{ d: AREA(UNCAPPED) }} animate={{ d: AREA(CAPPED) }} transition={reduce ? { duration: 0 } : { ...once, delay: 0.9 }} fill="url(#curveFill)" />
        <motion.path initial={{ d: UNCAPPED }} animate={{ d: CAPPED }} transition={reduce ? { duration: 0 } : { ...once, delay: 0.9 }} fill="none" stroke="#6B2EE6" strokeWidth="3.5" strokeLinecap="round" />
        <motion.path d={UNCAPPED} fill="none" stroke="#6B2EE6" strokeOpacity=".28" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round"
          initial={{ opacity: 1 }} animate={{ opacity: 0.55 }} transition={reduce ? { duration: 0 } : { duration: 1, delay: 1 }} />
      </g>
      {/* ceiling: drops once */}
      <motion.g initial={{ y: reduce ? 0 : -110, opacity: reduce ? 1 : 0 }} animate={{ y: 0, opacity: 1 }} transition={reduce ? { duration: 0 } : { ...once, delay: 0.15 }}>
        <rect x="20" y="118" width="720" height="28" fill="url(#glowE)" opacity=".55" />
        <line x1="20" y1="132" x2="740" y2="132" stroke="#FF6A1F" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 9" />
        <line x1="20" y1="132" x2="740" y2="132" stroke="#FF6A1F" strokeWidth="1.5" strokeOpacity=".8" />
        <g transform="translate(34 104)"><rect width="92" height="24" rx="12" fill="#16121F" /><text x="46" y="16.5" textAnchor="middle" fill="#FF6A1F" fontFamily="IBM Plex Mono" fontWeight="500" fontSize="11" letterSpacing="1.6">CEILING</text></g>
      </motion.g>

      {/* mid layer: quay, crane, ship */}
      <g>
        <path d="M470 470 h290 v34 h-290 z" fill="#CFC9DC" stroke="#16121F" strokeOpacity=".7" strokeWidth="1.5" />
        <path d="M470 470 l22 -14 h268 v14 z" fill="#E1DCEB" stroke="#16121F" strokeOpacity=".7" strokeWidth="1.5" strokeLinejoin="round" />
        {/* crane */}
        <g stroke="#16121F" strokeOpacity=".75" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M540 460 L552 214 M592 458 L580 214" /><path d="M545 340 L588 340 M548 280 L585 280 M545 340 L585 280 M588 340 L548 280" strokeWidth="1.5" />
          <path d="M514 214 H690" strokeWidth="5" /><path d="M690 214 L640 188 M514 214 L552 188" strokeWidth="2" /><path d="M552 188 L640 188" strokeWidth="2" />
          <path d="M612 214 V292" strokeWidth="1.5" />
        </g>
        <rect x="598" y="292" width="28" height="14" rx="2" fill="#FF6A1F" stroke="#16121F" strokeOpacity=".75" strokeWidth="1.5" />
        <rect x="540" y="196" width="26" height="18" rx="3" fill="#16121F" />
        {/* hourglass meter on the quay */}
        <g transform="translate(676 372)" stroke="#16121F" strokeOpacity=".8" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <rect x="-20" y="-6" width="40" height="8" rx="3" fill="#16121F" /><rect x="-20" y="84" width="40" height="8" rx="3" fill="#16121F" />
          <path d="M-14 2 H14 C14 30 4 38 0 43 C-4 38 -14 30 -14 2 Z" fill="#F7F5EF" /><path d="M0 43 C4 48 14 56 14 84 H-14 C-14 56 -4 48 0 43 Z" fill="#F7F5EF" />
          <path d="M-9 70 C-6 60 -2 52 0 46 C2 52 6 60 9 70 Z" fill="#FF6A1F" stroke="none" />
          <path d="M-12 8 H12 C12 22 6 30 0 36 C-6 30 -12 22 -12 8 Z" fill="#FF6A1F" fillOpacity=".35" stroke="none" />
        </g>
      </g>
      <g>
        {/* ship */}
        <path d="M60 470 L90 404 H440 L462 470 Z" fill="#16121F" stroke="#16121F" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M74 440 H452" stroke="#FF6A1F" strokeWidth="5" strokeLinecap="round" />
        <path d="M60 470 L90 404 H440 L462 470" fill="none" stroke="#F2F0EB" strokeOpacity=".25" strokeWidth="1" />
        {[0, 1, 2, 3].map((i) => <Cuboid key={`a${i}`} x={110 + i * 62} y={404} w={54} h={34} fill={["#6B2EE6", "#FF6A1F", "#E6E2F3", "#6B2EE6"][i]} shade={["#8b5bf0", "#ff9a64", "#f6f4fb", "#8b5bf0"][i]} d={14} />)}
        {[0, 1, 2].map((i) => <Cuboid key={`b${i}`} x={141 + i * 62} y={370} w={54} h={34} fill={["#E6E2F3", "#6B2EE6", "#FF6A1F"][i]} shade={["#f6f4fb", "#8b5bf0", "#ff9a64"][i]} d={14} />)}
        <g stroke="#16121F" strokeOpacity=".7" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M392 404 v-62 h40 v62 z" fill="#F2F0EB" /><path d="M392 342 l12 -7 h40 l-12 7 z" fill="#fff" /><path d="M432 404 l12 -7 v-62 l-12 7 z" fill="#d9d4e6" />
          <path d="M400 360 h24 M400 372 h24" stroke="#16121F" strokeOpacity=".5" />
          <path d="M404 335 v-24 h16 v24" fill="#FF6A1F" />
        </g>
        {/* mooring line */}
        <path d="M462 452 C 480 462, 490 458, 505 452" fill="none" stroke="#16121F" strokeOpacity=".7" strokeWidth="2" />
      </g>

      {/* front layer: water and reflections */}
      <rect x="0" y="470" width="760" height="90" fill="url(#sea)" />
      <g fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="2" strokeLinecap="round">
        <path d="M30 490 q20 -7 40 0 t40 0 t40 0 t40 0 t40 0" /><path d="M150 516 q20 -7 40 0 t40 0 t40 0 t40 0" /><path d="M70 540 q20 -7 40 0 t40 0 t40 0" /><path d="M300 530 q20 -7 40 0 t40 0 t40 0" />
      </g>
      <g opacity=".3"><path d="M110 478 h350 l-8 40 h-330 z" fill="#16121F" /><rect x="110" y="478" width="350" height="3" fill="#FF6A1F" /></g>
      <g opacity=".5"><rect x="20" y="486" width="720" height="2.5" rx="1.2" fill="#FF6A1F" opacity=".5" /></g>
    </svg>
  );
}
