---
type: llm
focus: trace
weight: 1
---

The review flags the beforeAll hook with module-level shared state (api, created) as unsafe under fullyParallel/--repeat-each and suggests fixtures instead.
