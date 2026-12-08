"use client";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";

/**
 * The harbour: a full-bleed diorama that sits behind the hero copy. A cargo ship at a berth under a gantry crane,
 * a rate curve rising behind it, and the ember ceiling that drops once and flattens the curve.
 * Layers move at different speeds on scroll. Reduced motion renders the finished frame.
 */
const UNCAPPED = "M -40 548 C 300 530, 700 480, 960 350 S 1360 96, 1660 44";
const CAPPED = "M -40 548 C 300 530, 700 480, 960 350 S 1360 218, 1660 210";
const AREA = (d: string) => `${d} L 1660 600 L -40 600 Z`;
const INK = "#16121F";
const NIGHT = "#07050F";
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 197 + 53) % 1600, y: 40 + ((i * 89) % 330), r: 0.9 + (i % 3) * 0.5, d: (i % 7) * 0.6 }));

function Box({ x, y, w, h, d = 22, fill, light }: { x: number; y: number; w: number; h: number; d?: number; fill: string; light: string }) {
  const dx = d * 0.82, dy = d * 0.5;
  return (
    <g stroke={INK} strokeOpacity=".72" strokeWidth="1.6" strokeLinejoin="round">
      <path d={`M${x} ${y} h${w} v${-h} h${-w} z`} fill={fill} />
      <path d={`M${x} ${y - h} l${dx} ${-dy} h${w} l${-dx} ${dy} z`} fill={light} />
      <path d={`M${x + w} ${y} l${dx} ${-dy} v${-h} l${-dx} ${dy} z`} fill={light} fillOpacity=".72" />
      <path d={`M${x + w * 0.25} ${y - 6} v${-h + 12} M${x + w * 0.5} ${y - 6} v${-h + 12} M${x + w * 0.75} ${y - 6} v${-h + 12}`} stroke={INK} strokeOpacity=".16" strokeWidth="1.4" fill="none" />
    </g>
  );
}
const PAL: [string, string][] = [["#6B2EE6", "#9166f0"], ["#FF6A1F", "#ff9b66"], ["#E6E2F3", "#f7f5fc"], ["#4a1fb0", "#7a52e0"], ["#0C8F66", "#37b58d"]];

function Cloud({ x, y, s = 1, o = 0.7, drift = 60, delay = 0 }: { x: number; y: number; s?: number; o?: number; drift?: number; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.g animate={reduce ? undefined : { x: [0, drift, 0] }} transition={{ duration: 46 + delay * 3, repeat: Infinity, ease: "easeInOut", delay }} opacity={o}>
      <g transform={`translate(${x} ${y}) scale(${s})`} fill="#8F78D6"><ellipse cx="0" cy="0" rx="86" ry="22" /><ellipse cx="-34" cy="-16" rx="40" ry="24" /><ellipse cx="20" cy="-24" rx="48" ry="30" /><ellipse cx="62" cy="-8" rx="30" ry="18" /></g>
    </motion.g>
  );
}

export function Harbour({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<SVGSVGElement>(null);
  const { scrollY } = useScroll();
  const far = useTransform(scrollY, [0, 700], [0, 40]);
  const mid = useTransform(scrollY, [0, 700], [0, 90]);
  const near = useTransform(scrollY, [0, 700], [0, 150]);
  const once = { duration: 1.4, ease: [0.22, 1, 0.36, 1] as const };
  const par = (v: typeof far) => (reduce ? undefined : { y: v });
  return (
    <svg ref={ref} viewBox="0 0 1600 960" preserveAspectRatio="xMidYMax slice" className={className} role="img"
      aria-label="A cargo ship moored at a berth beside a gantry crane. A glowing ceiling line drops over a rising rate curve and flattens it.">
      <defs>
        <linearGradient id="h-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0B0720" /><stop offset=".42" stopColor="#1F1048" /><stop offset=".74" stopColor="#4B2390" /><stop offset="1" stopColor="#8A3FA0" /></linearGradient>
        <linearGradient id="h-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3A1A8C" /><stop offset=".5" stopColor="#1E0F52" /><stop offset="1" stopColor="#0A0620" /></linearGradient>
        <linearGradient id="h-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8B5CF6" stopOpacity=".30" /><stop offset="1" stopColor="#8B5CF6" stopOpacity="0" /></linearGradient>
        <radialGradient id="h-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FF6A1F" stopOpacity=".55" /><stop offset=".55" stopColor="#FF6A1F" stopOpacity=".12" /><stop offset="1" stopColor="#FF6A1F" stopOpacity="0" /></radialGradient>
        <radialGradient id="h-vio" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#6B2EE6" stopOpacity=".34" /><stop offset="1" stopColor="#6B2EE6" stopOpacity="0" /></radialGradient>
        <clipPath id="h-plot"><rect x="0" y="0" width="1600" height="570" /></clipPath>
      </defs>

      <rect width="1600" height="970" fill="url(#h-sky)" />
      <ellipse cx="760" cy="780" rx="760" ry="190" fill="url(#h-sun)" />
      <ellipse cx="260" cy="560" rx="520" ry="300" fill="url(#h-vio)" opacity=".7" />
      <g>{STARS.map((s, i) => <motion.circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" initial={{ opacity: 0.35 }} animate={reduce ? { opacity: 0.6 } : { opacity: [0.25, 0.9, 0.25] }} transition={{ duration: 3.4 + (i % 5), repeat: Infinity, delay: s.d }} />)}</g>
      <circle cx="1452" cy="150" r="60" fill="#F4EFFF" opacity=".08" /><circle cx="1452" cy="150" r="30" fill="#F4EFFF" opacity=".92" /><circle cx="1442" cy="142" r="30" fill="#0B0720" opacity=".0" />
      <g transform="translate(0 200)">

      {/* far layer: clouds and the distant yard */}
      <motion.g style={par(far)}>
        <Cloud x={260} y={120} s={1.1} o={0.16} drift={70} />
        <Cloud x={820} y={84} s={0.8} o={0.12} drift={-50} delay={2} />
        <Cloud x={1380} y={250} s={0.9} o={0.14} drift={40} delay={4} />
        <g fill="#2B1766" opacity=".95">
          {Array.from({ length: 16 }).map((_, i) => <rect key={i} x={20 + i * 104 + (i % 3) * 8} y={500 - ((i * 37) % 4) * 14} width={42 + (i % 4) * 8} height={60 + ((i * 37) % 4) * 14} rx="3" />)}
          <path d="M120 560 V430 H210 M150 430 V400 H230" stroke="#2B1766" strokeWidth="6" fill="none" strokeLinecap="round" />
        </g>
      </motion.g>

      {/* rate curve behind everything, and what it becomes under the ceiling */}
      <g clipPath="url(#h-plot)">
        <motion.path initial={{ d: AREA(UNCAPPED) }} animate={{ d: AREA(CAPPED) }} transition={reduce ? { duration: 0 } : { ...once, delay: 1 }} fill="url(#h-fill)" />
        <path d={UNCAPPED} fill="none" stroke="#B79BFF" strokeOpacity=".5" strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" />
        <motion.path initial={{ d: UNCAPPED }} animate={{ d: CAPPED }} transition={reduce ? { duration: 0 } : { ...once, delay: 1 }} fill="none" stroke="#B79BFF" strokeWidth="4.5" strokeLinecap="round" />
      </g>

      {/* the ceiling drops once */}
      <motion.g initial={{ y: reduce ? 0 : -150, opacity: reduce ? 1 : 0 }} animate={{ y: 0, opacity: 1 }} transition={reduce ? { duration: 0 } : { ...once, delay: 0.2 }}>
        <rect x="0" y="194" width="1600" height="34" fill="url(#h-sun)" opacity=".7" />
        <line x1="0" y1="210" x2="1600" y2="210" stroke="#FF6A1F" strokeWidth="3.5" strokeDasharray="1 11" strokeLinecap="round" />
        <line x1="0" y1="210" x2="1600" y2="210" stroke="#FF6A1F" strokeOpacity=".75" strokeWidth="1.5" />
        <g transform="translate(640 184)"><rect width="118" height="30" rx="15" fill={NIGHT} stroke="#FF6A1F" strokeOpacity=".6" /><text x="59" y="20" textAnchor="middle" fill="#FF6A1F" fontFamily="IBM Plex Mono" fontWeight="500" fontSize="12.5" letterSpacing="2">CEILING</text></g>
      </motion.g>

      {/* mid layer: quay, gantry crane, hourglass */}
      <motion.g style={par(mid)}>
        <g transform="translate(-80 0)"><path d="M1090 566 h560 v70 h-560 z" fill="#1B0E42" stroke="#8B5CF6" strokeOpacity=".5" strokeWidth="1.6" />
        <path d="M1090 566 l30 -20 h530 v20 z" fill="#2A1664" stroke="#8B5CF6" strokeOpacity=".5" strokeWidth="1.6" strokeLinejoin="round" />
        <g stroke="#9B86E8" strokeOpacity=".9" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M1250 548 L1272 236 M1350 546 L1330 236" strokeWidth="5" />
          <path d="M1258 440 L1344 440 M1262 372 L1338 372 M1258 440 L1338 372 M1344 440 L1264 372 M1266 306 L1334 306 M1266 372 L1334 306 M1334 372 L1266 306" strokeWidth="2.2" />
          <path d="M1090 236 H1560" strokeWidth="9" /><path d="M1090 236 L1180 196 M1560 236 L1300 196 M1180 196 L1300 196" strokeWidth="3" />
          <path d="M1180 236 V318" strokeWidth="2" />
        </g>
        <rect x="1262" y="206" width="48" height="32" rx="4" fill={NIGHT} stroke="#9B86E8" strokeOpacity=".8" /><circle cx="1286" cy="192" r="5" fill="#FF6A1F" />
        <Box x={1146} y={376} w={66} h={48} d={16} fill="#FF6A1F" light="#ff9b66" />
        <g transform="translate(1496 372)" stroke={INK} strokeOpacity=".82" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
          <rect x="-34" y="-8" width="68" height="12" rx="4" fill={INK} /><rect x="-34" y="132" width="68" height="12" rx="4" fill={INK} />
          <path d="M-24 4 H24 C24 48 8 60 0 70 C-8 60 -24 48 -24 4 Z" fill="#F7F5EF" /><path d="M0 70 C8 80 24 92 24 132 H-24 C-24 92 -8 80 0 70 Z" fill="#F7F5EF" />
          <motion.path d="M-16 112 C-10 96 -3 84 0 74 C3 84 10 96 16 112 Z" fill="#FF6A1F" stroke="none" animate={reduce ? undefined : { scaleY: [1, 0.9, 1] }} transition={{ duration: 4, repeat: Infinity }} style={{ transformOrigin: "0px 112px" }} />
          <path d="M-20 12 H20 C20 34 10 46 0 56 C-10 46 -20 34 -20 12 Z" fill="#FF6A1F" fillOpacity=".3" stroke="none" />
        </g></g>
      </motion.g>

      {/* ship, bobbing at its mooring */}
      <motion.g animate={reduce ? undefined : { y: [0, -6, 0], rotate: [0, -0.25, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} style={{ transformOrigin: "700px 560px", transformBox: "fill-box" }}>
        <path d="M300 556 L346 470 H1030 L1082 556 Q1084 600 1030 604 H350 Q298 600 300 556 Z" fill={NIGHT} stroke="#8B5CF6" strokeOpacity=".55" strokeWidth="2" />
        <path d="M312 534 H1070" stroke="#FF6A1F" strokeWidth="8" strokeLinecap="round" />
        <path d="M346 470 H1030" stroke="#F2F0EB" strokeOpacity=".35" strokeWidth="2" />
        {[0, 1, 2, 3, 4, 5].map((i) => <Box key={`a${i}`} x={374 + i * 96} y={470} w={88} h={54} fill={PAL[i % 5][0]} light={PAL[i % 5][1]} />)}
        {[0, 1, 2, 3, 4].map((i) => <Box key={`b${i}`} x={422 + i * 96} y={416} w={88} h={54} fill={PAL[(i + 2) % 5][0]} light={PAL[(i + 2) % 5][1]} />)}
        {[0, 1, 2].map((i) => <Box key={`c${i}`} x={470 + i * 96} y={362} w={88} h={54} fill={PAL[(i + 4) % 5][0]} light={PAL[(i + 4) % 5][1]} />)}
        <g stroke={INK} strokeOpacity=".75" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M900 470 V316 H996 V470 Z" fill="#D8D0F2" /><path d="M900 316 l22 -12 h96 l-22 12 z" fill="#EFEAFB" /><path d="M996 470 l22 -12 V304 l-22 12 z" fill="#B8AEDD" />
          <g fill="#FFB27A">{[0, 1, 2].map((r) => [0, 1, 2, 3].map((q) => <rect key={`${r}${q}`} x={908 + q * 19} y={340 + r * 28} width="13" height="12" rx="2" opacity={(r + q) % 3 === 0 ? 0.35 : 0.95} />))}</g>
          <path d="M920 304 V262 H976 V304" fill="#C9BFEA" /><path d="M932 262 v-48" strokeWidth="3" /><circle cx="932" cy="210" r="7" fill="#FF6A1F" />
        </g>
        <g fill="#FF6A1F" opacity=".9">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <circle key={i} cx={470 + i * 70} cy={502} r="4" />)}</g>
        <path d="M1082 540 C 1100 556, 1116 552, 1140 540" fill="none" stroke={INK} strokeOpacity=".7" strokeWidth="2.4" />
      </motion.g>

      {/* near layer: water, waves, reflection */}
      <motion.g style={par(near)}>
        <rect x="0" y="568" width="1600" height="420" fill="url(#h-sea)" />
        <g opacity=".35"><path d="M320 580 h760 l-16 90 h-720 z" fill="#000" /><rect x="320" y="580" width="760" height="4" fill="#FF6A1F" /><rect x="880" y="590" width="150" height="40" fill="#FFB27A" opacity=".35" /></g>
        {[0, 1, 2].map((r) => (
          <motion.g key={r} fill="none" stroke="#fff" strokeOpacity={0.2 - r * 0.04} strokeWidth="2.4" strokeLinecap="round"
            animate={reduce ? undefined : { x: [0, r % 2 ? -46 : 46, 0] }} transition={{ duration: 9 + r * 2, repeat: Infinity, ease: "easeInOut" }}>
            {Array.from({ length: 9 }).map((_, i) => <path key={i} d={`M${-60 + i * 210 + r * 70} ${600 + r * 42} q26 -9 52 0 t52 0 t52 0 t52 0`} />)}
          </motion.g>
        ))}
      </motion.g>
      </g>
    </svg>
  );
}
