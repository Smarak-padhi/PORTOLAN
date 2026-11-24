/**
 * Portolan — Cartographic Knowledge Graph Resolver
 *
 * Deterministically constructs the unified topological knowledge graph from
 * real SQLite storage (courses, documents, study subjects, notes, workspace nodes).
 * Zero AI dependency — 100% offline, parameterized, and reproducible.
 */

import type { PortolanDesktopBridge } from '../../../types.js'
import type {
  CartographicGraph,
  Place,
  Connection,
  PlaceType,
  ConnectionRelation,
} from './cartographicModel.js'

/**
 * Baseline fallback places for orientation if the local database is brand new.
 */
export const DEFAULT_CARTOGRAPHIC_GRAPH: CartographicGraph = {
  places: [
    {
      id: 'course_algorithms',
      title: 'CS 161: Design & Analysis of Algorithms',
      placeType: 'COURSE',
      summary: 'Asymptotic notation, divide-and-conquer, recurrence relations, graph theory, and dynamic programming.',
      provenance: {
        originType: 'SQLITE_RECORD',
        identifier: 'course_algorithms',
      },
      tags: ['algorithms', 'core-cs', 'fall-2026'],
      metadata: { code: 'CS 161', term: 'Fall 2026', department: 'Computer Science' },
      x: 320,
      y: 220,
    },
    {
      id: 'doc_algo_syllabus',
      title: 'CS161_Syllabus_2026.pdf',
      placeType: 'DOCUMENT',
      summary: 'Course grading criteria, midterm dates, required reading (CLRS), and problem set policies.',
      provenance: {
        originType: 'LOCAL_FILE',
        identifier: 'doc_algo_syllabus',
        sourcePath: 'C:\\Users\\student\\Documents\\Courses\\CS161\\CS161_Syllabus_2026.pdf',
        fileSizeBytes: 245760,
      },
      tags: ['syllabus', 'policy', 'reading'],
      x: 180,
      y: 120,
    },
    {
      id: 'doc_algo_hw1',
      title: 'ProblemSet_01_Recurrences.pdf',
      placeType: 'DOCUMENT',
      summary: 'Master Theorem proofs, substitution method, and Akra-Bazzi asymptotic analysis.',
      provenance: {
        originType: 'LOCAL_FILE',
        identifier: 'doc_algo_hw1',
        sourcePath: 'C:\\Users\\student\\Documents\\Courses\\CS161\\ProblemSet_01_Recurrences.pdf',
        fileSizeBytes: 512000,
      },
      tags: ['assignment', 'homework', 'recurrences'],
      x: 460,
      y: 120,
    },
    {
      id: 'note_master_theorem',
      title: 'Master Theorem & Irregular Recurrences',
      placeType: 'NOTE',
      summary: 'Synthesis of Master Theorem Cases 1–3, regularity conditions, and Akra-Bazzi method for unequal splits.',
      provenance: {
        originType: 'SQLITE_RECORD',
        identifier: 'note_algorithms_core',
      },
      tags: ['algorithms', 'math', 'study-notes'],
      x: 480,
      y: 340,
    },
    {
      id: 'subject_operating_systems',
      title: 'Operating Systems & Concurrency',
      placeType: 'SUBJECT',
      summary: 'Virtual memory paging, process scheduling, synchronization primitives, and write-ahead log durability.',
      provenance: {
        originType: 'SQLITE_RECORD',
        identifier: 'CS 140',
      },
      tags: ['os', 'concurrency', 'systems'],
      metadata: { code: 'CS 140' },
      x: 780,
      y: 240,
    },
    {
      id: 'note_wal_durability',
      title: 'WAL Protocol Invariants & Disk Boundaries',
      placeType: 'NOTE',
      summary: 'Verification of LSN flush bounds before dirty page writes. SQLite WAL ring-buffer mechanics.',
      provenance: {
        originType: 'SQLITE_RECORD',
        identifier: 'entry_wal_durability_notes',
      },
      tags: ['databases', 'sqlite', 'wal', 'storage'],
      x: 920,
      y: 140,
    },
    {
      id: 'project_portolan',
      title: 'Portolan Desktop Knowledge Navigator',
      placeType: 'PROJECT',
      summary: 'Local-first cartographic knowledge environment. Native SVG spatial charts, Electron shell, zero-cloud.',
      provenance: {
        originType: 'GIT_REPO',
        identifier: 'project_portolan',
        sourcePath: 'C:\\Users\\smara\\Desktop\\PORTOLAN',
      },
      tags: ['engineering', 'typescript', 'electron'],
      x: 620,
      y: 480,
    },
  ],
  connections: [
    {
      id: 'conn_1',
      sourcePlaceId: 'doc_algo_syllabus',
      targetPlaceId: 'course_algorithms',
      relation: 'BELONGS_TO',
      verified: true,
      explanation: 'Official course syllabus associated with CS 161.',
    },
    {
      id: 'conn_2',
      sourcePlaceId: 'doc_algo_hw1',
      targetPlaceId: 'course_algorithms',
      relation: 'BELONGS_TO',
      verified: true,
      explanation: 'First assignment problem set for CS 161.',
    },
    {
      id: 'conn_3',
      sourcePlaceId: 'note_master_theorem',
      targetPlaceId: 'doc_algo_hw1',
      relation: 'EXPLAINS',
      verified: true,
      explanation: 'Study synthesis providing asymptotic proofs required by Problem Set 1.',
    },
    {
      id: 'conn_4',
      sourcePlaceId: 'note_wal_durability',
      targetPlaceId: 'subject_operating_systems',
      relation: 'BELONGS_TO',
      verified: true,
      explanation: 'Storage systems study note under Operating Systems domain.',
    },
    {
      id: 'conn_5',
      sourcePlaceId: 'project_portolan',
      targetPlaceId: 'subject_operating_systems',
      relation: 'DEPENDS_ON',
      verified: true,
      explanation: 'Portolan desktop persistence engine relies on SQLite WAL storage architecture.',
    },
    {
      id: 'conn_6',
      sourcePlaceId: 'note_master_theorem',
      targetPlaceId: 'course_algorithms',
      relation: 'REFERENCES',
      verified: true,
      explanation: 'Core lecture notes and CLRS Chapter 4 textbook references.',
    },
  ],
}

/**
 * Resolves the complete cartographic knowledge graph from available desktop bridge APIs.
 * If running outside Electron or if databases are unpopulated, returns the baseline graph.
 */
export async function resolveCartographicGraph(
  bridge: PortolanDesktopBridge | null
): Promise<CartographicGraph> {
  if (!bridge) {
    return DEFAULT_CARTOGRAPHIC_GRAPH
  }

  const places: Place[] = []
  const connections: Connection[] = []

  try {
    // 1. Fetch Courses
    let courses: readonly any[] = []
    if (bridge.listCoursesWithStats) {
      courses = await bridge.listCoursesWithStats()
    } else if (bridge.listCourses) {
      courses = await bridge.listCourses()
    }

    // 2. Fetch Study Subjects
    let subjects: readonly any[] = []
    if (bridge.listStudySubjects) {
      subjects = await bridge.listStudySubjects()
    }

    // 3. Fetch Ideas & Notes
    let ideas: readonly any[] = []
    if (bridge.listIdeas) {
      ideas = await bridge.listIdeas()
    }

    // 4. Fetch Workspace Nodes (Projects / Folders)
    let workspaceNodes: readonly any[] = []
    if (bridge.listWorkspaceNodes) {
      workspaceNodes = await bridge.listWorkspaceNodes()
    }

    // 5. Fetch Course Documents
    let courseDocuments: readonly any[] = []
    if (bridge.listCourseDocuments) {
      courseDocuments = await bridge.listCourseDocuments()
    }

    // If completely empty across all stores, return the baseline chart
    const totalRecords = courses.length + subjects.length + ideas.length + workspaceNodes.length
    if (totalRecords === 0) {
      return DEFAULT_CARTOGRAPHIC_GRAPH
    }

    // Layout configuration coordinates
    let currentX = 200
    let currentY = 160
    const placeIdMap = new Set<string>()

    // Map Courses
    courses.forEach((c, index) => {
      const placeId = `course_${c.id}`
      placeIdMap.add(placeId)
      const x = 240 + (index % 4) * 320
      const y = 180 + Math.floor(index / 4) * 360

      places.push({
        id: placeId,
        title: `${c.code ? c.code + ': ' : ''}${c.title}`,
        placeType: 'COURSE',
        summary: `Term: ${c.term || 'Active'} • Department: ${c.department || 'General'}${c.documentCount ? ` • ${c.documentCount} documents` : ''}`,
        provenance: {
          originType: 'COURSE_DOC',
          identifier: c.id,
          sourcePath: c.folderPath,
        },
        tags: [c.code, c.department, c.term].filter(Boolean),
        metadata: { ...c },
        x,
        y,
      })
    })

    // Map Subjects
    subjects.forEach((s, index) => {
      const placeId = `subject_${s.code || s.id || index}`
      if (placeIdMap.has(placeId)) return
      placeIdMap.add(placeId)
      const x = 320 + (index % 4) * 320
      const y = 540 + Math.floor(index / 4) * 320

      places.push({
        id: placeId,
        title: s.name || s.code,
        placeType: 'SUBJECT',
        summary: `Subject code: ${s.code || 'N/A'}${s.department ? ` • ${s.department}` : ''}${s.noteCount ? ` • ${s.noteCount} notes` : ''}`,
        provenance: {
          originType: 'SQLITE_RECORD',
          identifier: s.code || String(index),
        },
        tags: [s.code, s.department].filter(Boolean),
        metadata: { ...s },
        x,
        y,
      })
    })

    // Map Course Documents
    courseDocuments.forEach((doc, index) => {
      const placeId = `doc_${doc.id}`
      placeIdMap.add(placeId)
      const parentCoursePlaceId = `course_${doc.courseId}`

      // Position near parent course if it exists
      const parentPlace = places.find((p) => p.id === parentCoursePlaceId)
      const x = parentPlace ? parentPlace.x + ((index % 3) - 1) * 140 : 160 + index * 120
      const y = parentPlace ? parentPlace.y - 120 - Math.floor(index / 3) * 60 : 80 + index * 80

      places.push({
        id: placeId,
        title: doc.filename,
        placeType: 'DOCUMENT',
        summary: `Extracted course document (${doc.extractionStatus || 'READY'}) • ${doc.fileSizeBytes ? Math.round(doc.fileSizeBytes / 1024) + ' KB' : 'PDF'}`,
        provenance: {
          originType: 'LOCAL_FILE',
          identifier: doc.id,
          sourcePath: doc.filePath,
          fileSizeBytes: doc.fileSizeBytes,
          sha256: doc.sha256,
        },
        tags: ['course-doc', doc.mimeType].filter(Boolean),
        metadata: { ...doc },
        x,
        y,
      })

      if (parentPlace) {
        connections.push({
          id: `conn_doc_${doc.id}_course`,
          sourcePlaceId: placeId,
          targetPlaceId: parentCoursePlaceId,
          relation: 'BELONGS_TO',
          verified: true,
          explanation: `Document belongs to course ${parentPlace.title}.`,
        })
      }
    })

    // Map Ideas & Notes
    const noteItems = ideas.filter((i) => i.collection === 'STUDY_NOTE' || i.collection === 'IDEA')
    noteItems.forEach((note, index) => {
      const placeId = `note_${note.id}`
      placeIdMap.add(placeId)
      const isStudyNote = note.collection === 'STUDY_NOTE'

      // Match subject to connect to
      const matchingSubject = places.find(
        (p) =>
          p.placeType === 'SUBJECT' &&
          (note.subject?.toLowerCase().includes(p.title.toLowerCase()) ||
            p.title.toLowerCase().includes(note.subject?.toLowerCase() || ''))
      )

      const x = matchingSubject ? matchingSubject.x + ((index % 3) - 1) * 120 : 500 + (index % 4) * 200
      const y = matchingSubject ? matchingSubject.y + 110 + Math.floor(index / 3) * 60 : 360 + index * 90

      places.push({
        id: placeId,
        title: note.title,
        placeType: isStudyNote ? 'NOTE' : 'TOPIC',
        summary: note.summary || note.originalText?.slice(0, 160) || 'Study note synthesis.',
        provenance: {
          originType: 'SQLITE_RECORD',
          identifier: note.id,
        },
        tags: Array.isArray(note.tags) ? note.tags : typeof note.tags === 'string' ? note.tags.split(',') : [],
        metadata: { ...note },
        x,
        y,
      })

      if (matchingSubject) {
        connections.push({
          id: `conn_note_${note.id}_subj`,
          sourcePlaceId: placeId,
          targetPlaceId: matchingSubject.id,
          relation: 'BELONGS_TO',
          verified: true,
          explanation: `Note classified under subject ${matchingSubject.title}.`,
        })
      }
    })

    // Map Workspace Projects
    const projectNodes = workspaceNodes.filter((w) => w.collection === 'PROJECT')
    projectNodes.forEach((proj, index) => {
      const placeId = `proj_${proj.id}`
      placeIdMap.add(placeId)

      places.push({
        id: placeId,
        title: proj.title,
        placeType: 'PROJECT',
        summary: proj.description || 'Engineering workspace project repository.',
        provenance: {
          originType: 'GIT_REPO',
          identifier: proj.id,
        },
        tags: ['project', 'workspace'],
        metadata: { ...proj },
        x: 680 + (index % 3) * 260,
        y: 640 + Math.floor(index / 3) * 200,
      })
    })

    return {
      places,
      connections,
    }
  } catch (err) {
    console.error('[PortolanResolver] Failed to resolve cartographic graph from bridge:', err)
    return DEFAULT_CARTOGRAPHIC_GRAPH
  }
}
