---
"@kitlangton/ghui": minor
---

Add custom queues: define `customQueues` in `config.json`, each a `name` and a GitHub search `query`, and open them from the filter modal (`f`) inside a repository or from the command palette ("Show custom queue: <name>") with or without one. Queries run with GitHub's advanced issue search, so `OR` and parentheses work; ghui adds `is:pr`/`is:issue`, `repo:` when a repository is selected, and open, non-archived, newest-first defaults unless the query sets them.
