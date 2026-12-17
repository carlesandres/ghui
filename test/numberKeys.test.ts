import { describe, expect, test } from "bun:test"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runIsolatedProbe } from "./isolatedProbe.ts"

type Frame = { readonly screen: string; readonly header: string; readonly active: string }

const probe = async (keys: readonly string[]): Promise<readonly Frame[]> => {
	const configDir = await mkdtemp(join(tmpdir(), "ghui-number-keys-"))
	try {
		await writeFile(join(configDir, "config.json"), "{}")
		const stdout = await runIsolatedProbe(
			`
				import { probeNumberKeys } from "./test/numberKeysProbe.tsx"
				console.log(JSON.stringify(await probeNumberKeys(${JSON.stringify(keys.map((key) => ({ key })))})))
			`,
			{
				GHUI_CONFIG_DIR: configDir,
				GHUI_MOCK_PR_COUNT: "12",
				GHUI_MOCK_REPO_COUNT: "3",
				GHUI_MOCK_FIXTURE_PATH: join(configDir, "no-fixture.json"),
				GHUI_MOCK_WORKSPACE_PREFERENCES_PATH: "off",
			},
		)
		return JSON.parse(stdout.split("\n").at(-1)!) as Frame[]
	} finally {
		await rm(configDir, { recursive: true, force: true })
	}
}

const lineWith = (screen: string, text: string) => screen.split("\n").find((line) => line.includes(text)) ?? ""

describe("number keys in the list", () => {
	test("a lone 1, 2 or 3 opens the tab at that position", async () => {
		const [, repos, pulls, issues] = await probe(["1", "2", "3"])
		expect(repos!.active).toBe("REPOS")
		expect(pulls!.active).toBe("PULL REQUESTS")
		expect(issues!.active).toBe("ISSUES")
	}, 60_000)

	test("a count starting with 1, 2 or 3 moves the selection without switching tabs", async () => {
		// The detail pane follows the selection, so a move changes the screen.
		const [, issues, counted, pulls, counted3] = await probe(["tab", "2 j", "tab", "3 j"])
		expect(issues!.active).toBe("ISSUES")
		expect(counted!.active).toBe("ISSUES")
		expect(counted!.screen).not.toBe(issues!.screen)
		expect(pulls!.active).toBe("REPOS")
		expect(counted3!.active).toBe("REPOS")
		expect(counted3!.screen).not.toBe(pulls!.screen)
	}, 60_000)

	test("a count in the workflow runs view moves the selection without switching tabs", async () => {
		const [, runs, counted] = await probe(["a", "1 j"])
		expect(lineWith(runs!.screen, "▸")).toContain("CI")
		expect(counted!.header).toBe(runs!.header)
		expect(lineWith(counted!.screen, "▸")).toContain("Lint")
	}, 60_000)
})

// Each popup opens on the ISSUES tab (or PULL REQUESTS for a review), so a digit
// that slipped through to the tab shortcuts would visibly change the active tab.
describe("digits typed into a text input", () => {
	test("reach the label popup's search box instead of switching tabs", async () => {
		const [, , open, typed] = await probe(["tab", "l", "2"])
		expect(lineWith(open!.screen, "Labels")).toContain("filter labels")
		expect(typed!.active).toBe("ISSUES")
		expect(lineWith(typed!.screen, "Labels")).toMatch(/│ Labels │ 2 /)
	}, 60_000)

	test("reach the theme popup's search box instead of switching tabs", async () => {
		const [, , , searching, typed] = await probe(["tab", "t", "/", "2"])
		expect(searching!.screen).toContain("type to filter themes")
		expect(typed!.active).toBe("ISSUES")
		expect(typed!.screen).toMatch(/│ \/ 2 /)
	}, 60_000)

	test("reach the review text instead of switching tabs", async () => {
		const [, , editing, typed] = await probe(["R", "return", "1"])
		expect(editing!.screen).toContain("Optional review summary...")
		expect(typed!.active).toBe("PULL REQUESTS")
		expect(typed!.screen).not.toContain("Optional review summary...")
		expect(typed!.screen).toMatch(/│ 1 +│/)
	}, 60_000)
})
