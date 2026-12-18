import { useSyncExternalStore } from 'react'

export type MeridianOperationKind =
  | 'Document indexing'
  | 'Local OCR'
  | 'Resource import'
  | 'AI request processing'
  | 'Retrieval'
  | 'Search indexing'
  | 'Test execution'
  | 'Focus-session progress'

export type MeridianOperationStatus = 'running' | 'Completed' | 'Failed' | 'Cancelled'

export interface MeridianActivityItem {
  readonly id: string
  readonly kind: MeridianOperationKind
  readonly label: string
  readonly status: MeridianOperationStatus
  readonly progressPct: number | null
  readonly startedAt: number
  readonly updatedAt: number
  readonly cancellable: boolean
  readonly onCancel?: () => void
}

const MAX_RETAINED_ITEMS = 12

let activities: MeridianActivityItem[] = []
const listeners = new Set<() => void>()
let seq = 0

function emit() {
  for (const listener of listeners) {
    listener()
  }
}

function clampPct(pct: number | null | undefined): number | null {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return null
  return Math.max(0, Math.min(100, Math.round(pct)))
}

function sanitizeLabel(label: string): string {
  // Never expose raw secrets, tokens, or long private prompts in the activity bar.
  const singleLine = label.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= 72) return singleLine
  return `${singleLine.slice(0, 69)}...`
}

export function startMeridianActivity(input: {
  id?: string
  kind: MeridianOperationKind
  label: string
  progressPct?: number | null
  onCancel?: () => void
}): string {
  const id = input.id ?? `mact_${++seq}_${Date.now()}`
  const now = Date.now()
  const item: MeridianActivityItem = {
    id,
    kind: input.kind,
    label: sanitizeLabel(input.label),
    status: 'running',
    progressPct: clampPct(input.progressPct),
    startedAt: now,
    updatedAt: now,
    cancellable: typeof input.onCancel === 'function',
    onCancel: input.onCancel,
  }
  activities = [item, ...activities.filter((x) => x.id !== id)].slice(0, MAX_RETAINED_ITEMS)
  emit()
  return id
}

export function updateMeridianActivity(
  id: string,
  patch: { label?: string; progressPct?: number | null; status?: MeridianOperationStatus }
): void {
  const now = Date.now()
  let changed = false
  activities = activities.map((item) => {
    if (item.id !== id) return item
    changed = true
    return {
      ...item,
      label: patch.label !== undefined ? sanitizeLabel(patch.label) : item.label,
      progressPct: patch.progressPct !== undefined ? clampPct(patch.progressPct) : item.progressPct,
      status: patch.status ?? item.status,
      updatedAt: now,
    }
  })
  if (changed) emit()
}

export function completeMeridianActivity(id: string, label?: string): void {
  updateMeridianActivity(id, {
    status: 'Completed',
    label,
    progressPct: 100,
  })
}

export function failMeridianActivity(id: string, label?: string): void {
  updateMeridianActivity(id, {
    status: 'Failed',
    label,
  })
}

export function cancelMeridianActivity(id: string): void {
  const target = activities.find((x) => x.id === id)
  if (!target || target.status !== 'running') return
  try {
    target.onCancel?.()
  } catch {
    // Best-effort cancellation hook
  }
  updateMeridianActivity(id, { status: 'Cancelled' })
}

export function clearCompletedMeridianActivities(): void {
  const next = activities.filter((x) => x.status === 'running')
  if (next.length !== activities.length) {
    activities = next
    emit()
  }
}

export function resetMeridianActivitiesForTest(): void {
  activities = []
  emit()
}

export function getMeridianActivitiesSnapshot(): readonly MeridianActivityItem[] {
  return activities
}

export function subscribeMeridianActivities(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useMeridianActivities(): readonly MeridianActivityItem[] {
  return useSyncExternalStore(
    subscribeMeridianActivities,
    getMeridianActivitiesSnapshot,
    getMeridianActivitiesSnapshot
  )
}
