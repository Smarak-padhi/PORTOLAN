# Role & Skill Taxonomy

## 1. Role Catalogue (`ROLE_CATALOGUE`)
Defined in `packages/domain/src/career/roleCatalogue.ts`, `ROLE_CATALOGUE` contains **14** structured `RoleProfile` entries covering software, systems, data, AI/ML, embedded/IoT, security, and product engineering tracks (e.g., `software-engineer`, `backend-engineer`, `frontend-engineer`, `fullstack-engineer`, `data-engineer`, `ml-engineer`, `embedded-systems-engineer`, `devops-sre-engineer`, `security-engineer`, `mobile-engineer`, `cloud-architect`, `systems-programmer`, `qa-automation-engineer`, `product-engineer`).

## 2. Skill & Evidence Mapping (`RoleSkillRequirement`)
Each `RoleProfile` defines `requiredSkills: readonly RoleSkillRequirement[]` with:
- `skillId` & `skillName`
- `category`: `CS_FUNDAMENTALS` | `PROGRAMMING` | `SYSTEMS` | `DATA` | `PROJECT_DELIVERY` | `COMMUNICATION` | `DOMAIN_SPECIALTY`
- `importance`: `CORE` | `RECOMMENDED` | `OPTIONAL`
- `targetEvidenceLevel`: mapped directly to Portolan's 8-stage `LearningEvidenceLevel` (e.g., `INDEPENDENTLY_DEMONSTRATED`, `RETAINED`).
- `description`: concrete expectation for the student.

## 3. Token & Concept Matching
Hardened in commit `34e2758` (`packages/domain/src/career/`), skill and concept matching normalizes phrases and uses token-boundary matching to avoid false substring positives while linking DSA topics, Project Studio disciplines, and SQL practice (`sql_data_modeling`) to role requirements.
