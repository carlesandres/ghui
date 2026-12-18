import { describe, expect, test } from "bun:test"
import { TextAttributes } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { createRoot } from "@opentui/react"
import { act } from "react"
import { WorkspaceTabs } from "../src/ui/WorkspaceTabs.tsx"
import { userWorkspaceSurfaces } from "../src/workspaceSurfaces.ts"
import { layoutWorkspaceTabs, workspaceTabsFor } from "../src/workspaceTabs.ts"
import { runAppProbe } from "./runAppProbe.ts"

const queues = ["Needs review", "Dependency updates from bots", "Bugs", "Documentation", "Stale"].map((name) => ({ name, query: `label:"${name}"` }))
const counts = { repos: 12, pullRequests: "50+", issues: 7 }

// Renders the tab row, optionally clicking a column, and checks that the
// divider junctions line up with the separators that were drawn.
const render = async (names: typeof queues, activeIndex: number, width: number, clickColumn?: (row: string) => number) => {
	// @ts-expect-error -- React's act environment flag is intentionally global.
	globalThis.IS_REACT_ACT_ENVIRONMENT = true
	const layout = layoutWorkspaceTabs({ tabs: workspaceTabsFor(userWorkspaceSurfaces, names), counts, activeIndex, width })
	const setup = await createTestRenderer({ width, height: 1 })
	const root = createRoot(setup.renderer)
	const selected: number[] = []
	try {
		act(() => root.render(<WorkspaceTabs layout={layout} activeIndex={activeIndex} width={width} onSelect={(index) => selected.push(index)} />))
		await setup.renderOnce()
		const row = setup.captureCharFrame().split("\n")[0]!
		const active = setup
			.captureSpans()
			.lines[0]!.spans.filter((span) => (span.attributes & TextAttributes.BOLD) !== 0)
			.map((span) => span.text)
			.join("")
		expect([...row].flatMap((char, column) => (char === "│" ? [column] : []))).toEqual([...layout.separatorColumns])
		if (clickColumn) await act(async () => setup.mockMouse.click(clickColumn(row), 0))
		return { row: row.trim(), active, selected }
	} finally {
		act(() => root.unmount())
		setup.renderer.destroy()
	}
}

const rows = async (names: typeof queues, width: number) => {
	const result: string[] = []
	for (let index = 0; index < userWorkspaceSurfaces.length + names.length; index++) {
		const { row, active } = await render(names, index, width)
		expect(active).not.toBe("")
		expect(row).toContain(active)
		result.push(row)
	}
	return result
}

describe("workspace tab row", () => {
	test("draws full labels when they fit, however long", async () => {
		expect(await render(queues.slice(0, 2), 1, 120)).toMatchObject({
			row: "REPOS 12 │ PULL REQUESTS 50+ │ ISSUES 7 │ Needs review │ Dependency updates from bots │",
			active: "PULL REQUESTS",
		})
		expect((await render([], 0, 80)).row).toBe("REPOS 12 │ PULL REQUESTS 50+ │ ISSUES 7 │")
	})

	test("at 120 columns draws five queues in full", async () => {
		for (const row of await rows(queues, 120))
			expect(row).toBe("REPOS 12 │ PULL REQUESTS 50+ │ ISSUES 7 │ Needs review │ Dependency updates from bots │ Bugs │ Documentation │ Stale │")
	})

	test("shortens long custom names before hiding any tab", async () => {
		for (const row of await rows(queues, 110)) expect(row).toBe("REPOS 12 │ PULL REQUESTS 50+ │ ISSUES 7 │ Needs review │ Dependency upda… │ Bugs │ Documentation │ Stale │")
	})

	test("at 80 columns scrolls to keep the active tab visible and marks the hidden sides", async () => {
		const start = "REPOS 12 │ PULL REQUESTS 50+ │ ISSUES 7 │ Needs review │ Dependency upda… │ ›"
		const end = "‹ │ ISSUES 7 │ Needs review │ Dependency upda… │ Bugs │ Documentation │ Stale │"
		expect(await rows(queues, 80)).toEqual([start, start, start, start, start, "‹ │ PULL REQUESTS 50+ │ ISSUES 7 │ Needs review │ Dependency upda… │ Bugs │ ›", end, end])
	})

	test("shortens the active tab when it alone is wider than the row", async () => {
		expect(await rows(queues, 24)).toContain("‹ │ PULL REQU… 50+ │ ›")
	})

	test("clicking a marker opens the nearest hidden tab on that side", async () => {
		expect((await render(queues, 0, 80, (row) => row.indexOf("›"))).selected).toEqual([5])
		expect((await render(queues, 7, 80, (row) => row.indexOf("‹"))).selected).toEqual([1])
	})
})

describe("workspace tab row in the app", () => {
	test("at 80 columns every custom queue tab is visible while it is open", async () => {
		const frames = await runAppProbe(
			{ customQueues: queues },
			["4", "tab", "tab", "tab", "tab"].map((keys, index) => ({ keys, screen: `HOME / ${queues[index]!.name}` })),
			80,
		)
		expect(frames.map((frame) => frame.active)).toEqual(["PULL REQUESTS", "Needs review", "Dependency upda…", "Bugs", "Documentation", "Stale"])
		const [tabRow, ...dividers] = [2, 1, 3].map((line) => frames.at(-1)!.screen.split("\n")[line]!)
		const separators = [...tabRow!].flatMap((char, column) => (char === "│" ? [column] : []))
		for (const divider of dividers) expect(separators.map((column) => divider[column])).not.toContain("─")
	}, 60_000)
})
