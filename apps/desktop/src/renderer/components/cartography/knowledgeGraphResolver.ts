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
  RelationshipOrigin,
  ReviewState,
} from './cartographicModel.js'

export const EMPTY_CARTOGRAPHIC_GRAPH: CartographicGraph = {
  places: [],
  connections: [],
}

function isDemoModeEnabled(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('portolan_demo_mode') === '1'
  } catch {
    return false
  }
}

/**
 * Baseline demo places for orientation ONLY when demo mode is explicitly enabled.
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
    {
      id: 'milestone_algo_ps1_proof',
      title: 'Milestone 1: Recurrence Proof',
      placeType: 'MILESTONE',
      summary: 'Decompose Problem Set 1 into base cases, substitution trees, and asymptotic bounds.',
      provenance: {
        originType: 'COURSE_DOC',
        identifier: 'milestone_algo_ps1_proof',
      },
      milestoneInfo: {
        assignmentDocId: 'doc_algo_hw1',
        status: 'IN_PROGRESS',
        goal: 'Recurrence setup and substitution proofs',
        criteria: [
          'Verify base case for n <= 2',
          'Apply Master Theorem Case 2 regularity condition',
          'Document Akra-Bazzi integral for unequal split',
        ],
      },
      tags: ['milestone', 'assignment-task', 'algorithms'],
      x: 600,
      y: 60,
    },
    {
      id: 'cite_algo_clrs_p73',
      title: 'CLRS Theorem 4.1 (Page 73)',
      placeType: 'CITATION',
      summary: 'Theorem 4.1: Let a >= 1 and b > 1 be constants, let f(n) be a function characterizing divide-and-conquer recurrences.',
      provenance: {
        originType: 'EXTRACTED_CHUNK',
        identifier: 'cite_algo_clrs_p73',
        sourcePath: 'C:\\Users\\student\\Documents\\Courses\\CS161\\CS161_Syllabus_2026.pdf',
        pageNumber: 73,
        verificationStatus: 'VERIFIED',
      },
      citationInfo: {
        documentId: 'doc_algo_syllabus',
        sourcePath: 'C:\\Users\\student\\Documents\\Courses\\CS161\\CS161_Syllabus_2026.pdf',
        pageNumber: 73,
        excerpt: 'Theorem 4.1 (Master Theorem): Recurrences of the form T(n) = aT(n/b) + f(n) characterize divide-and-conquer algorithms.',
        heading: 'CLRS Chapter 4: Divide-and-Conquer',
        verificationStatus: 'VERIFIED',
      },
      tags: ['citation', 'theorem', 'clrs', 'page-73'],
      x: 280,
      y: 40,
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
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_2',
      sourcePlaceId: 'doc_algo_hw1',
      targetPlaceId: 'course_algorithms',
      relation: 'BELONGS_TO',
      verified: true,
      explanation: 'First assignment problem set for CS 161.',
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_3',
      sourcePlaceId: 'note_master_theorem',
      targetPlaceId: 'doc_algo_hw1',
      relation: 'EXPLAINS',
      verified: true,
      explanation: 'Study synthesis providing asymptotic proofs required by Problem Set 1.',
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_4',
      sourcePlaceId: 'note_wal_durability',
      targetPlaceId: 'subject_operating_systems',
      relation: 'BELONGS_TO',
      verified: true,
      explanation: 'Storage systems study note under Operating Systems domain.',
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_5',
      sourcePlaceId: 'project_portolan',
      targetPlaceId: 'subject_operating_systems',
      relation: 'DEPENDS_ON',
      verified: true,
      explanation: 'Portolan desktop persistence engine relies on SQLite WAL storage architecture.',
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_6',
      sourcePlaceId: 'note_master_theorem',
      targetPlaceId: 'course_algorithms',
      relation: 'REFERENCES',
      verified: true,
      explanation: 'Core lecture notes and CLRS Chapter 4 textbook references.',
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_7',
      sourcePlaceId: 'doc_algo_hw1',
      targetPlaceId: 'milestone_algo_ps1_proof',
      relation: 'CONTAINS',
      verified: true,
      explanation: 'Problem Set 1 decompiled into structured student milestones.',
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_8',
      sourcePlaceId: 'cite_algo_clrs_p73',
      targetPlaceId: 'milestone_algo_ps1_proof',
      relation: 'SUPPORTED_BY',
      verified: true,
      explanation: 'Milestone 1 proof supported by CLRS Theorem 4.1 citation from Page 73.',
      provenanceType: 'SOURCE_BACKED',
    },
    {
      id: 'conn_user_custom',
      sourcePlaceId: 'note_master_theorem',
      targetPlaceId: 'project_portolan',
      relation: 'RELATED_TO',
      verified: true,
      explanation: 'Student custom connection: Portolan layout algorithms use divide-and-conquer asymptotic bounds.',
      provenanceType: 'USER_CREATED',
      createdAt: '2026-11-24T09:30:00Z',
    },
  ],
}

/**
 * Resolves the complete cartographic knowledge graph from available desktop bridge APIs.
 * If running outside Electron or if databases are unpopulated, returns the baseline graph.
 */
export async function resolveCartographicGraph(
  bridge: PortolanDesktopBridge | null,
  options?: { demoMode?: boolean }
): Promise<CartographicGraph> {
  const demo = options?.demoMode ?? isDemoModeEnabled()
  if (!bridge) {
    return demo ? DEFAULT_CARTOGRAPHIC_GRAPH : EMPTY_CARTOGRAPHIC_GRAPH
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
    const totalRecords =
      courses.length +
      subjects.length +
      ideas.length +
      workspaceNodes.length +
      courseDocuments.length
    if (totalRecords === 0) {
      return demo ? DEFAULT_CARTOGRAPHIC_GRAPH : EMPTY_CARTOGRAPHIC_GRAPH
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

      const docTitle = doc.fileName || doc.filename || 'Untitled Document'
      places.push({
        id: placeId,
        title: docTitle,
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
          provenanceType: 'SOURCE_BACKED',
        })
      }
    })

    // Map Assignment Milestones & Document Citations asynchronously
    for (const doc of courseDocuments) {
      // 1. Fetch Assignment Plans
      if (bridge.getAssignmentPlan) {
        try {
          const plan = await bridge.getAssignmentPlan(doc.id)
          if (plan?.milestones && Array.isArray(plan.milestones)) {
            const parentDocPlace = places.find((p) => p.id === `doc_${doc.id}`)
            plan.milestones.forEach((m: any, mIdx: number) => {
              const mPlaceId = `milestone_${doc.id}_${m.id || mIdx}`
              if (placeIdMap.has(mPlaceId)) return
              placeIdMap.add(mPlaceId)

              const x = parentDocPlace ? parentDocPlace.x + 130 + (mIdx % 2) * 90 : 300 + mIdx * 100
              const y = parentDocPlace ? parentDocPlace.y + 70 + mIdx * 60 : 300 + mIdx * 60

              const status = m.status || (m.completed ? 'COMPLETED' : 'TODO')
              const criteria = m.criteria || m.completionCriteria || []

              places.push({
                id: mPlaceId,
                title: m.title || `Milestone ${mIdx + 1}`,
                placeType: 'MILESTONE',
                summary: m.description || m.goal || 'Assignment milestone deliverable.',
                provenance: {
                  originType: 'COURSE_DOC',
                  identifier: m.id || String(mIdx),
                  sourcePath: doc.filePath,
                },
                milestoneInfo: {
                  assignmentDocId: doc.id,
                  status,
                  goal: m.goal,
                  criteria,
                },
                tags: ['milestone', 'assignment-task'],
                x,
                y,
              })

              connections.push({
                id: `conn_doc_${doc.id}_m_${mIdx}`,
                sourcePlaceId: `doc_${doc.id}`,
                targetPlaceId: mPlaceId,
                relation: 'CONTAINS',
                verified: true,
                explanation: `Assignment milestone decomposed from ${doc.fileName || doc.filename || 'Document'}.`,
                provenanceType: 'SOURCE_BACKED',
              })

              if (mIdx > 0) {
                const prevM = plan.milestones[mIdx - 1]
                const prevMPlaceId = `milestone_${doc.id}_${prevM.id || mIdx - 1}`
                connections.push({
                  id: `conn_m_${mIdx}_dep_prev`,
                  sourcePlaceId: mPlaceId,
                  targetPlaceId: prevMPlaceId,
                  relation: 'DEPENDS_ON',
                  verified: true,
                  explanation: `Milestone sequence prerequisite dependency.`,
                  provenanceType: 'SOURCE_BACKED',
                })
              }
            })
          }
        } catch {}
      }

      // 2. Fetch Document Chunks for Page Citations
      if (bridge.getDocumentChunks) {
        try {
          const chunks = await bridge.getDocumentChunks(doc.id)
          if (chunks && Array.isArray(chunks) && chunks.length > 0) {
            const parentDocPlace = places.find((p) => p.id === `doc_${doc.id}`)
            // Take top 2 key chunks with distinct page numbers
            const uniquePageChunks = chunks.filter((c: any, i: number, arr: any[]) =>
              arr.findIndex((x: any) => x.pageNumber === c.pageNumber) === i
            ).slice(0, 2)

            uniquePageChunks.forEach((chunk: any, cIdx: number) => {
              const pageNum = typeof chunk.pageNumber === 'number' ? chunk.pageNumber : 1
              const cPlaceId = `cite_${doc.id}_p${pageNum}_${chunk.id || cIdx}`
              if (placeIdMap.has(cPlaceId)) return
              placeIdMap.add(cPlaceId)

              const text = chunk.text || chunk.content || ''
              const isPageValid = pageNum > 0
              const isDocOk = doc.extractionStatus !== 'ERROR'
              const verificationStatus = !isDocOk
                ? 'BROKEN_SOURCE'
                : !isPageValid
                ? 'EXTRACTED_UNVERIFIED'
                : 'VERIFIED'

              const x = parentDocPlace ? parentDocPlace.x - 120 - cIdx * 60 : 150 + cIdx * 90
              const y = parentDocPlace ? parentDocPlace.y + 60 + cIdx * 50 : 250 + cIdx * 50

              const citeDocTitle = doc.fileName || doc.filename || 'Document'
              places.push({
                id: cPlaceId,
                title: `${citeDocTitle} (Page ${pageNum})`,
                placeType: 'CITATION',
                summary: chunk.heading ? `${chunk.heading}: ${text.slice(0, 120)}` : text.slice(0, 140),
                provenance: {
                  originType: 'EXTRACTED_CHUNK',
                  identifier: chunk.id || `chunk_${cIdx}`,
                  sourcePath: doc.filePath,
                  pageNumber: pageNum,
                  chunkId: chunk.id,
                  verificationStatus,
                },
                citationInfo: {
                  documentId: doc.id,
                  sourcePath: doc.filePath,
                  pageNumber: pageNum,
                  chunkId: chunk.id,
                  excerpt: text.slice(0, 200),
                  heading: chunk.heading,
                  verificationStatus,
                },
                tags: ['citation', `page-${pageNum}`],
                x,
                y,
              })

              connections.push({
                id: `conn_cite_${doc.id}_p${pageNum}_${cIdx}`,
                sourcePlaceId: cPlaceId,
                targetPlaceId: `doc_${doc.id}`,
                relation: 'SUPPORTED_BY',
                verified: verificationStatus === 'VERIFIED',
                explanation: `Verified page citation from ${citeDocTitle} on Page ${pageNum}.`,
                provenanceType: 'SOURCE_BACKED',
              })
            })
          }
        } catch {}
      }
    }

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
          provenanceType: 'SOURCE_BACKED',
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

    // 6. Fetch User-Created Knowledge Links
    if (bridge.listKnowledgeLinks) {
      try {
        const userLinks = await bridge.listKnowledgeLinks()
        if (userLinks && Array.isArray(userLinks)) {
          userLinks.forEach((link: any, lIdx: number) => {
            const sourcePlace = places.find(
              (p) =>
                p.id === link.sourceId ||
                p.id === `note_${link.sourceId}` ||
                p.id === `doc_${link.sourceId}` ||
                p.provenance.identifier === link.sourceId
            )
            const targetPlace = places.find(
              (p) =>
                p.id === link.targetId ||
                p.id === `note_${link.targetId}` ||
                p.id === `doc_${link.targetId}` ||
                p.provenance.identifier === link.targetId
            )

            if (sourcePlace && targetPlace) {
              const origin: RelationshipOrigin =
                link.origin ||
                (link.tier === 'SOURCE_BACKED' || link.provenance_type === 'SOURCE_BACKED'
                  ? 'SOURCE_BACKED'
                  : link.tier === 'SYSTEM_DERIVED' || link.provenance_type === 'SYSTEM_DERIVED'
                  ? 'SYSTEM_DERIVED'
                  : 'USER_AUTHORED')
              const reviewState: ReviewState = link.review_state || link.reviewState || 'ACCEPTED'

              connections.push({
                id: link.id || `conn_user_${lIdx}`,
                sourcePlaceId: sourcePlace.id,
                targetPlaceId: targetPlace.id,
                relation: (link.linkType as ConnectionRelation) || 'RELATED_TO',
                verified: true,
                explanation: link.explanation || link.description || 'Knowledge relationship link.',
                origin,
                reviewState,
                provenanceType: origin === 'USER_AUTHORED' ? 'USER_CREATED' : origin,
                createdAt: link.createdAt || new Date().toISOString(),
              })
            }
          })
        }
      } catch {}
    }

    return {
      places,
      connections,
    }
  } catch (err) {
    console.error('[PortolanResolver] Failed to resolve cartographic graph from bridge:', err)
    return EMPTY_CARTOGRAPHIC_GRAPH
  }
}
