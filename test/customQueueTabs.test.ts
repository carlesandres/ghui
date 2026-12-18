import { describe, expect, test } from "bun:test"
import { computeHeaderDerivations } from "../src/workspace/headerDerivations.ts"
import { repositoryWorkspaceSurfaces, userWorkspaceSurfaces } from "../src/workspaceSurfaces.ts"
import { activeWorkspaceTabIndex, nextWorkspaceTabIndex, workspaceTabKey, workspaceTabLabel, workspaceTabsFor } from "../src/workspaceTabs.ts"
import { type AppStep, runAppProbe } from "./runAppProbe.ts"

const queues = [
	{ name: "Bots", query: "author:app/dependabot" },
	{ name: "Bugs", query: "label:bug" },
]
const labels = (tabs: ReturnType<typeof workspaceTabsFor>) => tabs.map(workspaceTabLabel)

describe("workspace tab list", () => {
	test("is the built-in surfaces when there are no custom queues", () => {
		expect(labels(workspaceTabsFor(userWorkspaceSurfaces))).toEqual(["REPOS", "PULL REQUESTS", "ISSUES"])
		expect(labels(workspaceTabsFor(repositoryWorkspaceSurfaces, []))).toEqual(["PULL REQUESTS", "ISSUES"])
	})

	test("adds one tab per custom queue after the built-in ones, with or without a repository", () => {
		expect(labels(workspaceTabsFor(userWorkspaceSurfaces, queues))).toEqual(["REPOS", "PULL REQUESTS", "ISSUES", "Bots", "Bugs"])
		expect(labels(workspaceTabsFor(repositoryWorkspaceSurfaces, queues))).toEqual(["PULL REQUESTS", "ISSUES", "Bots", "Bugs"])
	})

	test("keys built-in tabs by surface and custom tabs by position", () => {
		const tabs = workspaceTabsFor(repositoryWorkspaceSurfaces, [...queues, queues[0]!])
		expect(tabs.map(workspaceTabKey)).toEqual(["pullRequests", "issues", "custom:2", "custom:3", "custom:4"])
	})

	test("the open custom queue's tab is active, not PULL REQUESTS", () => {
		const tabs = workspaceTabsFor(userWorkspaceSurfaces, queues)
		expect(activeWorkspaceTabIndex(tabs, "pullRequests", { _tag: "Queue", mode: "authored", repository: null })).toBe(1)
		expect(activeWorkspaceTabIndex(tabs, "pullRequests", { _tag: "CustomQueue", position: 1, name: "Bugs", query: "label:bug", repository: null })).toBe(4)
		// Another surface keeps its own tab even while the pull request view is a custom queue.
		expect(activeWorkspaceTabIndex(tabs, "issues", { _tag: "CustomQueue", position: 1, name: "Bugs", query: "label:bug", repository: null })).toBe(2)
		// A custom view no longer in the config falls back to PULL REQUESTS.
		expect(activeWorkspaceTabIndex(tabs, "pullRequests", { _tag: "CustomQueue", position: 2, name: "Gone", query: "is:draft", repository: null })).toBe(1)
	})

	test("cycling wraps around the whole tab row", () => {
		expect(nextWorkspaceTabIndex(2, 1, 5)).toBe(3)
		expect(nextWorkspaceTabIndex(4, 1, 5)).toBe(0)
		expect(nextWorkspaceTabIndex(0, -1, 5)).toBe(4)
	})
})

describe("header with a custom queue open", () => {
	const base = { username: "octocat", notice: null, headerFooterWidth: 60 }

	test("is unchanged without one", () => {
		expect(computeHeaderDerivations({ ...base, selectedRepository: null })).toMatchObject({ headerRepoWidth: 0, headerQueueWidth: 0 })
		expect(computeHeaderDerivations({ ...base, selectedRepository: "owner/name", customQueueName: null })).toMatchObject({
			headerRepoWidth: 60 - "@octocat".length - "HOME".length - 3,
			headerQueueWidth: 0,
		})
	})

	test("gives the queue name the space after HOME, or after the repository", () => {
		expect(computeHeaderDerivations({ ...base, selectedRepository: null, customQueueName: "Bots" })).toMatchObject({
			headerRepoWidth: 0,
			headerQueueWidth: 60 - "@octocat".length - "HOME".length - 3,
		})
		expect(computeHeaderDerivations({ ...base, selectedRepository: "owner/name", customQueueName: "Bots" })).toMatchObject({
			headerRepoWidth: "owner/name".length,
			headerQueueWidth: 60 - "@octocat".length - "HOME".length - 3 - "owner/name".length - 3,
		})
	})
})

const probe = (customQueues: readonly { name: string; query: string }[], steps: readonly AppStep[]) => runAppProbe({ customQueues }, steps)

// shift+tab → REPOS, return → open the first repository.
const openRepository: readonly AppStep[] = [
	{ keys: "shift+tab", active: "REPOS" },
	{ keys: "return", active: "PULL REQUESTS", screen: "HOME / mock-org/repo-0" },
]

describe("custom queue tabs in the app", () => {
	test("without custom queues the tab row and header are the built-in ones", async () => {
		const [start] = await runAppProbe({}, [{ keys: "tab", active: "ISSUES" }])
		expect(start).toMatchObject({ header: "HOME  @kitlangton", tabs: "REPOS 3 │ PULL REQUESTS 12 │ ISSUES 4 │", active: "PULL REQUESTS" })
	}, 60_000)

	test("tab and shift+tab reach custom tabs with no repository selected", async () => {
		const [start, , bots, bugs, wrapped, back] = await probe(queues, [
			{ keys: "tab", active: "ISSUES" },
			{ keys: "tab", active: "Bots" },
			{ keys: "tab", active: "Bugs" },
			{ keys: "tab", active: "REPOS" },
			{ keys: "shift+tab", active: "Bugs" },
		])
		expect(start).toMatchObject({ header: "HOME  @kitlangton", tabs: "REPOS 3 │ PULL REQUESTS 12 │ ISSUES 4 │ Bots │ Bugs │", active: "PULL REQUESTS" })
		expect(bots!.header).toBe("HOME / Bots  @kitlangton")
		// The pull request count follows the list onto the custom tab.
		expect(bots!.tabs).toMatch(/^REPOS 3 │ PULL REQUESTS │ ISSUES 4 │ Bots \d+ │ Bugs │$/)
		expect(bugs!.header).toBe("HOME / Bugs  @kitlangton")
		expect(wrapped!.header).toBe("HOME  @kitlangton")
		expect(back!.header).toBe("HOME / Bugs  @kitlangton")
	}, 60_000)

	test("number keys pick tabs by position, and PULL REQUESTS leaves the custom queue", async () => {
		const [, , repo, bots, pulls] = await probe(queues, [...openRepository, { keys: "3", active: "Bots" }, { keys: "1", active: "PULL REQUESTS" }])
		expect(repo!.header).toBe("HOME / mock-org/repo-0  @kitlangton")
		expect(repo!.tabs).toMatch(/^PULL REQUESTS \d+ │ ISSUES \d+ │ Bots │ Bugs │$/)
		expect(bots!.header).toBe("HOME / mock-org/repo-0 / Bots  @kitlangton")
		expect(pulls!.header).toBe("HOME / mock-org/repo-0  @kitlangton")
		expect(pulls!.tabs).toBe(repo!.tabs)
	}, 60_000)

	test("4 and 5 open the custom tabs with no repository selected, and 6 does nothing", async () => {
		const [, bots, bugs, nothing] = await probe(queues, [
			{ keys: "4", active: "Bots" },
			{ keys: "5", active: "Bugs" },
			{ keys: "6", nothingHappens: true },
		])
		expect(bots!.header).toBe("HOME / Bots  @kitlangton")
		expect(bugs!.header).toBe("HOME / Bugs  @kitlangton")
		expect(nothing).toEqual(bugs!)
	}, 60_000)

	test("inside a repository the custom tabs move down one position", async () => {
		const [, , , bugs, nothing] = await probe(queues, [...openRepository, { keys: "4", active: "Bugs" }, { keys: "5", nothingHappens: true }])
		expect(bugs!.header).toBe("HOME / mock-org/repo-0 / Bugs  @kitlangton")
		expect(nothing).toEqual(bugs!)
	}, 60_000)

	test("a digit followed by j is still a vim count, not a tab switch", async () => {
		// The detail pane follows the selection, so a move changes the screen.
		const [start, counted] = await probe(queues, [{ keys: "4 j" }])
		expect(counted!.screen).not.toBe(start!.screen)
		expect(counted).toMatchObject({ header: start!.header, tabs: start!.tabs, active: "PULL REQUESTS" })
	}, 60_000)

	test("ISSUES shows the plain repository issues after a custom queue tab, until the filter modal picks a queue there", async () => {
		const [, , , , plain, , , , picked, , , pulls] = await probe(queues, [
			...openRepository,
			{ keys: "3", active: "Bots" },
			{ keys: "g i", active: "ISSUES" },
			{ keys: "f", screen: "Filter Issues[^]*› all" },
			{ keys: "down", screen: "› author:@me" },
			{ keys: "down", screen: "› Bots" },
			{ keys: "return", active: "ISSUES" },
			{ keys: "f", screen: "Filter Issues[^]*› Bots" },
			{ keys: "escape", screen: "^(?![^]*Filter Issues)" },
			{ keys: "g p", active: "PULL REQUESTS" },
		])
		expect(plain!.active).toBe("ISSUES")
		expect(picked!.header).toBe("HOME / mock-org/repo-0  @kitlangton")
		expect(pulls!.header).toBe("HOME / mock-org/repo-0  @kitlangton")
	}, 60_000)

	test("queues that share a name or a query each open and highlight their own tab", async () => {
		const repeated = [
			{ name: "Dup", query: "label:bug" },
			{ name: "Dup", query: "label:docs" },
			{ name: "Other", query: "label:bug" },
			{ name: "Dup", query: "label:bug" },
		]
		// The count sits on the open tab, which tells tabs with one name apart.
		const tabRow = (open: number) => `ISSUES \\d+ │ ${repeated.map(({ name }, index) => (index === open ? `${name} \\d+` : name)).join(" │ ")} │`
		await probe(repeated, [
			{ keys: "4", active: "Dup", screen: tabRow(0) },
			{ keys: "tab", active: "Dup", screen: tabRow(1) },
			{ keys: "tab", active: "Other", screen: tabRow(2) },
			{ keys: "tab", active: "Dup", screen: tabRow(3) },
			{ keys: "tab", active: "REPOS" },
			{ keys: "6", active: "Other", screen: tabRow(2) },
			{ keys: "4", active: "Dup", screen: tabRow(0) },
			// The palette lists the three queues named Dup in config order.
			{ keys: "ctrl+p", screen: "Show custom queue" },
			{ keys: "D u p", screen: "Dup[^]*Dup[^]*Dup[^]*Dup" },
			{ keys: "down" },
			{ keys: "return", active: "Dup", screen: tabRow(1) },
		])
	}, 60_000)

	test("the filter modal tells queues with one name apart", async () => {
		const repeated = [
			{ name: "Dup", query: "label:bug" },
			{ name: "Dup", query: "label:docs" },
		]
		await probe(repeated, [...openRepository, { keys: "4", screen: "│ Dup │ Dup \\d+ │" }, { keys: "f", screen: "› Dup label:docs" }])
	}, 60_000)
})
