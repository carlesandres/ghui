---
"@kitlangton/ghui": minor
---

Add custom queues: define `customQueues` in `config.json`, each a `name` and a GitHub search `query`, and each appears as its own tab after REPOS, PULL REQUESTS and ISSUES, with or without a repository selected. Switch to it like any other tab (`tab`/`shift-tab`, number keys `1`-`9`, mouse, or "Show custom queue: <name>" in the command palette); the header shows the queue's name while it is open. When the tabs don't all fit, long queue names are shortened and the row scrolls to the open tab. Inside a repository they also appear in the filter modal (`f`), for pull requests and issues. Queries run with GitHub's advanced issue search, so `OR` and parentheses work; ghui puts the query in brackets and adds `is:pr`/`is:issue`, `repo:` when a repository is selected, and open, non-archived, newest-first defaults unless the query sets them.
