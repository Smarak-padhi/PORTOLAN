/**
 * Shared Opportunity & Hackathon Radar Data Contract
 *
 * Allows Portolan to consume data from the independent HACKATHON RADAR
 * application (or future ATS/contest adapters) via a normalized schema.
 */

export type RadarOpportunityKind =
  | 'HACKATHON'
  | 'CONTEST'
  | 'INTERNSHIP'
  | 'JOB'
  | 'RESEARCH'
  | 'OPEN_SOURCE'
  | 'SCHOLARSHIP'

export interface RadarSourceProvenance {
  readonly sourceName: string
  readonly sourceUrl: string
  readonly fetchedAt: string
  readonly isSimulated?: boolean
}

export interface RadarEligibility {
  readonly locations: readonly string[]
  readonly remoteAllowed: boolean
  readonly studentEligible: boolean
  readonly graduationYears?: readonly number[]
  readonly requiredSkills: readonly string[]
}

export interface RadarOpportunity {
  readonly id: string
  readonly title: string
  readonly organizer: string
  readonly kind: RadarOpportunityKind
  readonly summary: string
  readonly url: string
  readonly deadlineIso?: string
  readonly startIso?: string
  readonly prizeOrCompensation?: string
  readonly tags: readonly string[]
  readonly eligibility: RadarEligibility
  readonly deterministicScore?: number
  readonly provenance: RadarSourceProvenance
}

export interface RadarFeedEnvelope {
  readonly schemaVersion: '1.0'
  readonly generatedAt: string
  readonly sourceSystem: 'HACKATHON_RADAR' | 'ATS_ADAPTER' | 'CONTEST_ADAPTER'
  readonly opportunities: readonly RadarOpportunity[]
}
