# Portolan Phase 3 — DSA Curriculum Coverage

## Summary
- **Curriculum Topics:** **19 / 19** ordered topics defined in `packages/domain/src/dsa/curriculum.ts` (`DSA_CURRICULUM_TOPICS`).
- **Verified Problems:** **37** problems implemented across `packages/domain/src/dsa/problemsFoundations.ts` (17 problems) and `packages/domain/src/dsa/problemsPatterns.ts` (20 problems).
- **Verification:** All **37 / 37** reference solutions execute and pass 100% of their test cases in `SandboxedPythonRunner` (`apps/desktop/src/dsa/__tests__/dsaCurriculumAndSandbox.test.ts`).

## Topic Matrix (19 Topics)
1. `programming-fundamentals` — Sum of Even Numbers, Count Vowels in String
2. `complexity-analysis` — Running Prefix Sums, Index of Maximum Element
3. `arrays-strings` — Rotate Array Right by K, Product of Array Except Self
4. `hashing` — Two Sum (with `inefficientSolutionPython`), Applied: Duplicate Hackathon Submission Detector
5. `searching-sorting` — Binary Search, Applied: Multi-Key Opportunity Ranking
6. `two-pointers` — Valid Alphanumeric Palindrome, Two Sum in Sorted Array
7. `sliding-window` — Maximum Sum Subarray of Size K, Longest Substring Without Repeating Characters
8. `recursion` — Fast Exponentiation (x^n), Flatten Nested Integer List
9. `linked-lists` — Reverse Singly Linked List, Linked List Cycle Entry (Floyd)
10. `stacks-queues` — Valid Parentheses, Next Warmer Day (Monotonic Stack)
11. `trees-bst` — Maximum Depth of Binary Tree, Validate Binary Search Tree
12. `heaps` — Kth Largest Element, Applied: Priority Deadline Task Scheduler
13. `graphs` — Count Graph Connected Components, Applied: Course / Build Dependency Cycle Check
14. `greedy` — Maximum Non-Overlapping Intervals, Jump Game Reachability
15. `backtracking` — Generate All Subsets, Combination Sum
16. `dynamic-programming` — Climbing Stairs, Coin Change (Minimum Coins)
17. `union-find` — Dynamic Network Connectivity (Union-Find)
18. `bit-manipulation` — Single Number (XOR), Count Set Bits (Brian Kernighan)
19. `advanced-topics` — Applied: Mini Inverted Index Search, Trie Prefix Counter

## Applied Engineering Transfer Challenges
5 problems (`isAppliedTransfer: true`) connect DSA concepts to Portolan's engineering workflows:
- Duplicate Hackathon Submission Detector (`hashing`)
- Multi-Key Opportunity Ranking (`searching-sorting`)
- Priority Deadline Task Scheduler (`heaps`)
- Course / Build Dependency Cycle Check (`graphs`)
- Mini Inverted Index Search (`advanced-topics`)
