import type { MascotId } from './MascotFamily.js'
import type { RichContentPayload } from './SpecialistEngine.js'

export type ActivePanel =
  | 'NONE'
  | 'GRAV_CONVERSATION'
  | 'ADA_NOTES'
  | 'CIPHER_TASKS'
  | 'MUSIC_CORNER'
  | 'OFFICE_3D'

export interface ChatMessage {
  id: string
  agentId?: MascotId
  sender: 'user' | 'assistant'
  text: string
  timestamp: string
  actionReceipt?: { title: string; details: string; status?: 'success' | 'info' | 'warning' } | undefined
  actionButton?: { label: string; actionPrompt: string } | undefined
  richContent?: RichContentPayload | undefined
}

export interface StudyNoteItem {
  id: string
  title: string
  subject: string
  content: string
}

export const DEFAULT_STUDY_NOTES: StudyNoteItem[] = [
  {
    id: 'note_algorithms_core',
    title: 'Algorithms: Master Theorem & Complexity Analysis',
    subject: 'Algorithms',
    content: `# Divide and Conquer Recurrences

## Master Theorem Form
For recurrence relations of the form:
$$T(n) = aT(n/b) + f(n)$$
where $a \\ge 1, b > 1$:

1. **Case 1**: If $f(n) = O(n^{\\log_b a - \\epsilon})$ for some $\\epsilon > 0$, then:
   $$T(n) = \\Theta(n^{\\log_b a})$$
2. **Case 2**: If $f(n) = \\Theta(n^{\\log_b a} \\log^k n)$ where $k \\ge 0$, then:
   $$T(n) = \\Theta(n^{\\log_b a} \\log^{k+1} n)$$
3. **Case 3**: If $f(n) = \\Omega(n^{\\log_b a + \\epsilon})$ and regularity holds $a f(n/b) \\le c f(n)$, then:
   $$T(n) = \\Theta(f(n))$$

### Graph Traversal & Shortest Path Bounds
- **Dijkstra with Min-Heap**: $\\mathcal{O}((V + E) \\log V)$
- **Bellman-Ford**: $\\mathcal{O}(V \\cdot E)$
- **Floyd-Warshall**: $\\mathcal{O}(V^3)$
`,
  },
  {
    id: 'note_os_virtual_memory',
    title: 'Operating Systems: Virtual Memory & Page Replacement',
    subject: 'Operating Systems',
    content: `# Virtual Memory Architecture

## Address Translation
Given a virtual address with page size $P = 2^p$:
- **Virtual Page Number (VPN)**: $\\text{VPN} = \\lfloor \\text{VA} / P \\rfloor$
- **Page Offset**: $\\text{Offset} = \\text{VA} \\pmod P$

### Page Replacement Algorithms
1. **Optimal (MIN)**: Replace the page that will not be used for the longest period. (Theoretical upper bound).
2. **LRU (Least Recently Used)**: Replace page with oldest access timestamp.
3. **Clock Algorithm (Second Chance)**: Approximate LRU using a single reference bit per page frame.
`,
  },
  {
    id: 'note_databases_wal',
    title: 'Database Systems: B+ Trees & WAL Logging',
    subject: 'Databases',
    content: `# Database Storage & Concurrency

## Write-Ahead Logging (WAL) Protocol
1. Any modification to a database page must be recorded in the WAL on non-volatile storage **before** the dirty page is written to disk.
2. A transaction is committed only when its commit record is flushed to the WAL.

### B+ Tree Search Complexity
For a tree of order $M$ containing $N$ keys:
$$\\text{Height} \\le \\lceil \\log_{\\lceil M/2 \\rceil} ((N+1)/2) \\rceil$$
Search cost is bounded by $\\mathcal{O}(\\log_M N)$ disk page reads.
`,
  },
]
