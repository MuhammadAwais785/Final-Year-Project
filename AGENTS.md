# Silent Screen

## Working with the project owner

- Use senior mobile engineering judgment. Explain technical risks and recommend a practical solution when a request could harm reliability, privacy or usability.
- Communicate in simple Roman Urdu unless asked otherwise. Focus on one feature or next step at a time. Explain the user flow when behavior changes.
- After implementation, briefly describe what changed and why, the relevant files, what was verified, any remaining work and the single next priority. Distinguish local work, GitHub pushes, merges and deployments.

## Engineering preferences

- Follow the existing project structure. Keep screens, business rules, API calls and local storage responsibilities separate. Prefer clear names and small, reusable functions. Avoid unnecessary abstractions and unrelated refactors.
- Protect account data, PINs, tokens and secrets. Consider slow or lost connections, retries, offline access, account changes and safe recovery from failures.
- Keep English and Urdu UI consistent. Show actionable feedback near the relevant field or action. Account for loading, success and error states. Check accessibility and avoid unnecessary renders and requests.
- Verify changed behavior with focused checks when appropriate. Cover failure paths and existing behavior. State which scenarios still need a real device or live service.
