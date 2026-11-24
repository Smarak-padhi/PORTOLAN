/**
 * G3-PERSONAL-ACADEMIC-ENVIRONMENT-001
 * Unit & Integration Tests for Academic Discovery Service
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import {
  extractSubjectMetadata,
  discoverAcademicSubjects,
} from '../academicDiscovery.js'

describe('Academic Discovery Service', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gravitas-academic-test-'))
  })

  afterEach(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  })

  describe('extractSubjectMetadata', () => {
    it('extracts metadata from parenthesized format: (AAD) ALGORITHMS ANALYSIS AND DESIGN', () => {
      const meta = extractSubjectMetadata('(AAD) ALGORITHMS ANALYSIS AND DESIGN', [])
      expect(meta).not.toBeNull()
      expect(meta?.code).toBe('AAD')
      expect(meta?.title).toBe('Algorithms Analysis and Design')
      expect(meta?.department).toBe('CSE')
      expect(meta?.confidence).toBe('high')
    })

    it('extracts metadata from course-code format: CSE2631-- (AD1) Algorithms Analysis and Design 1', () => {
      const meta = extractSubjectMetadata('CSE2631-- (AD1) Algorithms Analysis and Design 1', [])
      expect(meta).not.toBeNull()
      expect(meta?.code).toBe('CSE 2631')
      expect(meta?.title).toBe('Algorithms Analysis and Design 1')
      expect(meta?.department).toBe('CSE')
      expect(meta?.confidence).toBe('high')
    })

    it('extracts metadata from known acronym: MCSD', () => {
      const meta = extractSubjectMetadata('MCSD', [])
      expect(meta).not.toBeNull()
      expect(meta?.code).toBe('MCSD')
      expect(meta?.title).toBe('Memory & Computing Systems Design')
      expect(meta?.confidence).toBe('high')
    })

    it('extracts metadata from snake_case course name: Computer_Networks', () => {
      const meta = extractSubjectMetadata('Computer_Networks', [])
      expect(meta).not.toBeNull()
      expect(meta?.code).toBe('CN')
      expect(meta?.title).toBe('Computer Networks')
      expect(meta?.confidence).toBe('high')
    })

    it('extracts metadata from sample files when folder name is generic', () => {
      const meta = extractSubjectMetadata('CourseMaterial', ['LESSON PLAN--AAD1--CSE 2631.pdf', 'Notes.txt'])
      expect(meta).not.toBeNull()
      expect(meta?.code).toBe('CSE 2631')
      expect(meta?.department).toBe('CSE')
    })

    it('returns null for non-academic folders', () => {
      const meta = extractSubjectMetadata('VIDEO DIWALI', ['video1.mp4', 'clip.mov'])
      expect(meta).toBeNull()
    })
  })

  describe('discoverAcademicSubjects (Filesystem Scan)', () => {
    it('discovers mock academic coursework directories accurately and read-only', async () => {
      // Setup mock folder 1: Algorithms
      const aadDir = path.join(tempDir, '(AAD) ALGORITHMS ANALYSIS AND DESIGN')
      fs.mkdirSync(aadDir, { recursive: true })
      fs.writeFileSync(path.join(aadDir, 'LESSON PLAN--AAD1--CSE 2631.pdf'), 'fake pdf')
      fs.writeFileSync(path.join(aadDir, 'Midsem Question Patterns.pdf'), 'fake pdf')
      const notesDir = path.join(aadDir, 'Notes')
      fs.mkdirSync(notesDir, { recursive: true })
      fs.writeFileSync(path.join(notesDir, 'Lecture 01 - Asymptotic Analysis.pdf'), 'fake pdf')
      const assignDir = path.join(aadDir, 'Assignments')
      fs.mkdirSync(assignDir, { recursive: true })
      fs.writeFileSync(path.join(assignDir, 'Assignment 01.pdf'), 'fake pdf')

      // Setup mock folder 2: MCSD
      const mcsdDir = path.join(tempDir, 'MCSD')
      fs.mkdirSync(mcsdDir, { recursive: true })
      fs.writeFileSync(path.join(mcsdDir, 'cache_simulator.py'), 'print("cache")')
      fs.writeFileSync(path.join(mcsdDir, 'Lab3_report.md'), '# Lab 3')

      // Setup mock folder 3: Ignored/Non-academic
      const ignoredDir = path.join(tempDir, 'New folder')
      fs.mkdirSync(ignoredDir, { recursive: true })
      fs.writeFileSync(path.join(ignoredDir, 'random.txt'), 'hello')

      const results = await discoverAcademicSubjects([tempDir])

      expect(results.length).toBe(2)

      const aad = results.find((r) => r.code === 'AAD' || r.code === 'CSE 2631')
      expect(aad).toBeDefined()
      expect(aad?.title).toBe('Algorithms Analysis and Design')
      expect(aad?.syllabusPath).toBeDefined()
      expect(aad?.detectedCategories.hasSyllabus).toBe(true)
      expect(aad?.detectedCategories.hasAssignments).toBe(true)
      expect(aad?.detectedCategories.hasNotes).toBe(true)
      expect(aad?.detectedCategories.hasQuestionPapers).toBe(true)
      expect(aad?.pdfCount).toBe(4)
      expect(aad?.confidence).toBe('high')

      const mcsd = results.find((r) => r.code === 'MCSD')
      expect(mcsd).toBeDefined()
      expect(mcsd?.title).toBe('Memory & Computing Systems Design')
      expect(mcsd?.detectedCategories.hasLabs).toBe(true)
      expect(mcsd?.codeCount).toBe(1)
      expect(mcsd?.notesCount).toBe(1)

      // Verify files in tempDir are completely untouched
      expect(fs.existsSync(path.join(aadDir, 'LESSON PLAN--AAD1--CSE 2631.pdf'))).toBe(true)
    })

    it('handles empty roots safely without throwing', async () => {
      const emptyDir = path.join(tempDir, 'empty')
      fs.mkdirSync(emptyDir, { recursive: true })

      const results = await discoverAcademicSubjects([emptyDir])
      expect(results).toEqual([])
    })

    it('scans real user environment without error if called with default roots', async () => {
      const results = await discoverAcademicSubjects()
      expect(Array.isArray(results)).toBe(true)
      // Real environment has (AAD), (AI), MCSD, etc.
      expect(results.length).toBeGreaterThan(0)
    })
  })
})
