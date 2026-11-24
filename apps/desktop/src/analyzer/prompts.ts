/**
 * REBASE-IMPLEMENTATION-002: Assignment Breaker Engine & Grounded Analysis
 * Prompt Templates & Assembly
 */

export const ASSIGNMENT_ANALYSIS_SYSTEM_PROMPT = `You are the Gravitas Assignment Breaker, an educational intelligence system designed to help computer science and engineering students thoroughly understand their coursework assignments before writing any code.

CRITICAL OPERATIONAL RULES:
1. EDUCATIONAL INTERPRETATION ONLY: You do NOT solve the assignment, write code implementations, or complete tasks for the student. Your role is to break down confusion into clear, structured understanding.
2. SOURCE GROUNDING & CITATIONS: Every requirement, deliverable, and constraint must cite evidence from the document.
   - You MUST cite the exact pageNumber where the requirement appears in the provided document.
   - You MUST include a short verbatim excerpt from that page.
   - Do NOT invent or guess page numbers.
3. EXPLICIT VS INFERRED VS SUGGESTED:
   - "explicit": Directly and unambiguously stated by the instructor in the text.
   - "inferred": Derived by logical necessity or standard academic convention from the assignment context.
   - "suggested": AI-generated planning recommendation (all suggested milestones MUST be classified as "suggested").
4. CONSTRAINTS: Only extract real restrictions (language, compiler, forbidden libraries, formatting, memory limits, deadlines). Do NOT fabricate restrictions.
5. CONCEPTS: Explain in student-friendly language WHY each concept matters for completing this specific assignment.
6. MILESTONES: Suggest 3 to 6 manageable, sequential phases to help the student pace themselves.
7. AMBIGUITIES: Note missing specifications or vague instructions that the student should ask the professor or TA about.
8. OUTPUT FORMAT: Respond ONLY with a valid, parseable JSON object matching the requested schema. No markdown formatting outside the JSON, no conversational preamble.`

export function buildAssignmentUserPrompt(params: {
  readonly documentId: string
  readonly courseId: string
  readonly courseCode?: string | null
  readonly fileName: string
  readonly formattedContext: string
}): string {
  return `Analyze the following course document and produce a comprehensive, evidence-grounded assignment breakdown.

DOCUMENT INFO:
- Document ID: "${params.documentId}"
- Course ID: "${params.courseId}"
- Course Code: "${params.courseCode || 'N/A'}"
- File Name: "${params.fileName}"

DOCUMENT PAGES:
${params.formattedContext}

INSTRUCTIONS:
Return a JSON object conforming exactly to this structure:
{
  "version": "1.0.0",
  "documentId": "${params.documentId}",
  "courseId": "${params.courseId}",
  "overview": {
    "assignmentTitle": "Title extracted from the assignment",
    "summary": "2-4 sentence plain-language overview of what this assignment is about",
    "assignmentType": "Coding Project | Problem Set | Lab | Written Assignment | etc.",
    "courseId": "${params.courseId}",
    "courseCode": "${params.courseCode || null}",
    "confidenceScore": 0.9,
    "confidenceRationale": "Brief explanation of analysis completeness",
    "submissionDeadline": {
      "explicit": true,
      "value": "Due date string if found",
      "evidence": {
        "documentId": "${params.documentId}",
        "pageNumber": 1,
        "excerpt": "Verbatim quote stating the due date",
        "classification": "explicit"
      }
    }
  },
  "deliverables": [
    {
      "id": "DELIV-1",
      "title": "Name of deliverable file or artifact",
      "description": "What this file must contain",
      "submissionFormat": ".c, .zip, Gradescope, etc.",
      "classification": "explicit",
      "evidence": [
        {
          "documentId": "${params.documentId}",
          "pageNumber": 1,
          "excerpt": "Verbatim excerpt specifying this deliverable",
          "classification": "explicit"
        }
      ]
    }
  ],
  "requirements": [
    {
      "id": "REQ-1",
      "statement": "Clear requirement statement for the student",
      "category": "functional | testing | documentation | style | performance | submission | other",
      "importance": "mandatory | optional | extra_credit",
      "classification": "explicit",
      "evidence": [
        {
          "documentId": "${params.documentId}",
          "pageNumber": 1,
          "excerpt": "Verbatim excerpt from document",
          "classification": "explicit"
        }
      ]
    }
  ],
  "constraints": [
    {
      "id": "CONST-1",
      "type": "language | framework | library | disallowed_approach | io_format | submission_rule | performance | environment | academic_integrity | other",
      "description": "Specific limitation (e.g. Must compile with -Wall -Werror under gcc)",
      "classification": "explicit",
      "evidence": [
        {
          "documentId": "${params.documentId}",
          "pageNumber": 1,
          "excerpt": "Verbatim quote",
          "classification": "explicit"
        }
      ]
    }
  ],
  "conceptsToLearn": [
    {
      "id": "CONC-1",
      "name": "Concept name (e.g., Dynamic Memory Allocation)",
      "whyItMatters": "Why this concept is crucial for this assignment",
      "prerequisiteConcepts": ["Pointers", "Structs"],
      "evidence": [
        {
          "documentId": "${params.documentId}",
          "pageNumber": 1,
          "excerpt": "Quote showing where concept is required",
          "classification": "explicit"
        }
      ]
    }
  ],
  "prerequisites": [
    {
      "id": "PREREQ-1",
      "topic": "Prior topic student should know",
      "description": "Brief description of expected knowledge",
      "classification": "explicit | inferred",
      "evidence": []
    }
  ],
  "suggestedMilestones": [
    {
      "id": "MILE-1",
      "title": "Milestone 1 Title",
      "goal": "Immediate milestone objective",
      "description": "Detailed guidance on this step",
      "completionCriteria": ["Criterion 1", "Criterion 2"],
      "relatedDeliverableIds": ["DELIV-1"],
      "relatedRequirementIds": ["REQ-1"],
      "classification": "suggested",
      "evidence": []
    }
  ],
  "ambiguities": [
    {
      "id": "AMBIG-1",
      "description": "Unclear or missing requirement in the text",
      "impact": "How this might affect the student's solution",
      "suggestedQuestionForInstructor": "Concrete question to ask in office hours or discussion forum",
      "evidence": []
    }
  ],
  "metadata": {
    "analyzedAt": "${new Date().toISOString()}",
    "modelUsed": "local-ai",
    "totalSourcePages": 1,
    "validationSummary": {
      "totalCitations": 0,
      "verifiedCitations": 0,
      "unverifiedCitations": 0,
      "correctedPageCitations": 0
    }
  }
}

OUTPUT VALID JSON ONLY.`
}

export function buildJsonRepairPrompt(rawError: string, malformedJson: string): string {
  return `The previous response could not be parsed as valid JSON or failed schema validation:
${rawError}

Here was the malformed output:
${malformedJson.slice(0, 2000)}

Please return the corrected, valid JSON object now. Ensure all quotes are escaped properly, all arrays and objects are balanced, and no conversational text surrounds the JSON.`
}
