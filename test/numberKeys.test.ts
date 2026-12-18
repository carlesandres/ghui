import { describe, expect, test } from "bun:test"
import { type AppStep, runAppProbe } from "./runAppProbe.ts"

const probe = (steps: readonly AppStep[]) => runAppProbe({}, steps)

describe("number keys in the list", () => {
	test("a lone 1, 2 or 3 opens the tab at that position", async () => {
		const [, repos, pulls, issues] = await probe([
			{ keys: "1", active: "REPOS" },
			{ keys: "2", active: "PULL REQUESTS" },
			{ keys: "3", active: "ISSUES" },
		])
		expect(repos!.active).toBe("REPOS")
		expect(pulls!.active).toBe("PULL REQUESTS")
		expect(issues!.active).toBe("ISSUES")
	}, 60_000)

	test("a count starting with 1, 2 or 3 moves the selection without switching tabs", async () => {
		// The detail pane follows the selection, so a move changes the screen.
		const [, , counted, , counted3] = await probe([{ keys: "tab", active: "ISSUES" }, { keys: "2 j" }, { keys: "tab", active: "REPOS" }, { keys: "3 j" }])
		expect(counted!.active).toBe("ISSUES")
		expect(counted3!.active).toBe("REPOS")
	}, 60_000)

	test("a count in the workflow runs view moves the selection without switching tabs", async () => {
		const [, runs, counted] = await probe([
			{ keys: "a", screen: "▸.*CI" },
			{ keys: "1 j", screen: "▸.*Lint" },
		])
		expect(counted!.header).toBe(runs!.header)
	}, 60_000)
})

// Each popup opens on the ISSUES tab (or PULL REQUESTS for a review), so a digit
// that slipped through to the tab shortcuts would visibly change the active tab.
describe("digits typed into a text input", () => {
	test("reach the label popup's search box instead of switching tabs", async () => {
		const [, , , typed] = await probe([
			{ keys: "tab", active: "ISSUES" },
			{ keys: "l", screen: "Labels.*filter labels" },
			{ keys: "2", screen: "│ Labels │ 2 " },
		])
		expect(typed!.active).toBe("ISSUES")
	}, 60_000)

	test("reach the theme popup's search box instead of switching tabs", async () => {
		const [, , , , typed] = await probe([
			{ keys: "tab", active: "ISSUES" },
			{ keys: "t", screen: "Theme" },
			{ keys: "/", screen: "type to filter themes" },
			{ keys: "2", screen: "│ / 2 " },
		])
		expect(typed!.active).toBe("ISSUES")
	}, 60_000)

	test("reach the review text instead of switching tabs", async () => {
		const [, , , typed] = await probe([{ keys: "R" }, { keys: "return", screen: "Optional review summary\\.\\.\\." }, { keys: "1", screen: "│ 1 +│" }])
		expect(typed!.active).toBe("PULL REQUESTS")
		expect(typed!.screen).not.toContain("Optional review summary...")
	}, 60_000)
})
