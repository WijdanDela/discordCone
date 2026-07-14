<!--
Sync Impact Report
==================
Version change: (template, unversioned) → 1.0.0
Bump rationale: Initial ratification. Template placeholders replaced with concrete
  principles and governance; first versioned constitution for the project.

Modified principles:
  - [PRINCIPLE_1_NAME] → I. Simplicity First
  - [PRINCIPLE_2_NAME] → II. Real-Time Correctness
  - [PRINCIPLE_3_NAME] → III. End-to-End Type Safety
  - [PRINCIPLE_4_NAME] → IV. Security Basics
  - [PRINCIPLE_5_NAME] → V. Incremental Delivery and Testing

Added sections:
  - Security Requirements (was [SECTION_2_NAME])
  - Development Workflow (was [SECTION_3_NAME])

Removed sections: none

Templates requiring updates:
  - .specify/templates/plan-template.md ✅ compatible (Constitution Check gate is
    dynamic; no principle-specific edits required)
  - .specify/templates/spec-template.md ✅ compatible (no mandatory sections
    added/removed by this constitution)
  - .specify/templates/tasks-template.md ✅ compatible (task categories cover the
    testing/security/incremental principles introduced here)
  - .claude/skills/speckit-* commands ✅ reviewed; no outdated agent-specific
    references requiring changes

Follow-up TODOs: none
-->

# Discord Clone Constitution

## Core Principles

### I. Simplicity First

- MUST prefer the smallest solution that satisfies the specification.
- MUST avoid speculative abstractions and unnecessary dependencies.
- SHOULD choose clear and maintainable implementations over complex designs.

Rationale: A chat, presence, and calling application accrues complexity quickly.
Keeping each change minimal preserves reviewability and reduces the surface area
for bugs and maintenance cost.

### II. Real-Time Correctness

- MUST ensure the UI reflects server state through reactive subscriptions.
- MUST NOT rely on manual polling or page refreshes for real-time features.
- MUST design messaging, presence, and calling features around consistent state
  updates.

Rationale: Real-time fidelity is the defining feature of the product. Deriving the
UI from live server state—rather than ad-hoc refreshes—prevents stale views and
divergent client state.

### III. End-to-End Type Safety

- MUST use TypeScript strict mode throughout the application.
- MUST keep database access aligned with typed schema definitions.
- SHOULD prevent avoidable runtime errors through strong typing.

Rationale: Types shared from the database through the API to the UI catch whole
classes of defects at compile time, which is cheaper and safer than discovering
them in production real-time flows.

### IV. Security Basics

- MUST validate authentication and authorization in every backend operation.
- MUST ensure users can only access resources they are permitted to use.
- MUST never commit secrets or sensitive configuration files.

Rationale: Messaging and calling handle private user data. Enforcing authz on every
operation and keeping secrets out of the repository are baseline, non-negotiable
protections against data exposure.

### V. Incremental Delivery and Testing

- MUST keep the application runnable after completing each user story.
- MUST implement changes in small verified milestones.
- SHOULD separate business logic from UI so critical flows can be tested.
- MUST include smoke tests for important flows such as sending messages and joining
  calls.

Rationale: Small, always-runnable increments make progress verifiable and defects
easy to localize. Smoke tests on core flows protect the features users depend on
most.

## Security Requirements

- Authentication MUST be verified before any protected operation executes.
- Authorization MUST be checked at the point of every resource access; a user MUST
  NOT be able to read or mutate resources they are not permitted to use.
- Input from clients MUST be validated and treated as untrusted at backend
  boundaries.
- Secrets and sensitive configuration MUST be kept out of version control; only
  non-sensitive, example configuration may be committed.
- User data MUST be handled and stored so that only permitted parties can access it.

## Development Workflow

- Work MUST proceed as incremental milestones, each leaving the application in a
  runnable state.
- Each milestone MUST be verified before moving on; smoke tests for core flows MUST
  pass.
- Changes MUST be reviewed through the project's artifacts (specifications, plans,
  and tasks) before and as they are implemented.
- Specification and implementation MUST be kept consistent; divergence MUST be
  resolved by updating the specification or the code so they agree.

## Governance

- This constitution is the highest-level guidance for the project and supersedes
  other practices where they conflict.
- Any change to this constitution MUST be a documented update accompanied by a
  version increment following the versioning policy below.
- All implementation decisions MUST be checked against these principles; deviations
  MUST be justified and recorded in the relevant plan or task artifact.

Versioning policy (semantic):
- MAJOR: Backward-incompatible governance changes or principle removals/redefinitions.
- MINOR: A new principle or section is added, or guidance is materially expanded.
- PATCH: Clarifications, wording, or non-semantic refinements.

**Version**: 1.0.0 | **Ratified**: 2026-07-14 | **Last Amended**: 2026-07-14
