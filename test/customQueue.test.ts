import { describe, expect, test } from "bun:test"
import { itemQueryCacheKeyHasRepository, searchQualifier } from "../src/item.ts"
import { trimItemLoadCache } from "../src/item/load.ts"
import { issueViewCacheKey } from "../src/issueViews.ts"
import { activePullRequestViews, viewCacheKey, viewToListInput, type PullRequestView } from "../src/pullRequestViews.ts"

const customQueue = (query: string, repository: string | null): PullRequestView => ({ _tag: "CustomQueue", name: "Mine + bots", query, repository })
const queryFor = (view: PullRequestView) => searchQualifier(viewToListInput(view, null, 50))

describe("custom queue search query", () => {
	test("no repository → no repo: qualifier, defaults appended", () => {
		expect(queryFor(customQueue("is:pr is:open user:octocat", null))).toBe("(is:pr is:open user:octocat) archived:false sort:updated-desc")
	})

	test("with a repository → scoped with repo:", () => {
		expect(queryFor(customQueue("author:app/dependabot", "owner/name"))).toBe("is:pr repo:owner/name (author:app/dependabot) is:open archived:false sort:updated-desc")
	})

	test("a top-level OR stays inside the added filters", () => {
		expect(queryFor(customQueue("author:@me OR author:app/dependabot", "owner/name"))).toBe(
			"is:pr repo:owner/name (author:@me OR author:app/dependabot) is:open archived:false sort:updated-desc",
		)
	})

	test("qualifiers the user already set are not added again", () => {
		expect(queryFor(customQueue("user:me is:merged archived:true sort:created-asc", null))).toBe("is:pr (user:me is:merged archived:true sort:created-asc)")
		expect(queryFor(customQueue("user:me -is:open", null))).toBe("is:pr (user:me -is:open) archived:false sort:updated-desc")
		expect(queryFor(customQueue("user:me state:closed", null))).toBe("is:pr (user:me state:closed) archived:false sort:updated-desc")
	})

	test("is:private is not mistaken for is:pr", () => {
		expect(queryFor(customQueue("is:private", null))).toBe("is:pr (is:private) is:open archived:false sort:updated-desc")
	})

	test("issue side prepends is:issue and respects a null repository", () => {
		expect(searchQualifier({ kind: "issue", mode: "all", repository: null, cursor: null, pageSize: 50, rawQualifier: "user:me" })).toBe(
			"is:issue (user:me) is:open archived:false sort:updated-desc",
		)
	})
})

describe("custom queue views", () => {
	const queues = [{ name: "Mine + bots", query: "is:pr user:octocat" }]

	test("are listed with no repository selected", () => {
		const views = activePullRequestViews({ _tag: "Queue", mode: "authored", repository: null }, queues)
		expect(views.at(-1)).toEqual({ _tag: "CustomQueue", name: "Mine + bots", query: "is:pr user:octocat", repository: null })
	})

	test("are listed and scoped with a repository selected", () => {
		const views = activePullRequestViews({ _tag: "Repository", repository: "owner/name" }, queues)
		expect(views.at(-1)).toEqual({ _tag: "CustomQueue", name: "Mine + bots", query: "is:pr user:octocat", repository: "owner/name" })
	})

	test("cache keys use _ for no repository and don't collide", () => {
		const global = viewCacheKey(customQueue("is:pr user:octocat", null))
		const scoped = viewCacheKey(customQueue("is:pr user:octocat", "owner/name"))
		expect(global).toBe("pullRequest:custom:is:pr user:octocat:_")
		expect(itemQueryCacheKeyHasRepository(global)).toBe(false)
		expect(itemQueryCacheKeyHasRepository(scoped)).toBe(true)
		const keys = [
			global,
			scoped,
			viewCacheKey(customQueue("is:pr user:other", null)),
			viewCacheKey({ _tag: "Queue", mode: "authored", repository: null }),
			viewCacheKey({ _tag: "Repository", repository: "owner/name" }),
			issueViewCacheKey({ _tag: "CustomQueue", name: "x", query: "is:pr user:octocat", repository: null }),
		]
		expect(new Set(keys).size).toBe(keys.length)
	})

	test("cache trimming keeps global custom queues and trims repo-scoped ones", () => {
		const global = viewCacheKey(customQueue("user:me", null))
		const cache = {
			[global]: 0,
			[viewCacheKey(customQueue("user:me", "a/one"))]: 1,
			[viewCacheKey(customQueue("user:me", "a/two"))]: 2,
		}
		expect(Object.keys(trimItemLoadCache(cache, itemQueryCacheKeyHasRepository, 1))).toEqual([global, viewCacheKey(customQueue("user:me", "a/two"))])
	})
})
