import React from 'react'
import { motion } from 'framer-motion'
import {
  GravMascot,
  AdaMascot,
  PixelMascot,
  CipherMascot,
  ScoutMascot,
  MascotId,
  MascotState,
  MascotBubbleData,
} from './MascotFamily.js'
import { Disc3, BookOpen, Terminal, Palette, Compass, MessageSquare } from 'lucide-react'

export interface StudioSceneProps {
  activeAgent: MascotId | null
  agentStates: Record<MascotId, MascotState>
  agentBubbles: Record<MascotId, MascotBubbleData | null>
  isReducedMotion: boolean
  onSelectAgent: (id: MascotId) => void
  onOpenMusicCorner: () => void
  onOpenQuickSummon: () => void
  onOpenAdaNotes?: () => void
  onOpenCipherTasks?: () => void
  onCoffeeSip?: () => void
  onPixelCanvas?: () => void
  onScoutObservatory?: () => void
}

export const StudioScene: React.FC<StudioSceneProps> = ({
  activeAgent,
  agentStates,
  agentBubbles,
  isReducedMotion,
  onSelectAgent,
  onOpenMusicCorner,
  onOpenQuickSummon,
  onOpenAdaNotes,
  onOpenCipherTasks,
  onCoffeeSip,
  onPixelCanvas,
  onScoutObservatory,
}) => {
  const [windowWidth, setWindowWidth] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  )

  React.useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const isCompact = windowWidth <= 1120

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: '#101214',
        userSelect: 'none',
      }}
    >
      {/* ── 1. ARCHITECTURAL STUDIO BACKGROUND (SVG ILLUSTRATION) ── */}
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1280 800"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <defs>
          {/* Sky Gradient through Arched Loft Windows */}
          <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0B0D11" />
            <stop offset="60%" stopColor="#141A24" />
            <stop offset="100%" stopColor="#1E2838" />
          </linearGradient>

          {/* Warm Studio Wall Gradient */}
          <linearGradient id="studioWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16191D" />
            <stop offset="70%" stopColor="#14171A" />
            <stop offset="100%" stopColor="#101214" />
          </linearGradient>

          {/* Polished Walnut Timber Floor Gradient */}
          <linearGradient id="studioFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1A140F" />
            <stop offset="40%" stopColor="#15100C" />
            <stop offset="100%" stopColor="#0E0A08" />
          </linearGradient>

          {/* Authentic Dark Walnut Grain Gradients */}
          <linearGradient id="walnutTimber" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2A1C14" />
            <stop offset="50%" stopColor="#22160F" />
            <stop offset="100%" stopColor="#160E0A" />
          </linearGradient>

          <linearGradient id="walnutDark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E140D" />
            <stop offset="100%" stopColor="#100A06" />
          </linearGradient>

          {/* Restrained Aged Brass Gradients */}
          <linearGradient id="agedBrass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E8C07D" />
            <stop offset="60%" stopColor="#B07D38" />
            <stop offset="100%" stopColor="#784E1C" />
          </linearGradient>

          {/* Archival Vellum Paper Gradient */}
          <linearGradient id="vellumPaper" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FAF7F0" />
            <stop offset="100%" stopColor="#EFE8D6" />
          </linearGradient>

          {/* Soft Ambient Light Cones */}
          <radialGradient id="deskLampGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F4A261" stopOpacity="0.22" />
            <stop offset="50%" stopColor="#D97736" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#101214" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="studyLampGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E8B87D" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#C8963E" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#101214" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="serverRackGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4A89C8" stopOpacity="0.18" />
            <stop offset="60%" stopColor="#3B82F6" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#101214" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* ── Studio Wall ── */}
        <rect x="0" y="0" width="1280" height="510" fill="url(#studioWall)" />

        {/* ── Architectural Wall-Floor Baseboard Molding in Dark Walnut ── */}
        <rect x="0" y="506" width="1280" height="8" fill="#1C140E" />
        <line x1="0" y1="506" x2="1280" y2="506" stroke="#2B1E16" strokeWidth="1.5" />
        <line x1="0" y1="514" x2="1280" y2="514" stroke="#100B07" strokeWidth="1.5" />

        {/* ── Floor Surface (Polished Dark Walnut Floorboards) ── */}
        <polygon points="0,514 1280,514 1280,800 0,800" fill="url(#studioFloor)" />
        {/* Floor Planks with Fine Joinery Ticks */}
        <line x1="0" y1="565" x2="1280" y2="565" stroke="#231912" strokeWidth="1" />
        <line x1="0" y1="625" x2="1280" y2="625" stroke="#1E150F" strokeWidth="1" />
        <line x1="0" y1="695" x2="1280" y2="695" stroke="#17100B" strokeWidth="1" />
        <line x1="0" y1="770" x2="1280" y2="770" stroke="#120D08" strokeWidth="1" />

        {/* ── Floor Structural Grounding Shadows ── */}
        <ellipse cx="640" cy="630" rx="200" ry="24" fill="#000000" opacity="0.55" />
        <ellipse cx="230" cy="640" rx="35" ry="8" fill="#000000" opacity="0.45" />
        <ellipse cx="1050" cy="640" rx="35" ry="8" fill="#000000" opacity="0.45" />

        {/* ── Loft Arched Windows (Night Sky with City/Stars) ── */}
        <g opacity="0.88">
          {/* Center Left Window */}
          <path
            d="M 360 80 Q 480 30 600 80 L 600 380 L 360 380 Z"
            fill="url(#nightSky)"
            stroke="#262C34"
            strokeWidth="3"
          />
          {/* Window Mullions */}
          <line x1="480" y1="55" x2="480" y2="380" stroke="#262C34" strokeWidth="2.5" />
          <line x1="360" y1="180" x2="600" y2="180" stroke="#262C34" strokeWidth="2" />
          <line x1="360" y1="280" x2="600" y2="280" stroke="#262C34" strokeWidth="2" />

          {/* Center Right Window */}
          <path
            d="M 680 80 Q 800 30 920 80 L 920 380 L 680 380 Z"
            fill="url(#nightSky)"
            stroke="#262C34"
            strokeWidth="3"
          />
          <line x1="800" y1="55" x2="800" y2="380" stroke="#262C34" strokeWidth="2.5" />
          <line x1="680" y1="180" x2="920" y2="180" stroke="#262C34" strokeWidth="2" />
          <line x1="680" y1="280" x2="920" y2="280" stroke="#262C34" strokeWidth="2" />

          {/* Distant Stars & Soft City Horizon with Ambient Twinkle */}
          <circle cx="430" cy="110" r="1.5" fill="#EDEAE3" opacity="0.8">
            {!isReducedMotion && <animate attributeName="opacity" values="0.3;0.9;0.3" dur="2.8s" repeatCount="indefinite" />}
          </circle>
          <circle cx="530" cy="90" r="1.2" fill="#EDEAE3" opacity="0.6">
            {!isReducedMotion && <animate attributeName="opacity" values="0.6;0.2;0.6" dur="3.4s" repeatCount="indefinite" />}
          </circle>
          <circle cx="400" cy="150" r="1" fill="#EDEAE3" opacity="0.5">
            {!isReducedMotion && <animate attributeName="opacity" values="0.2;0.8;0.2" dur="4s" repeatCount="indefinite" />}
          </circle>
          <circle cx="560" cy="140" r="1.5" fill="#EDEAE3" opacity="0.7">
            {!isReducedMotion && <animate attributeName="opacity" values="0.4;1;0.4" dur="2.5s" repeatCount="indefinite" />}
          </circle>
          <circle cx="740" cy="100" r="1.5" fill="#EDEAE3" opacity="0.8">
            {!isReducedMotion && <animate attributeName="opacity" values="0.8;0.3;0.8" dur="3.1s" repeatCount="indefinite" />}
          </circle>
          <circle cx="850" cy="120" r="1.2" fill="#EDEAE3" opacity="0.6">
            {!isReducedMotion && <animate attributeName="opacity" values="0.3;0.8;0.3" dur="3.7s" repeatCount="indefinite" />}
          </circle>
          <circle cx="880" cy="70" r="1" fill="#EDEAE3" opacity="0.5">
            {!isReducedMotion && <animate attributeName="opacity" values="0.5;1;0.5" dur="2.2s" repeatCount="indefinite" />}
          </circle>

          {/* Crescent Moon */}
          <path d="M 860 110 A 10 10 0 0 0 870 120 A 12 12 0 0 1 860 110 Z" fill="#FFE8A3" opacity="0.85" />

          {/* Distant Architectural Skyline Silhouette */}
          <rect x="380" y="320" width="30" height="60" fill="#0E1217" />
          <rect x="420" y="300" width="45" height="80" fill="#0A0E13" />
          <rect x="480" y="330" width="35" height="50" fill="#0E1217" />
          <rect x="530" y="310" width="40" height="70" fill="#0B0F14" />
          <rect x="700" y="310" width="45" height="70" fill="#0B0F14" />
          <rect x="760" y="295" width="38" height="85" fill="#090D11" />
          <rect x="815" y="325" width="42" height="55" fill="#0D1116" />
          <rect x="870" y="315" width="30" height="65" fill="#0B0F14" />
        </g>

        {/* ── PIXEL'S ARCHITECTURAL DRAFTING BOARD PERCH (#pixel-easel-perch) ── */}
        <g id="pixel-easel-perch">
          {/* Wall Cantilever Aged Brass Brackets */}
          <line x1="280" y1="280" x2="265" y2="316" stroke="#C8963E" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="360" y1="280" x2="375" y2="316" stroke="#C8963E" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="265" cy="316" r="3.5" fill="#E8C07D" stroke="#784E1C" strokeWidth="1" />
          <circle cx="375" cy="316" r="3.5" fill="#E8C07D" stroke="#784E1C" strokeWidth="1" />
          {/* Dark Walnut Drafting Board Shelf (12° tilted perspective) */}
          <polygon points="255,268 385,268 398,284 242,284" fill="url(#walnutTimber)" stroke="#3E2C1E" strokeWidth="1.5" />
          <polygon points="242,284 398,284 398,290 242,290" fill="url(#walnutDark)" />
          {/* Aged Brass Front Edge Lip & Adjustment Thumb-Knobs */}
          <line x1="244" y1="286" x2="396" y2="286" stroke="#D4A373" strokeWidth="1.5" opacity="0.9" />
          <circle cx="270" cy="287" r="2.5" fill="#E8C07D" />
          <circle cx="370" cy="287" r="2.5" fill="#E8C07D" />
          {/* Contact Shadow & Warm Task Glow */}
          <ellipse cx="320" cy="272" rx="46" ry="6" fill="#000000" opacity="0.65" />
          <ellipse cx="320" cy="270" rx="55" ry="16" fill="#FF7B72" opacity="0.08" />
        </g>

        {/* ── SCOUT'S ASTRONOMICAL OBSERVATORY PERCH (#scout-observatory-perch) ── */}
        <g id="scout-observatory-perch">
          {/* Wall Cantilever Aged Brass Brackets */}
          <line x1="920" y1="280" x2="905" y2="316" stroke="#C8963E" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="1000" y1="280" x2="1015" y2="316" stroke="#C8963E" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="905" cy="316" r="3.5" fill="#E8C07D" stroke="#784E1C" strokeWidth="1" />
          <circle cx="1015" cy="316" r="3.5" fill="#E8C07D" stroke="#784E1C" strokeWidth="1" />
          {/* Heavy Polished Walnut Window Sill */}
          <polygon points="895,268 1025,268 1038,284 882,284" fill="url(#walnutTimber)" stroke="#3E2C1E" strokeWidth="1.5" />
          <polygon points="882,284 1038,284 1038,290 882,290" fill="url(#walnutDark)" />
          {/* Brass Quadrant Meridian Arc & Compass Mounting */}
          <path d="M 910 286 A 24 24 0 0 1 934 262" stroke="#C8963E" strokeWidth="1.8" fill="none" />
          <line x1="884" y1="286" x2="1036" y2="286" stroke="#D4A373" strokeWidth="1.5" opacity="0.9" />
          <circle cx="910" cy="287" r="2.5" fill="#E8C07D" />
          <circle cx="1010" cy="287" r="2.5" fill="#E8C07D" />
          {/* Contact Shadow & Warm Amber Horizon Glow */}
          <ellipse cx="960" cy="272" rx="46" ry="6" fill="#000000" opacity="0.65" />
          <ellipse cx="960" cy="270" rx="55" ry="16" fill="#E9C46A" opacity="0.08" />
        </g>

        {/* ── ZONE 2: STUDY NOOK BOOKSHELF (POLISHED WALNUT & AGED BRASS VERTICAL SLICE) ── */}
        <g>
          {/* Bookshelf Framework in Dark Walnut */}
          <rect x="30" y="90" width="180" height="430" rx="4" fill="url(#walnutTimber)" stroke="#3D291D" strokeWidth="2.5" />
          <rect x="34" y="94" width="172" height="422" fill="#140D09" />

          {/* Shelves with Aged Brass Trim Bindings */}
          <rect x="34" y="160" width="172" height="8" fill="url(#walnutDark)" />
          <line x1="34" y1="168" x2="206" y2="168" stroke="#D4A373" strokeWidth="1.2" />

          <rect x="34" y="240" width="172" height="8" fill="url(#walnutDark)" />
          <line x1="34" y1="248" x2="206" y2="248" stroke="#D4A373" strokeWidth="1.2" />

          <rect x="34" y="320" width="172" height="8" fill="url(#walnutDark)" />
          <line x1="34" y1="328" x2="206" y2="328" stroke="#D4A373" strokeWidth="1.2" />

          <rect x="34" y="410" width="172" height="8" fill="url(#walnutDark)" />
          <line x1="34" y1="418" x2="206" y2="418" stroke="#D4A373" strokeWidth="1.2" />

          {/* Shelf 1 Books: Embossed Archival Leather with Gold-Leaf Spine Ribs */}
          <g>
            {/* Volume I: Crimson Morocco Leather */}
            <rect x="42" y="105" width="14" height="55" fill="#8B261D" rx="1.5" />
            <line x1="42" y1="112" x2="56" y2="112" stroke="#D4A373" strokeWidth="0.8" />
            <line x1="42" y1="148" x2="56" y2="148" stroke="#D4A373" strokeWidth="0.8" />

            {/* Volume II: Olive Green Calfskin */}
            <rect x="58" y="112" width="18" height="48" fill="#4B6043" rx="1.5" />
            <line x1="58" y1="120" x2="76" y2="120" stroke="#D4A373" strokeWidth="0.8" />

            {/* Volume III: Midnight Indigo */}
            <rect x="78" y="108" width="13" height="52" fill="#203047" rx="1.5" />
            <line x1="78" y1="115" x2="91" y2="115" stroke="#D4A373" strokeWidth="0.8" />

            {/* Volume IV: Sienna Binder */}
            <rect x="93" y="118" width="15" height="42" fill="#A0522D" rx="1.5" />

            {/* Volume V: Gilt-Stamped CS Folio */}
            <rect x="110" y="104" width="22" height="56" fill="#2E1F16" rx="1.5" stroke="#9E7B3B" strokeWidth="1" />
            <line x1="110" y1="112" x2="132" y2="112" stroke="#E8C07D" strokeWidth="1" />
            <line x1="110" y1="148" x2="132" y2="148" stroke="#E8C07D" strokeWidth="1" />

            {/* Hand-Turned Terracotta Herb Pot */}
            <rect x="156" y="136" width="18" height="24" rx="2" fill="#A25B34" />
            <circle cx="165" cy="132" r="8" fill="#5A7D68" />
          </g>

          {/* Shelf 2 Books: Systems, Math & Architecture */}
          <g>
            <rect x="42" y="180" width="20" height="60" fill="#23354C" rx="1.5" />
            <line x1="42" y1="188" x2="62" y2="188" stroke="#D4A373" strokeWidth="0.8" />
            <rect x="64" y="190" width="16" height="50" fill="#3D3028" rx="1.5" />
            <rect x="82" y="184" width="14" height="56" fill="#9C783E" rx="1.5" />
            <rect x="98" y="178" width="24" height="62" fill="#1C2E3D" rx="1.5" stroke="#5E7896" strokeWidth="0.8" />
            <rect x="124" y="188" width="15" height="52" fill="#3E5245" rx="1.5" />
            {/* Turned Brass Spherical Weight */}
            <circle cx="168" cy="216" r="11" fill="url(#agedBrass)" stroke="#784E1C" strokeWidth="1" />
          </g>

          {/* Shelf 3: Archival Parchment Scrolls & Folio Folders */}
          <g>
            <rect x="42" y="270" width="16" height="50" fill="#8C532A" rx="1.5" />
            {/* Rolled Parchment Scroll with Red Twine */}
            <rect x="60" y="262" width="22" height="58" rx="2" fill="url(#vellumPaper)" stroke="#C8B896" strokeWidth="1" />
            <line x1="60" y1="291" x2="82" y2="291" stroke="#A93226" strokeWidth="2" />
            <rect x="84" y="274" width="18" height="46" fill="#3E5245" rx="1.5" />
            <rect x="104" y="268" width="30" height="52" fill="#241B15" rx="1.5" stroke="#684832" strokeWidth="1" />
          </g>

          {/* Ambient Study Lamp Warm Pool */}
          <ellipse cx="230" cy="460" rx="160" ry="110" fill="url(#studyLampGlow)" />
        </g>

        {/* ── ADA'S LIBRARY STUDY DECK & ARCHIVAL FOLIO PERCH (#ada-study-deck) ── */}
        <g id="ada-study-deck">
          {/* Turned Fluted Brass Support Pillar down to floor baseboard */}
          <rect x="226" y="546" width="8" height="94" fill="#18130E" stroke="#2B1E14" strokeWidth="1" />
          <line x1="230" y1="546" x2="230" y2="640" stroke="#C8963E" strokeWidth="2" />
          <circle cx="230" cy="640" r="5" fill="#E8C07D" />
          {/* Solid Dark Walnut Study Deck Surface */}
          <polygon points="155,520 305,520 322,546 138,546" fill="url(#walnutTimber)" stroke="#3E2C1E" strokeWidth="1.8" />
          <polygon points="138,546 322,546 322,554 138,554" fill="url(#walnutDark)" />
          <line x1="141" y1="550" x2="319" y2="550" stroke="#D4A373" strokeWidth="1.4" opacity="0.9" />
          {/* Stacked Archival Vellum Folios with Mathematical Notation */}
          <polygon points="186,524 274,524 280,538 180,538" fill="url(#vellumPaper)" stroke="#D5CCA8" strokeWidth="1" />
          <line x1="194" y1="529" x2="264" y2="529" stroke="#544B40" strokeWidth="1" strokeDasharray="3 2" />
          <line x1="190" y1="534" x2="256" y2="534" stroke="#544B40" strokeWidth="1" strokeDasharray="4 2" />
          {/* Turned Brass Desk Corner Finials */}
          <circle cx="155" cy="520" r="3" fill="#E8C07D" />
          <circle cx="305" cy="520" r="3" fill="#E8C07D" />
          {/* Contact Shadow & Warm Sage Task Glow */}
          <ellipse cx="230" cy="530" rx="52" ry="7" fill="#000000" opacity="0.65" />
          <ellipse cx="230" cy="526" rx="65" ry="18" fill="#81B29A" opacity="0.09" />
        </g>

        {/* ── ZONE 4: SERVER MATRIX & TERMINAL (RIGHT WALL) ── */}
        <g>
          {/* Server Rack Cabinet */}
          <rect x="1070" y="120" width="170" height="420" rx="6" fill="#14181D" stroke="#252C34" strokeWidth="2.5" />
          {/* Server Unit 1 */}
          <rect x="1080" y="140" width="150" height="36" rx="3" fill="#1C2229" stroke="#2B343F" strokeWidth="1" />
          <circle cx="1096" cy="158" r="3" fill="#81B29A">
            {!isReducedMotion && <animate attributeName="opacity" values="0.4;1;0.4" dur="1.8s" repeatCount="indefinite" />}
          </circle>
          <circle cx="1108" cy="158" r="3" fill="#4A89C8">
            {!isReducedMotion && <animate attributeName="opacity" values="1;0.3;1" dur="2.4s" repeatCount="indefinite" />}
          </circle>
          <line x1="1130" y1="158" x2="1210" y2="158" stroke="#323C47" strokeWidth="2" strokeDasharray="4 2" />

          {/* Server Unit 2 */}
          <rect x="1080" y="188" width="150" height="36" rx="3" fill="#1C2229" stroke="#2B343F" strokeWidth="1" />
          <circle cx="1096" cy="206" r="3" fill="#81B29A">
            {!isReducedMotion && <animate attributeName="opacity" values="0.9;0.3;0.9" dur="1.5s" repeatCount="indefinite" />}
          </circle>
          <circle cx="1108" cy="206" r="3" fill="#E9C46A">
            {!isReducedMotion && <animate attributeName="opacity" values="0.3;0.9;0.3" dur="2.1s" repeatCount="indefinite" />}
          </circle>
          <line x1="1130" y1="206" x2="1210" y2="206" stroke="#323C47" strokeWidth="2" strokeDasharray="4 2" />

          {/* Server Unit 3 (Storage Array) */}
          <rect x="1080" y="236" width="150" height="54" rx="3" fill="#181D23" stroke="#2B343F" strokeWidth="1" />
          <rect x="1092" y="248" width="20" height="30" rx="1.5" fill="#252D37" />
          <rect x="1118" y="248" width="20" height="30" rx="1.5" fill="#252D37" />
          <rect x="1144" y="248" width="20" height="30" rx="1.5" fill="#252D37" />
          <rect x="1170" y="248" width="20" height="30" rx="1.5" fill="#252D37" />
          <circle cx="1210" cy="255" r="2.5" fill="#4A89C8">
            {!isReducedMotion && <animate attributeName="opacity" values="0.3;1;0.3" dur="0.9s" repeatCount="indefinite" />}
          </circle>
          <circle cx="1210" cy="265" r="2.5" fill="#81B29A">
            {!isReducedMotion && <animate attributeName="opacity" values="1;0.4;1" dur="1.2s" repeatCount="indefinite" />}
          </circle>

          {/* Server Unit 4 (Telemetry Monitor) */}
          <rect x="1080" y="302" width="150" height="42" rx="3" fill="#0F1318" stroke="#2B343F" strokeWidth="1" />
          <path d="M 1095 323 L 1120 323 L 1128 313 L 1136 333 L 1144 323 L 1210 323" stroke="#4A89C8" strokeWidth="1.5" fill="none" />

          {/* Cable Conduit Bundle descending to floor */}
          <path d="M 1120 450 C 1120 540 1060 560 1020 580" stroke="#1D2228" strokeWidth="6" fill="none" />
          <path d="M 1140 450 C 1140 550 1080 570 1040 590" stroke="#2A313A" strokeWidth="4" fill="none" />

          {/* Server Glow Cone */}
          <ellipse cx="1060" cy="460" rx="160" ry="110" fill="url(#serverRackGlow)" />
        </g>

        {/* ── CIPHER'S SERVER CONSOLE PLATFORM (#cipher-console-platform) ── */}
        <g id="cipher-console-platform">
          {/* Cast Iron Heavy Platform Leg */}
          <rect x="1046" y="546" width="8" height="94" fill="#14181D" stroke="#252C34" strokeWidth="1" />
          <line x1="1050" y1="546" x2="1050" y2="640" stroke="#788694" strokeWidth="2" />
          <circle cx="1050" cy="640" r="5" fill="#3D4956" />
          {/* Heavy Cast Iron & Basalt Slate Console Deck */}
          <polygon points="975,520 1125,520 1142,546 958,546" fill="#181D23" stroke="#2D3642" strokeWidth="1.8" />
          <polygon points="958,546 1142,546 1142,554 958,554" fill="#12161A" />
          {/* Aged Brass Cable Clamp & Articulated Cable to Rack */}
          <path d="M 1090 538 C 1110 538 1115 500 1120 450" stroke="#1D2228" strokeWidth="5" fill="none" />
          <path d="M 1090 538 C 1110 538 1115 500 1120 450" stroke="#2E3742" strokeWidth="3" fill="none" />
          <rect x="1084" y="534" width="12" height="8" rx="2" fill="#C8963E" stroke="#784E1C" strokeWidth="1" />
          {/* Circular Analog Dial Gauge */}
          <circle cx="1005" cy="536" r="6" fill="#EDEAE3" stroke="#C8963E" strokeWidth="1.5" />
          <line x1="1005" y1="536" x2="1007" y2="532" stroke="#A93226" strokeWidth="1.2" />
          {/* Contact Shadow & Telemetry Cyan Glow */}
          <ellipse cx="1050" cy="530" rx="52" ry="7" fill="#000000" opacity="0.65" />
          <ellipse cx="1050" cy="526" rx="65" ry="18" fill="#4A89C8" opacity="0.09" />
        </g>

        {/* ── CENTRAL ERGONOMIC STUDIO DESK (GRAV'S WORKSTATION) ── */}
        <g>
          {/* Main Walnut Desk Surface */}
          <polygon
            points="460,520 820,520 880,630 400,630"
            fill="#232930"
            stroke="#343D48"
            strokeWidth="2.5"
          />
          {/* Desk Bevel Edge */}
          <polygon points="400,630 880,630 880,642 400,642" fill="#191E24" />

          {/* Sturdy Steel Desk Legs */}
          <rect x="420" y="642" width="14" height="110" fill="#14171A" stroke="#252A30" strokeWidth="1.5" />
          <rect x="846" y="642" width="14" height="110" fill="#14171A" stroke="#252A30" strokeWidth="1.5" />

          {/* Center Desk Ultrawide Curved Monitor */}
          <path
            d="M 520 440 Q 640 430 760 440 L 760 520 Q 640 514 520 520 Z"
            fill="#0E1114"
            stroke="#2E3640"
            strokeWidth="2"
          />
          {/* Curved Screen Display Glow (Code / Studio Interface) */}
          <path
            d="M 526 445 Q 640 436 754 445 L 754 513 Q 640 508 526 513 Z"
            fill="#14181D"
          />
          {/* Subtle Code Lines on Monitor */}
          <line x1="540" y1="460" x2="620" y2="460" stroke="#81B29A" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <line x1="550" y1="472" x2="660" y2="472" stroke="#F4A261" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <line x1="550" y1="484" x2="600" y2="484" stroke="#4A89C8" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <line x1="540" y1="496" x2="640" y2="496" stroke="#9DA3A8" strokeWidth="2" strokeLinecap="round" opacity="0.7" />

          {/* Monitor Stand Base */}
          <polygon points="620,520 660,520 670,545 610,545" fill="#1A1E24" stroke="#283039" strokeWidth="1.5" />

          {/* Mechanical Keyboard with Key Grid */}
          <polygon points="560,560 720,560 730,595 550,595" fill="#191D22" stroke="#2C343E" strokeWidth="1.5" />
          <rect x="570" y="566" width="140" height="22" rx="2" fill="#242B33" />

          {/* Desk Lamp on Left Side */}
          <path d="M 460 540 L 470 480 L 495 480" stroke="#D97736" strokeWidth="3" strokeLinecap="round" fill="none" />
          <polygon points="490,470 515,465 520,490 495,490" fill="#F4A261" />

          {/* Steaming Ceramic Coffee Mug on Right Side */}
          <rect x="790" y="565" width="20" height="24" rx="3" fill="#EDEAE3" />
          <path d="M 810 570 C 816 570 816 582 810 582" stroke="#EDEAE3" strokeWidth="2" fill="none" />
          {/* Subtle Rising Steam with Fluid Animation */}
          <path d="M 796 558 Q 798 550 795 544" stroke="#9DA3A8" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.5">
            {!isReducedMotion && (
              <animate attributeName="opacity" values="0.2;0.8;0.2" dur="2.6s" repeatCount="indefinite" />
            )}
          </path>
          <path d="M 804 558 Q 806 548 803 540" stroke="#9DA3A8" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.5">
            {!isReducedMotion && (
              <animate attributeName="opacity" values="0.7;0.2;0.7" dur="3.2s" repeatCount="indefinite" />
            )}
          </path>

          {/* Central Desk Lamp Radial Glow */}
          <ellipse cx="640" cy="530" rx="220" ry="120" fill="url(#deskLampGlow)" />

          {/* Companion Scholar Riser & Brass Perch for Grav */}
          <g id="grav-scholar-perch">
            {/* Turned Brass Support Pillars anchored to desk frame */}
            <line x1="560" y1="412" x2="560" y2="445" stroke="#C8963E" strokeWidth="3" strokeLinecap="round" />
            <line x1="720" y1="412" x2="720" y2="445" stroke="#C8963E" strokeWidth="3" strokeLinecap="round" />
            <circle cx="560" cy="412" r="4" fill="#E8C07D" />
            <circle cx="720" cy="412" r="4" fill="#E8C07D" />
            {/* Walnut & Brass Inlaid Scholar Shelf */}
            <polygon points="510,404 770,404 785,418 495,418" fill="#1C2127" stroke="#2D3642" strokeWidth="1.5" />
            <polygon points="495,418 785,418 785,424 495,424" fill="#14181E" />
            <line x1="498" y1="421" x2="782" y2="421" stroke="#D4A373" strokeWidth="1.2" opacity="0.85" />
            {/* Warm Perch Contact Glow & Shadow */}
            <ellipse cx="640" cy="416" rx="65" ry="7" fill="#000000" opacity="0.65" />
            <ellipse cx="640" cy="412" rx="75" ry="14" fill="#FFA028" opacity="0.08" />
          </g>
        </g>
      </svg>

      {/* ── 2. INTERACTIVE MASCOT STATIONS & CLICKABLE ZONES ── */}

      {/* ── ZONE 1: GRAV (CENTRAL DESK & SUMMON ANCHOR) ── */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '51.8%',
          transform: 'translate(-50%, -100%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          zIndex: 10,
        }}
      >
        <GravMascot
          state={agentStates.grav}
          bubble={agentBubbles.grav}
          isSelected={activeAgent === 'grav'}
          isReducedMotion={isReducedMotion}
          onClick={() => onSelectAgent('grav')}
          size="studio"
        />
      </div>

      {/* Talk with Grav summon pill positioned neatly between perch and monitor */}
      <button
        onClick={onOpenQuickSummon}
        className="studio-zone-btn"
        title="Talk with Grav (Alt+Space)"
        style={{
          position: 'absolute',
          left: '50%',
          top: '53.6%',
          transform: 'translateX(-50%)',
          zIndex: 11,
          background: 'rgba(28, 32, 37, 0.9)',
          border: '1px solid rgba(244, 162, 97, 0.45)',
          borderRadius: '16px',
          padding: '3px 10px',
          fontSize: '10.5px',
          color: '#F4A261',
          display: 'flex',
          alignItems: 'center',
          gap: '5px',
          cursor: 'pointer',
          backdropFilter: 'blur(6px)',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
          transition: 'all 0.15s ease',
        }}
      >
        <MessageSquare size={11} />
        <span>Talk with Grav</span>
      </button>

      {/* ── ZONE 2: ADA (STUDY & KNOWLEDGE NOOK - LOWER LEFT) ── */}
      <div
        style={{
          position: 'absolute',
          left: '18%',
          top: '58%',
          transform: 'translate(-50%, -50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          zIndex: 10,
        }}
      >
        <AdaMascot
          state={agentStates.ada}
          bubble={agentBubbles.ada}
          isSelected={activeAgent === 'ada'}
          isReducedMotion={isReducedMotion}
          onClick={() => onSelectAgent('ada')}
          size="studio"
        />
        <div
          onClick={() => onSelectAgent('ada')}
          style={{
            marginTop: '4px',
            padding: '3px 8px',
            borderRadius: '12px',
            background: 'rgba(20, 26, 22, 0.85)',
            border: '1px solid rgba(129, 178, 154, 0.35)',
            fontSize: '10.5px',
            color: '#81B29A',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
          }}
        >
          <BookOpen size={11} />
          <span>Study & Notes</span>
        </div>
      </div>

      {/* ── ZONE 3: PIXEL (DESIGN & UI BOARD - UPPER LEFT) ── */}
      <div
        style={{
          position: 'absolute',
          left: '25%',
          top: '26%',
          transform: 'translate(-50%, -50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          zIndex: 10,
        }}
      >
        <PixelMascot
          state={agentStates.pixel}
          bubble={agentBubbles.pixel}
          isSelected={activeAgent === 'pixel'}
          isReducedMotion={isReducedMotion}
          onClick={() => onSelectAgent('pixel')}
          size="studio"
        />
        <div
          onClick={() => onSelectAgent('pixel')}
          style={{
            marginTop: '4px',
            padding: '3px 8px',
            borderRadius: '12px',
            background: 'rgba(30, 20, 25, 0.85)',
            border: '1px solid rgba(255, 123, 114, 0.35)',
            fontSize: '10.5px',
            color: '#FF7B72',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
          }}
        >
          <Palette size={11} />
          <span>Visual & UI</span>
        </div>
      </div>

      {/* ── ZONE 4: CIPHER (SERVER & TERMINAL - LOWER RIGHT) ── */}
      <div
        style={{
          position: 'absolute',
          right: '18%',
          top: '58%',
          transform: 'translate(50%, -50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          zIndex: 10,
        }}
      >
        <CipherMascot
          state={agentStates.cipher}
          bubble={agentBubbles.cipher}
          isSelected={activeAgent === 'cipher'}
          isReducedMotion={isReducedMotion}
          onClick={() => onSelectAgent('cipher')}
          size="studio"
        />
        <div
          onClick={() => onSelectAgent('cipher')}
          style={{
            marginTop: '4px',
            padding: '3px 8px',
            borderRadius: '12px',
            background: 'rgba(18, 25, 34, 0.85)',
            border: '1px solid rgba(74, 137, 200, 0.35)',
            fontSize: '10.5px',
            color: '#4A89C8',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
          }}
        >
          <Terminal size={11} />
          <span>Backend & DB</span>
        </div>
      </div>

      {/* ── ZONE 5: SCOUT (RESEARCH & ARCHIVE - UPPER RIGHT) ── */}
      <div
        style={{
          position: 'absolute',
          right: '25%',
          top: '26%',
          transform: 'translate(50%, -50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          zIndex: 10,
        }}
      >
        <ScoutMascot
          state={agentStates.scout}
          bubble={agentBubbles.scout}
          isSelected={activeAgent === 'scout'}
          isReducedMotion={isReducedMotion}
          onClick={() => onSelectAgent('scout')}
          size="studio"
        />
        <div
          onClick={() => onSelectAgent('scout')}
          style={{
            marginTop: '4px',
            padding: '3px 8px',
            borderRadius: '12px',
            background: 'rgba(30, 26, 18, 0.85)',
            border: '1px solid rgba(233, 196, 106, 0.35)',
            fontSize: '10.5px',
            color: '#E9C46A',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
          }}
        >
          <Compass size={11} />
          <span>Research</span>
        </div>
      </div>

      {/* ── ZONE 6: CHILL & MUSIC CORNER (BOTTOM RIGHT) ── */}
      <div
        onClick={onOpenMusicCorner}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onOpenMusicCorner()
          }
        }}
        aria-label="Chill Lounge and Vinyl Music Player Concept"
        style={{
          position: 'absolute',
          right: isCompact ? '16px' : '32px',
          bottom: isCompact ? '16px' : '24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCompact ? 'center' : 'flex-start',
          gap: isCompact ? '0' : '12px',
          padding: isCompact ? '4px' : '10px 16px',
          width: isCompact ? '40px' : 'auto',
          height: isCompact ? '40px' : 'auto',
          background: 'rgba(24, 27, 31, 0.88)',
          border: '1px solid #2B323B',
          borderRadius: isCompact ? '50%' : '14px',
          backdropFilter: 'blur(8px)',
          cursor: 'pointer',
          zIndex: 15,
          transition: 'transform 0.15s ease, border-color 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-2px)'
          e.currentTarget.style.borderColor = '#F4A261'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)'
          e.currentTarget.style.borderColor = '#2B323B'
        }}
      >
        {/* Animated Vinyl Record Graphic */}
        <motion.div
          animate={isReducedMotion ? {} : { rotate: 360 }}
          transition={isReducedMotion ? {} : { repeat: Infinity, duration: 6, ease: 'linear' }}
          style={{
            width: isCompact ? '28px' : '32px',
            height: isCompact ? '28px' : '32px',
            borderRadius: '50%',
            background: '#0F1215',
            border: '2px solid #242930',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            flexShrink: 0,
          }}
        >
          <Disc3 size={isCompact ? 24 : 28} color="#D97736" />
          <div
            style={{
              position: 'absolute',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#F4A261',
            }}
          />
        </motion.div>

        {!isCompact && (
          <div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: '#EDEAE3', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Lo-Fi Engineering Session</span>
              <span
                style={{
                  fontSize: '9px',
                  padding: '1px 5px',
                  borderRadius: '4px',
                  background: '#252A30',
                  color: '#F4A261',
                  fontWeight: 600,
                }}
              >
                CONCEPT
              </span>
            </div>
            <div style={{ fontSize: '10px', color: '#8E949B', marginTop: '2px' }}>
              Chill Corner • Click to inspect player
            </div>
          </div>
        )}
      </div>

      {/* ── INTERACTIVE STUDIO PROP HOTSPOTS ── */}

      {/* Coffee Mug on Grav's Desk */}
      <button
        onClick={onCoffeeSip}
        className="studio-prop-hotspot"
        aria-label="Steaming Coffee Mug on Grav's desk"
        title="Steaming Coffee Mug (Click for fresh brew)"
        style={{
          position: 'absolute',
          left: '62.2%',
          top: '70.8%',
          width: '34px',
          height: '38px',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          zIndex: 12,
          borderRadius: '6px',
        }}
      />

      {/* Bookshelf Study Hub Shortcut */}
      <button
        onClick={onOpenAdaNotes}
        className="studio-prop-hotspot"
        aria-label="Bookshelf Study Hub"
        title="Bookshelf Study Nook (Click to open Course Notes)"
        style={{
          position: 'absolute',
          left: '2.5%',
          top: '14%',
          width: '13%',
          height: '46%',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          zIndex: 8,
          borderRadius: '8px',
        }}
      />

      {/* Server Matrix Cabinet Shortcut */}
      <button
        onClick={onOpenCipherTasks}
        className="studio-prop-hotspot"
        aria-label="Server Matrix Cabinet"
        title="Server Matrix Cabinet (Click to open Agenda)"
        style={{
          position: 'absolute',
          right: '2.5%',
          top: '16%',
          width: '13%',
          height: '46%',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          zIndex: 8,
          borderRadius: '8px',
        }}
      />
    </div>
  )
}
