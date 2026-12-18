import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sparkles, CheckCircle, AlertCircle, Clock, Volume2 } from 'lucide-react'

export type MascotId = 'grav' | 'ada' | 'pixel' | 'cipher' | 'scout'

export type MascotState =
  | 'idle'
  | 'attentive'
  | 'working'
  | 'waiting_permission'
  | 'success'
  | 'error'
  | 'speaking'

export interface MascotBubbleData {
  text: string
  kind?: 'info' | 'success' | 'warning' | 'error'
  category?: 'work' | 'decorative' | 'system'
  timestamp?: number
}

export const MASCOT_REGISTRY: Record<MascotId, { name: string; role: string; color: string }> = {
  grav: { name: 'Grav', role: 'Companion & Coordinator', color: '#F4A261' },
  ada: { name: 'Ada', role: 'Study & Coursework Specialist', color: '#81B29A' },
  pixel: { name: 'Pixel', role: 'Visual & UI Design Specialist', color: '#FF7B72' },
  cipher: { name: 'Cipher', role: 'Backend, Systems & DB Specialist', color: '#4A89C8' },
  scout: { name: 'Scout', role: 'Research & Source Specialist', color: '#E9C46A' },
}

interface MascotProps {
  state: MascotState
  bubble: MascotBubbleData | null
  isSelected: boolean
  isReducedMotion: boolean
  onClick: () => void
  size?: 'standard' | 'studio'
}

/**
 * Shared Speech / Activity Bubble Component
 * Displays genuine runtime events above mascot heads with subtle pointer tail.
 */
export const ActivityBubble: React.FC<{
  bubble: MascotBubbleData | null
  agentName: string
  color: string
}> = ({ bubble, agentName, color }) => {
  if (!bubble) return null

  const getIcon = () => {
    switch (bubble.kind) {
      case 'success':
        return <CheckCircle size={12} color="#81B29A" />
      case 'warning':
        return <Clock size={12} color="#F4A261" />
      case 'error':
        return <AlertCircle size={12} color="#E76F51" />
      default:
        return <Sparkles size={12} color={color} />
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.92 }}
        transition={{ type: 'spring', damping: 20, stiffness: 300 }}
        style={{
          position: 'absolute',
          bottom: '100%',
          left: '50%',
          transform: 'translateX(-50%)',
          marginBottom: '10px',
          zIndex: 40,
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        <div
          style={{
            background: 'rgba(24, 27, 30, 0.96)',
            backdropFilter: 'blur(8px)',
            border: `1px solid ${color}66`,
            boxShadow: `0 8px 24px rgba(0, 0, 0, 0.45), 0 0 12px ${color}22`,
            borderRadius: '10px',
            padding: '6px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            color: '#EDEAE3',
            fontSize: '11.5px',
            fontWeight: 500,
            letterSpacing: '0.01em',
          }}
        >
          {getIcon()}
          <span>{bubble.text}</span>
        </div>
        {/* Pointer downward tail */}
        <div
          style={{
            width: 0,
            height: 0,
            borderLeft: '5px solid transparent',
            borderRight: '5px solid transparent',
            borderTop: `6px solid ${color}66`,
            margin: '0 auto',
          }}
        />
      </motion.div>
    </AnimatePresence>
  )
}

/**
 * Cartographic SVG Emblem for each Portolan Specialist Companion.
 * Replaces legacy deleted bitmap mascot assets with crisp vector geometry.
 */
export const CompanionEmblem: React.FC<{
  readonly id: MascotId
  readonly size?: number
  readonly color?: string
  readonly isSelected?: boolean
}> = ({ id, size = 24, color, isSelected = false }) => {
  const accent = color || MASCOT_REGISTRY[id].color
  const glowFilter = isSelected
    ? `drop-shadow(0 0 10px ${accent}99)`
    : `drop-shadow(0 4px 10px rgba(0, 0, 0, 0.35))`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ display: 'block', filter: glowFilter }}
    >
      <circle cx="24" cy="24" r="21" stroke={accent} strokeWidth="2" strokeOpacity="0.85" fill={`${accent}14`} />
      <circle cx="24" cy="24" r="16" stroke={accent} strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.45" />
      {id === 'grav' && (
        <>
          <polygon points="24,8 28,20 40,24 28,28 24,40 20,28 8,24 20,20" stroke={accent} strokeWidth="2" fill={`${accent}33`} />
          <circle cx="24" cy="24" r="3.5" fill={accent} />
        </>
      )}
      {id === 'ada' && (
        <>
          <path d="M13 15c3-2 7-2 11 1 4-3 8-3 11-1v18c-3-2-7-2-11 1-4-3-8-3-11-1V15z" stroke={accent} strokeWidth="2" fill={`${accent}28`} />
          <line x1="24" y1="16" x2="24" y2="34" stroke={accent} strokeWidth="1.8" />
        </>
      )}
      {id === 'pixel' && (
        <>
          <polygon points="24,9 39,24 24,39 9,24" stroke={accent} strokeWidth="2" fill={`${accent}2A`} />
          <polygon points="24,16 32,24 24,32 16,24" stroke={accent} strokeWidth="1.5" fill={`${accent}55`} />
        </>
      )}
      {id === 'cipher' && (
        <>
          <polygon points="24,9 37,16.5 37,31.5 24,39 11,31.5 11,16.5" stroke={accent} strokeWidth="2" fill={`${accent}28`} />
          <circle cx="24" cy="24" r="4.5" stroke={accent} strokeWidth="2" />
        </>
      )}
      {id === 'scout' && (
        <>
          <circle cx="24" cy="24" r="10" stroke={accent} strokeWidth="2" fill={`${accent}22`} />
          <polygon points="24,14 27,24 24,34 21,24" fill={accent} />
        </>
      )}
    </svg>
  )
}

/**
 * 1. GRAV — Studio Lead & Astrolabe Lynx (Owner Approved Visual Identity)
 * Silhouette: Lithe charcoal lynx with tall tufted ears, warm amber eyes, curled tail, brass forehead astrolabe, and glowing chest lantern-heart.
 */
export const GravMascot: React.FC<MascotProps> = ({
  state,
  bubble,
  isSelected,
  isReducedMotion,
  onClick,
  size = 'standard',
}) => {
  const isStudio = size === 'studio'
  const containerW = isStudio ? '124px' : '90px'
  const containerH = isStudio ? '160px' : '110px'
  const bodyW = isStudio ? '118px' : '74px'
  const bodyH = isStudio ? '158px' : '98px'
  const headW = isStudio ? '79px' : '50px'
  const shadowW = isStudio ? '106px' : '64px'
  const heartTop = isStudio ? '79px' : '49px'
  const heartLeft = isStudio ? '67px' : '42px'
  const heartSize = isStudio ? '15px' : '10px'

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      aria-label="Grav: Astrolabe Lynx Studio Lead and Companion"
      style={{
        position: 'relative',
        width: containerW,
        height: containerH,
        cursor: 'pointer',
        outline: 'none',
        userSelect: 'none',
      }}
    >
      <ActivityBubble bubble={bubble} agentName="Grav" color="#F4A261" />

      {/* Mascot Hover/Selection Glow Indicator */}
      {isSelected && (
        <div
          style={{
            position: 'absolute',
            inset: isStudio ? '-14px' : '-10px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(244,162,97,0.28) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Sitting Astrolabe Lynx Character Container */}
      <motion.div
        animate={
          isReducedMotion
            ? {}
            : state === 'working'
            ? { y: [0, -3.5, 0], rotate: [0, 1, -1, 0] }
            : state === 'attentive'
            ? { y: -6, scale: 1.03 }
            : state === 'speaking'
            ? { y: [0, -2.5, 0] }
            : { y: [0, -3, 0] }
        }
        transition={
          isReducedMotion
            ? {}
            : {
                repeat: Infinity,
                duration: state === 'working' ? 1.4 : state === 'speaking' ? 2 : 4,
                ease: 'easeInOut',
              }
        }
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          position: 'relative',
        }}
      >
        {/* Grounding Contact Shadow */}
        <div
          style={{
            position: 'absolute',
            bottom: '2px',
            width: shadowW,
            height: isStudio ? '14px' : '10px',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse, rgba(0, 0, 0, 0.55) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        {/* Full-Body Sitting Astrolabe Lynx */}
        <div
          style={{
            position: 'relative',
            width: bodyW,
            height: bodyH,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
          }}
        >
          <div
            role="img"
            aria-label="Grav Astrolabe Lynx"
            style={{
              width: bodyW,
              height: bodyH,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CompanionEmblem id="grav" size={isStudio ? 84 : 56} isSelected={isSelected} />
          </div>

          {/* Dynamic State Pulse Indicator */}
          {state !== 'idle' && (
            <motion.div
              key={state}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{
                position: 'absolute',
                top: isStudio ? '14px' : '10px',
                right: isStudio ? '12px' : '8px',
                width: isStudio ? '10px' : '8px',
                height: isStudio ? '10px' : '8px',
                borderRadius: '50%',
                backgroundColor: state === 'error' ? '#E76F51' : '#F4A261',
                boxShadow: '0 0 8px rgba(244, 162, 97, 0.8)',
                pointerEvents: 'none',
                zIndex: 6,
              }}
            />
          )}

          {/* Illuminated Amber Lantern-Heart on Chest */}
          <motion.div
            animate={
              isReducedMotion
                ? { opacity: 0.85 }
                : state === 'speaking'
                ? { opacity: [0.7, 1, 0.7], scale: [1, 1.3, 1] }
                : state === 'working'
                ? { opacity: [0.55, 0.95, 0.55], scale: [1, 1.15, 1] }
                : { opacity: [0.75, 0.95, 0.75], scale: [1, 1.08, 1] }
            }
            transition={{
              repeat: Infinity,
              duration: state === 'speaking' ? 1.2 : 2.8,
              ease: 'easeInOut',
            }}
            style={{
              position: 'absolute',
              top: heartTop,
              left: heartLeft,
              width: heartSize,
              height: heartSize,
              borderRadius: '50%',
              background: 'radial-gradient(circle, #FFA028 0%, #F4A261 65%, transparent 100%)',
              boxShadow: isStudio
                ? '0 0 14px #FFA028, 0 0 24px rgba(244, 162, 97, 0.6)'
                : '0 0 10px #FFA028, 0 0 16px rgba(244, 162, 97, 0.55)',
              pointerEvents: 'none',
              zIndex: 10,
            }}
          />
        </div>
      </motion.div>

      {/* Name Pill Tag (standard mode) */}
      {!isStudio && (
        <div
          style={{
            textAlign: 'center',
            marginTop: '2px',
            fontSize: '11px',
            fontWeight: 600,
            color: isSelected ? '#F4A261' : '#B0B8C0',
            letterSpacing: '0.04em',
          }}
        >
          Grav
        </div>
      )}
    </div>
  )
}

/**
 * 2. ADA — Study Guardian & Origami Scholar Owl
 * Silhouette: Ivory-and-navy origami owl with round brass spectacles.
 */
export const AdaMascot: React.FC<MascotProps> = ({
  state,
  bubble,
  isSelected,
  isReducedMotion,
  onClick,
  size = 'standard',
}) => {
  const isStudio = size === 'studio'
  const containerW = isStudio ? '108px' : '84px'
  const containerH = isStudio ? '146px' : '110px'
  const bodyW = isStudio ? '96px' : '72px'
  const bodyH = isStudio ? '124px' : '93px'
  const shadowW = isStudio ? '84px' : '62px'

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      aria-label="Ada: Study Guardian and Origami Scholar Owl"
      style={{
        position: 'relative',
        width: containerW,
        height: containerH,
        cursor: 'pointer',
        outline: 'none',
        userSelect: 'none',
      }}
    >
      <ActivityBubble bubble={bubble} agentName="Ada" color="#81B29A" />

      {isSelected && (
        <div
          style={{
            position: 'absolute',
            inset: isStudio ? '-12px' : '-8px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(129,178,154,0.28) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
      )}

      <motion.div
        animate={
          isReducedMotion
            ? {}
            : state === 'working'
            ? { y: [0, -3.5, 0], rotate: [0, -1, 1, 0] }
            : state === 'attentive'
            ? { y: -5, scale: 1.02 }
            : state === 'speaking'
            ? { y: [0, -2.5, 0] }
            : state === 'success'
            ? { y: [0, -6, 0], scale: [1, 1.03, 1] }
            : { y: [0, -3, 0] }
        }
        transition={
          isReducedMotion
            ? {}
            : {
                repeat: Infinity,
                duration: state === 'working' ? 1.6 : state === 'speaking' ? 2 : 4.2,
                ease: 'easeInOut',
              }
        }
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          position: 'relative',
        }}
      >
        {/* Grounding Contact Shadow */}
        <div
          style={{
            position: 'absolute',
            bottom: '2px',
            width: shadowW,
            height: isStudio ? '12px' : '9px',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse, rgba(0, 0, 0, 0.55) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        {/* Full-Body Illustrated Origami Scholar Owl */}
        <div
          style={{
            position: 'relative',
            width: bodyW,
            height: bodyH,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
          }}
        >
          <div
            role="img"
            aria-label="Ada Origami Scholar Owl"
            style={{
              width: bodyW,
              height: bodyH,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CompanionEmblem id="ada" size={isStudio ? 84 : 56} isSelected={isSelected} />
          </div>

          {/* State Indicator Accent Badge */}
          {state !== 'idle' && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              style={{
                position: 'absolute',
                top: isStudio ? '14px' : '10px',
                right: isStudio ? '12px' : '8px',
                width: isStudio ? '10px' : '8px',
                height: isStudio ? '10px' : '8px',
                borderRadius: '50%',
                background:
                  state === 'error'
                    ? '#E76F51'
                    : state === 'waiting_permission'
                    ? '#F4A261'
                    : state === 'success'
                    ? '#81B29A'
                    : '#81B29A',
                boxShadow:
                  state === 'error'
                    ? '0 0 8px #E76F51'
                    : state === 'waiting_permission'
                    ? '0 0 8px #F4A261'
                    : '0 0 8px #81B29A',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      </motion.div>

      {!isStudio && (
        <div
          style={{
            textAlign: 'center',
            marginTop: '2px',
            fontSize: '11px',
            fontWeight: 600,
            color: isSelected ? '#81B29A' : '#9DA3A8',
            letterSpacing: '0.04em',
          }}
        >
          ADA
        </div>
      )}
    </div>
  )
}

/**
 * 3. PIXEL — Frontend & Visual Specialist
 * Silhouette: Iridescent turquoise-and-coral chameleon with curled tail & handcrafted brass detailing.
 */
export const PixelMascot: React.FC<MascotProps> = ({
  state,
  bubble,
  isSelected,
  isReducedMotion,
  onClick,
  size = 'standard',
}) => {
  const isStudio = size === 'studio'
  const containerW = isStudio ? '108px' : '84px'
  const containerH = isStudio ? '146px' : '110px'
  const bodyW = isStudio ? '96px' : '72px'
  const bodyH = isStudio ? '124px' : '93px'
  const shadowW = isStudio ? '88px' : '66px'

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      aria-label="Pixel: Visual Design and Prismatic Chameleon"
      style={{
        position: 'relative',
        width: containerW,
        height: containerH,
        cursor: 'pointer',
        outline: 'none',
        userSelect: 'none',
      }}
    >
      <ActivityBubble bubble={bubble} agentName="Pixel" color="#FF7B72" />

      {isSelected && (
        <div
          style={{
            position: 'absolute',
            inset: isStudio ? '-12px' : '-8px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,123,114,0.28) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
      )}

      <motion.div
        animate={
          isReducedMotion
            ? {}
            : state === 'working'
            ? { y: [0, -4, 0], rotate: [0, 1.5, -1.5, 0] }
            : state === 'attentive'
            ? { y: -5, scale: 1.02 }
            : state === 'speaking'
            ? { y: [0, -2.5, 0] }
            : state === 'success'
            ? { y: [0, -6, 0], scale: [1, 1.03, 1] }
            : { y: [0, -3, 0] }
        }
        transition={
          isReducedMotion
            ? {}
            : {
                repeat: Infinity,
                duration: state === 'working' ? 1.5 : state === 'speaking' ? 2 : 3.8,
                ease: 'easeInOut',
              }
        }
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          position: 'relative',
        }}
      >
        {/* Grounding Contact Shadow */}
        <div
          style={{
            position: 'absolute',
            bottom: '2px',
            width: shadowW,
            height: isStudio ? '12px' : '9px',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse, rgba(0, 0, 0, 0.55) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        {/* Full-Body Illustrated Prismatic Chameleon */}
        <div
          style={{
            position: 'relative',
            width: bodyW,
            height: bodyH,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
          }}
        >
          <div
            role="img"
            aria-label="Pixel Prismatic Chameleon"
            style={{
              width: bodyW,
              height: bodyH,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CompanionEmblem id="pixel" size={isStudio ? 84 : 56} isSelected={isSelected} />
          </div>

          {/* State Indicator Accent Badge */}
          {state !== 'idle' && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              style={{
                position: 'absolute',
                top: isStudio ? '14px' : '10px',
                right: isStudio ? '12px' : '8px',
                width: isStudio ? '10px' : '8px',
                height: isStudio ? '10px' : '8px',
                borderRadius: '50%',
                background:
                  state === 'error'
                    ? '#E76F51'
                    : state === 'waiting_permission'
                    ? '#F4A261'
                    : state === 'success'
                    ? '#81B29A'
                    : '#FF7B72',
                boxShadow:
                  state === 'error'
                    ? '0 0 8px #E76F51'
                    : state === 'waiting_permission'
                    ? '0 0 8px #F4A261'
                    : '0 0 8px #FF7B72',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      </motion.div>

      {!isStudio && (
        <div
          style={{
            textAlign: 'center',
            marginTop: '2px',
            fontSize: '11px',
            fontWeight: 600,
            color: isSelected ? '#FF7B72' : '#9DA3A8',
            letterSpacing: '0.04em',
          }}
        >
          PIXEL
        </div>
      )}
    </div>
  )
}

/**
 * 4. CIPHER — Backend & Systems Specialist
 * Silhouette: Dark iron-and-copper mechanical beetle with rounded shell, articulated legs, brass antennae & large expressive optical eye.
 */
export const CipherMascot: React.FC<MascotProps> = ({
  state,
  bubble,
  isSelected,
  isReducedMotion,
  onClick,
  size = 'standard',
}) => {
  const isStudio = size === 'studio'
  const containerW = isStudio ? '128px' : '96px'
  const containerH = isStudio ? '136px' : '102px'
  const bodyW = isStudio ? '120px' : '90px'
  const bodyH = isStudio ? '100px' : '75px'
  const shadowW = isStudio ? '112px' : '84px'

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      aria-label="Cipher: Backend Systems and Mechanical Beetle"
      style={{
        position: 'relative',
        width: containerW,
        height: containerH,
        cursor: 'pointer',
        outline: 'none',
        userSelect: 'none',
      }}
    >
      <ActivityBubble bubble={bubble} agentName="Cipher" color="#4A89C8" />

      {isSelected && (
        <div
          style={{
            position: 'absolute',
            inset: isStudio ? '-12px' : '-8px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(74,137,200,0.28) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
      )}

      <motion.div
        animate={
          isReducedMotion
            ? {}
            : state === 'working'
            ? { y: [0, -2.5, 0] }
            : state === 'attentive'
            ? { y: -4, scale: 1.02 }
            : state === 'speaking'
            ? { y: [0, -2, 0] }
            : state === 'success'
            ? { y: [0, -5, 0], scale: [1, 1.03, 1] }
            : { y: [0, -2, 0] }
        }
        transition={
          isReducedMotion
            ? {}
            : {
                repeat: Infinity,
                duration: state === 'working' ? 1.4 : state === 'speaking' ? 1.8 : 4.4,
                ease: 'easeInOut',
              }
        }
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          position: 'relative',
        }}
      >
        {/* Grounding Contact Shadow under articulated legs */}
        <div
          style={{
            position: 'absolute',
            bottom: '2px',
            width: shadowW,
            height: isStudio ? '14px' : '10px',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse, rgba(0, 0, 0, 0.6) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        {/* Full-Body Illustrated Mechanical Beetle */}
        <div
          style={{
            position: 'relative',
            width: bodyW,
            height: bodyH,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
          }}
        >
          <div
            role="img"
            aria-label="Cipher Mechanical Beetle"
            style={{
              width: bodyW,
              height: bodyH,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CompanionEmblem id="cipher" size={isStudio ? 84 : 56} isSelected={isSelected} />
          </div>

          {/* Optical Eye Telemetry & State Indicator Accent */}
          {state !== 'idle' && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              style={{
                position: 'absolute',
                top: isStudio ? '12px' : '8px',
                right: isStudio ? '14px' : '10px',
                width: isStudio ? '10px' : '8px',
                height: isStudio ? '10px' : '8px',
                borderRadius: '50%',
                background:
                  state === 'error'
                    ? '#E76F51'
                    : state === 'waiting_permission'
                    ? '#F4A261'
                    : state === 'success'
                    ? '#81B29A'
                    : '#4A89C8',
                boxShadow:
                  state === 'error'
                    ? '0 0 8px #E76F51'
                    : state === 'waiting_permission'
                    ? '0 0 8px #F4A261'
                    : '0 0 8px #4A89C8',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      </motion.div>

      {!isStudio && (
        <div
          style={{
            textAlign: 'center',
            marginTop: '2px',
            fontSize: '11px',
            fontWeight: 600,
            color: isSelected ? '#4A89C8' : '#9DA3A8',
            letterSpacing: '0.04em',
          }}
        >
          CIPHER
        </div>
      )}
    </div>
  )
}

/**
 * 5. SCOUT — Research & Discovery Scout
 * Silhouette: Large-eared tan jerboa explorer with olive field clothing, brass monocular, small expedition backpack, tufted tail.
 */
export const ScoutMascot: React.FC<MascotProps> = ({
  state,
  bubble,
  isSelected,
  isReducedMotion,
  onClick,
  size = 'standard',
}) => {
  const isStudio = size === 'studio'
  const containerW = isStudio ? '108px' : '84px'
  const containerH = isStudio ? '146px' : '110px'
  const bodyW = isStudio ? '96px' : '74px'
  const bodyH = isStudio ? '122px' : '92px'
  const shadowW = isStudio ? '82px' : '62px'

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      aria-label="Scout: Research and Field Jerboa Explorer"
      style={{
        position: 'relative',
        width: containerW,
        height: containerH,
        cursor: 'pointer',
        outline: 'none',
        userSelect: 'none',
      }}
    >
      <ActivityBubble bubble={bubble} agentName="Scout" color="#E9C46A" />

      {isSelected && (
        <div
          style={{
            position: 'absolute',
            inset: isStudio ? '-12px' : '-8px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(233,196,106,0.28) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
      )}

      <motion.div
        animate={
          isReducedMotion
            ? {}
            : state === 'working'
            ? { y: [0, -3.5, 0], rotate: [0, -1.5, 1.5, 0] }
            : state === 'attentive'
            ? { y: -5, scale: 1.02 }
            : state === 'speaking'
            ? { y: [0, -2.5, 0] }
            : state === 'success'
            ? { y: [0, -7, 0], scale: [1, 1.04, 1] }
            : { y: [0, -3, 0] }
        }
        transition={
          isReducedMotion
            ? {}
            : {
                repeat: Infinity,
                duration: state === 'working' ? 1.5 : state === 'speaking' ? 1.9 : 3.6,
                ease: 'easeInOut',
              }
        }
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          position: 'relative',
        }}
      >
        {/* Grounding Contact Shadow under jerboa feet & tail */}
        <div
          style={{
            position: 'absolute',
            bottom: '2px',
            width: shadowW,
            height: isStudio ? '12px' : '9px',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse, rgba(0, 0, 0, 0.55) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        {/* Full-Body Illustrated Field Jerboa Explorer */}
        <div
          style={{
            position: 'relative',
            width: bodyW,
            height: bodyH,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
          }}
        >
          <div
            role="img"
            aria-label="Scout Field Explorer Jerboa"
            style={{
              width: bodyW,
              height: bodyH,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CompanionEmblem id="scout" size={isStudio ? 84 : 56} isSelected={isSelected} />
          </div>

          {/* Monocular Gleam & State Indicator Accent */}
          {state !== 'idle' && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              style={{
                position: 'absolute',
                top: isStudio ? '14px' : '10px',
                right: isStudio ? '12px' : '8px',
                width: isStudio ? '10px' : '8px',
                height: isStudio ? '10px' : '8px',
                borderRadius: '50%',
                background:
                  state === 'error'
                    ? '#E76F51'
                    : state === 'waiting_permission'
                    ? '#F4A261'
                    : state === 'success'
                    ? '#81B29A'
                    : '#E9C46A',
                boxShadow:
                  state === 'error'
                    ? '0 0 8px #E76F51'
                    : state === 'waiting_permission'
                    ? '0 0 8px #F4A261'
                    : '0 0 8px #E9C46A',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      </motion.div>

      {!isStudio && (
        <div
          style={{
            textAlign: 'center',
            marginTop: '2px',
            fontSize: '11px',
            fontWeight: 600,
            color: isSelected ? '#E9C46A' : '#9DA3A8',
            letterSpacing: '0.04em',
          }}
        >
          SCOUT
        </div>
      )}
    </div>
  )
}

