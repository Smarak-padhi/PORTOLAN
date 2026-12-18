import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { LazyMotion, MotionConfig, domAnimation, type Transition } from 'framer-motion'

export type PortolanAnimationMode = 'full' | 'reduced' | 'disabled'

export const PORTOLAN_TIMINGS = {
  /** Tactile micro-feedback (checkboxes, chips, button press): 90-140ms */
  micro: 0.12,
  /** Navigation rail, active tab indicator, small popovers: 180-240ms */
  state: 0.21,
  /** Workspace panels, modal sheets, drawers: 280-420ms */
  panel: 0.32,
  /** Maximum permitted transition duration */
  max: 0.45,
} as const

export const PORTOLAN_EASE = [0.22, 1, 0.36, 1] as const

export interface PortolanMotionContextValue {
  animationMode: PortolanAnimationMode
  isReduced: boolean
  isDisabled: boolean
  transition: (kind?: 'micro' | 'state' | 'panel') => Transition
}

const PortolanMotionContext = createContext<PortolanMotionContextValue>({
  animationMode: 'full',
  isReduced: false,
  isDisabled: false,
  transition: (kind = 'state') => ({
    duration: PORTOLAN_TIMINGS[kind],
    ease: PORTOLAN_EASE,
  }),
})

export interface PortolanMotionProviderProps {
  children: React.ReactNode
  reducedMotion?: boolean
  animationMode?: PortolanAnimationMode
}

export function PortolanMotionProvider({
  children,
  reducedMotion = false,
  animationMode,
}: PortolanMotionProviderProps) {
  const [osPrefersReduced, setOsPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => setOsPrefersReduced(event.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  const resolvedMode: PortolanAnimationMode = useMemo(() => {
    if (animationMode) return animationMode
    if (reducedMotion || osPrefersReduced) return 'reduced'
    return 'full'
  }, [animationMode, reducedMotion, osPrefersReduced])

  const value = useMemo<PortolanMotionContextValue>(() => {
    const isDisabled = resolvedMode === 'disabled'
    const isReduced = resolvedMode === 'reduced' || isDisabled
    return {
      animationMode: resolvedMode,
      isReduced,
      isDisabled,
      transition: (kind = 'state') => {
        if (isDisabled) return { duration: 0 }
        if (isReduced) return { duration: Math.min(0.11, PORTOLAN_TIMINGS[kind]), ease: 'linear' }
        return { duration: PORTOLAN_TIMINGS[kind], ease: PORTOLAN_EASE }
      },
    }
  }, [resolvedMode])

  return (
    <PortolanMotionContext.Provider value={value}>
      <LazyMotion features={domAnimation} strict={false}>
        <MotionConfig reducedMotion={value.isReduced ? 'always' : 'user'}>
          {children}
        </MotionConfig>
      </LazyMotion>
    </PortolanMotionContext.Provider>
  )
}

export function usePortolanMotion(): PortolanMotionContextValue {
  return useContext(PortolanMotionContext)
}
