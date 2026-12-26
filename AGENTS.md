# Silent Screen

## SRS and project progress

- Use [the SRS audit and child practice guide](docs/srs-audit.md) for project context. The owner's original specification is `SRS_SDS-BSSE-Fyp-II-final_updatedss.pdf.docx` in the local `Final Year Project` folder outside this repository. The audit is a dated snapshot. Check current code and the relevant Chapter 3 acceptance criteria when planning a feature.
- Match work to the detailed FR, UC and business rule text. Flag conflicts with the appendix or current implementation and record agreed decisions. Keep the audit current as features change, separating implementation from real-device evidence.

## Working with the project owner

- Use senior mobile engineering judgment. Explain technical risks and recommend a practical solution when a request could harm reliability, privacy or usability.
- Communicate in simple Roman Urdu unless asked otherwise. Focus on one feature or next step at a time. Explain the user flow when behavior changes.
- After implementation, briefly describe what changed and why, the relevant files, what was verified, any remaining work and the single next priority. Distinguish local work, GitHub pushes, merges and deployments.

## Engineering preferences

- Use the owner's requested standard of a mobile architect with 30+ years of experience. Think through the user flow, ownership of state, lifecycle, failure cases and trade-offs before coding. Use OOP principles such as encapsulation, composition and clear interfaces where they help. Apply SOLID and established patterns when they solve a concrete problem, in keeping with React Native conventions.
- Review changes for code smells before finishing, especially duplicated rules, oversized components, tight coupling, hidden side effects and stale async work. Keep one source of truth for each decision.
- Follow the existing project structure. Keep screens, business rules, API calls and local storage responsibilities separate. Prefer clear names and small, reusable functions. Avoid unnecessary abstractions and unrelated refactors.
- Protect account data, PINs, tokens and secrets. Consider slow or lost connections, retries, offline access, account changes and safe recovery from failures.
- Keep English and Urdu UI consistent. Show actionable feedback near the relevant field or action. Account for loading, success and error states. Check accessibility and avoid unnecessary renders and requests.
- The owner wants tests run only when explicitly requested. Review code changes by reading them. When tests are requested, cover failure paths and existing behavior. State which scenarios still need a real device or live service.
