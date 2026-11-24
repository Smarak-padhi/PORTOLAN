/**
 * REBASE-IMPLEMENTATION-003: First Student Workflow
 * UI Component Types & View Models
 */

import type {
  CourseRecord,
  CourseDocumentRecord,
  CourseWithStats,
  DocumentExtractionStatus,
  AssignmentStatus,
  StudentMilestoneItem,
  StudentAssignmentPlan,
  AssignmentAnalysis,
  SearchResultItem,
  DocumentChunkRecord,
} from '../../../types.js'
import type { FolioThemeTokens } from '../studio/telemetryCodexTokens.js'

export type CourseFlowView =
  | { mode: 'HUB' }
  | { mode: 'WORKSPACE'; courseId: string }
  | { mode: 'BREAKDOWN'; courseId: string; documentId: string }

export interface CourseCardData extends CourseWithStats {}

export interface CourseModalState {
  isOpen: boolean
  mode: 'CREATE' | 'EDIT'
  courseId?: string
  code: string
  title: string
  term: string
  color: string
}

export interface DeleteCourseModalState {
  isOpen: boolean
  course: CourseRecord | null
}

export interface DeleteDocumentModalState {
  isOpen: boolean
  document: CourseDocumentRecord | null
}
