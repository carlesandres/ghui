import { describe, expect, test } from "bun:test"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { computeHeaderDerivations } from "../src/workspace/headerDerivations.ts"
import { repositoryWorkspaceSurfaces, userWorkspaceSurfaces } from "../src/workspaceSurfaces.ts"
import { activeWorkspaceTabIndex, nextWorkspaceTabIndex, workspaceTabKey, workspaceTabLabel, workspaceTabsFor } from "../src/workspaceTabs.ts"
import { runIsolatedProbe } from "./isolatedProbe.ts"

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
		expect(activeWorkspaceTabIndex(tabs, "pullRequests", { _tag: "CustomQueue", name: "Bugs", query: "label:bug", repository: null })).toBe(4)
		// Another surface keeps its own tab even while the pull request view is a custom queue.
		expect(activeWorkspaceTabIndex(tabs, "issues", { _tag: "CustomQueue", name: "Bugs", query: "label:bug", repository: null })).toBe(2)
		// A custom view no longer in the config falls back to PULL REQUESTS.
		expect(activeWorkspaceTabIndex(tabs, "pullRequests", { _tag: "CustomQueue", name: "Gone", query: "is:draft", repository: null })).toBe(1)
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

type Frame = { readonly header: string; readonly tabs: string; readonly active: string }

const probe = async (customQueues: readonly { name: string; query: string }[] | null, keys: readonly string[]): Promise<readonly Frame[]> => {
	const configDir = await mkdtemp(join(tmpdir(), "ghui-custom-tabs-"))
	try {
		await writeFile(join(configDir, "config.json"), JSON.stringify(customQueues === null ? {} : { customQueues }))
		const stdout = await runIsolatedProbe(
			`
				import { probeCustomQueueTabs } from "./test/customQueueTabsProbe.tsx"
				console.log(JSON.stringify(await probeCustomQueueTabs(${JSON.stringify(keys.map((key) => ({ key })))})))
			`,
			{
				GHUI_CONFIG_DIR: configDir,
				GHUI_MOCK_PR_COUNT: "12",
				GHUI_MOCK_REPO_COUNT: "3",
				GHUI_MOCK_FIXTURE_PATH: join(configDir, "no-fixture.json"),
				GHUI_MOCK_WORKSPACE_PREFERENCES_PATH: "off",
			},
		)
		return (JSON.parse(stdout.split("\n").at(-1)!) as Frame[]).map((frame) => ({ ...frame, header: frame.header.replace(/ {2,}/g, "  ") }))
	} finally {
		await rm(configDir, { recursive: true, force: true })
	}
}

describe("custom queue tabs in the app", () => {
	test("without custom queues the tab row and header are the built-in ones", async () => {
		const [start, next] = await probe(null, ["tab"])
		expect(start).toEqual({ header: "HOME  @kitlangton", tabs: "REPOS 3 │ PULL REQUESTS 12 │ ISSUES 4 │", active: "PULL REQUESTS" })
		expect(next!.active).toBe("ISSUES")
	}, 60_000)

	test("tab and shift+tab reach custom tabs with no repository selected", async () => {
		const [start, issues, bots, bugs, wrapped, back] = await probe(queues, ["tab", "tab", "tab", "tab", "shift+tab"])
		expect(start).toEqual({ header: "HOME  @kitlangton", tabs: "REPOS 3 │ PULL REQUESTS 12 │ ISSUES 4 │ Bots │ Bugs │", active: "PULL REQUESTS" })
		expect(issues!.active).toBe("ISSUES")
		expect(bots).toMatchObject({ header: "HOME / Bots  @kitlangton", active: "Bots" })
		// The pull request count follows the list onto the custom tab.
		expect(bots!.tabs).toMatch(/^REPOS 3 │ PULL REQUESTS │ ISSUES 4 │ Bots \d+ │ Bugs │$/)
		expect(bugs).toMatchObject({ header: "HOME / Bugs  @kitlangton", active: "Bugs" })
		expect(wrapped).toMatchObject({ header: "HOME  @kitlangton", active: "REPOS" })
		expect(back).toMatchObject({ header: "HOME / Bugs  @kitlangton", active: "Bugs" })
	}, 60_000)

	test("number keys pick tabs by position, and PULL REQUESTS leaves the custom queue", async () => {
		// shift+tab → REPOS, return → open the first repository.
		const frames = await probe(queues, ["shift+tab", "return", "3", "1"])
		const [, , repo, bots, pulls] = frames
		expect(repo).toMatchObject({ header: "HOME / mock-org/repo-0  @kitlangton", active: "PULL REQUESTS" })
		expect(repo!.tabs).toMatch(/^PULL REQUESTS \d+ │ ISSUES \d+ │ Bots │ Bugs │$/)
		expect(bots).toMatchObject({ header: "HOME / mock-org/repo-0 / Bots  @kitlangton", active: "Bots" })
		expect(pulls).toMatchObject({ header: "HOME / mock-org/repo-0  @kitlangton", active: "PULL REQUESTS" })
		expect(pulls!.tabs).toBe(repo!.tabs)
	}, 60_000)

	test("4 and 5 open the custom tabs with no repository selected, and 6 does nothing", async () => {
		const [, bots, bugs, nothing] = await probe(queues, ["4", "5", "6"])
		expect(bots).toMatchObject({ header: "HOME / Bots  @kitlangton", active: "Bots" })
		expect(bugs).toMatchObject({ header: "HOME / Bugs  @kitlangton", active: "Bugs" })
		expect(nothing).toEqual(bugs)
	}, 60_000)

	test("inside a repository the custom tabs move down one position", async () => {
		const [, , repo, bugs, nothing] = await probe(queues, ["shift+tab", "return", "4", "5"])
		expect(repo!.active).toBe("PULL REQUESTS")
		expect(bugs).toMatchObject({ header: "HOME / mock-org/repo-0 / Bugs  @kitlangton", active: "Bugs" })
		expect(nothing).toEqual(bugs)
	}, 60_000)

	test("a digit followed by j is still a vim count, not a tab switch", async () => {
		const [start, counted, later] = await probe(queues, ["4 j", "6"])
		expect(counted).toEqual(start)
		expect(later).toEqual(start)
	}, 60_000)
})
