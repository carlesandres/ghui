import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runIsolatedProbe } from "./isolatedProbe.ts"

export interface AppFrame {
	readonly screen: string
	readonly header: string
	readonly tabs: string
	readonly active: string
}

// Space-separated `keys` are pressed back to back (e.g. "4 j" for a vim count):
// "tab", "shift+tab", "return", "escape", "down", "ctrl+p" or a printable key. The step is
// done once the given active tab and screen pattern are showing, or, when
// neither is given, once the screen changes. `nothingHappens` instead waits out
// the key sequence timeout, for keys that must have no effect.
export interface AppStep {
	readonly keys: string
	readonly active?: string
	readonly screen?: string
	readonly nothingHappens?: true
}

// Returns the frame after start-up followed by one frame per step.
export const runAppProbe = async (config: unknown, steps: readonly AppStep[], width = 120): Promise<readonly AppFrame[]> => {
	const configDir = await mkdtemp(join(tmpdir(), "ghui-app-probe-"))
	try {
		await writeFile(join(configDir, "config.json"), JSON.stringify(config))
		const stdout = await runIsolatedProbe(
			`
				import { probeApp } from "./test/appProbe.tsx"
				console.log(JSON.stringify(await probeApp(${JSON.stringify(steps)}, ${width})))
			`,
			{
				GHUI_CONFIG_DIR: configDir,
				GHUI_MOCK_PR_COUNT: "12",
				GHUI_MOCK_REPO_COUNT: "3",
				GHUI_MOCK_FIXTURE_PATH: join(configDir, "no-fixture.json"),
				GHUI_MOCK_WORKSPACE_PREFERENCES_PATH: "off",
			},
		)
		return JSON.parse(stdout.split("\n").at(-1)!) as AppFrame[]
	} finally {
		await rm(configDir, { recursive: true, force: true })
	}
}
