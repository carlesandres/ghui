import { expect, test } from "bun:test"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { mockPullRequestTitle } from "../src/services/mockData.js"

const START_TIMEOUT_MS = 30_000
const EXIT_TIMEOUT_MS = 15_000
const CLEANUP_TIMEOUT_MS = 5_000

// TuiStory documents no way to read the exit code, so a shell records it. The inner
// shell becomes the app, which gives the cleanup a process id to stop. It also records
// whether it got a terminal: TuiStory's PTY library falls back to pipes if a PTY cannot open.
const APP_COMMAND = `sh -c 'echo $$ > "$SMOKE_DIR/pid"; [ -t 0 ] && [ -t 1 ]; echo $? > "$SMOKE_DIR/tty"; exec "$SMOKE_BUN" src/index.tsx'; echo $? > "$SMOKE_DIR/exit"`

const canOpenPty = (() => {
	try {
		new Bun.Terminal({}).close()
		return true
	} catch {
		return false
	}
})()

// Finds the package without loading it.
const hasTuiStory = (() => {
	try {
		Bun.resolveSync("tuistory", import.meta.dir)
		return true
	} catch {
		return false
	}
})()

// CI never skips: there, a missing PTY or package must fail the test.
const skipReason = process.env.CI ? null : !canOpenPty ? "this machine cannot open a PTY" : !hasTuiStory ? "tuistory is not installed (run bun install)" : null
if (skipReason) console.warn(`Skipping the real terminal test: ${skipReason}.`)

const waitUntil = async (condition: () => boolean | Promise<boolean>, timeoutMs: number) => {
	const deadline = Date.now() + timeoutMs
	while (!(await condition())) {
		if (Date.now() >= deadline) return false
		await Bun.sleep(25)
	}
	return true
}

/** A number the shell wrote, or null while the line is missing or incomplete. */
const readNumber = async (path: string) => {
	const text = await readFile(path, "utf8").catch(() => "")
	return text.endsWith("\n") ? Number(text) : null
}

const stopAppIfRunning = async (directory: string) => {
	const pid = await readNumber(join(directory, "pid"))
	if (pid === null || (await readNumber(join(directory, "exit"))) !== null) return
	const isRunning = () => {
		try {
			return process.kill(pid, 0)
		} catch {
			return false
		}
	}
	if (!isRunning()) return
	process.kill(pid, "SIGKILL")
	await waitUntil(() => !isRunning(), CLEANUP_TIMEOUT_MS)
}

/** Every switch of a terminal mode in order: "h" turns it on, "l" turns it off. */
const modeSwitches = (raw: string, mode: number) => Array.from(raw.matchAll(new RegExp(`\\x1b\\[\\?${mode}([hl])`, "g")), (match) => match[1])

test.skipIf(skipReason !== null)(
	"starts in a real terminal, lists pull requests and restores the terminal on quit",
	async () => {
		// Loaded here so this file still loads, and can skip, where TuiStory is not installed.
		const { launchTerminal } = await import("tuistory")
		const directory = await mkdtemp(join(tmpdir(), "ghui-pty-smoke-"))
		let session: Awaited<ReturnType<typeof launchTerminal>> | undefined
		try {
			const running = await launchTerminal({
				command: "sh",
				args: ["-c", APP_COMMAND],
				cols: 120,
				rows: 36,
				cwd: join(import.meta.dir, ".."),
				env: {
					SMOKE_BUN: process.execPath,
					SMOKE_DIR: directory,
					GHUI_CONFIG_DIR: join(directory, "config"),
					GHUI_MOCK_PR_COUNT: "3",
					GHUI_MOCK_REPO_COUNT: "1",
					GHUI_MOCK_FIXTURE_PATH: join(directory, "no-fixture.json"),
					GHUI_MOCK_WORKSPACE_PREFERENCES_PATH: "off",
					// Off even if the developer's shell sets them: the app would empty their debug log or send traces.
					GHUI_DEBUG_LOG: "",
					GHUI_DEBUG_THEME_RELOAD_LOG: "",
					GHUI_OTLP_ENDPOINT: "",
					GHUI_MOTEL_PORT: "",
				},
			})
			session = running
			await running.waitForText(mockPullRequestTitle(0), { timeout: START_TIMEOUT_MS })
			expect(await readNumber(join(directory, "tty"))).toBe(0)
			await running.type("q")

			const exitFile = join(directory, "exit")
			await waitUntil(async () => (await readNumber(exitFile)) !== null, EXIT_TIMEOUT_MS)
			expect(await readNumber(exitFile)).toBe(0)

			// The last bytes can reach TuiStory just after the app has exited.
			const switches = () => [1049, 1004].map((mode) => modeSwitches(running.getRawOutput(), mode))
			await waitUntil(() => switches().every((states) => states.at(-1) === "l"), CLEANUP_TIMEOUT_MS)
			const [alternateScreen, focusReporting] = switches()
			expect([alternateScreen?.at(0), alternateScreen?.at(-1)]).toEqual(["h", "l"])
			expect([focusReporting?.at(0), focusReporting?.at(-1)]).toEqual(["h", "l"])
		} finally {
			await stopAppIfRunning(directory)
			session?.close()
			await rm(directory, { recursive: true, force: true })
		}
	},
	START_TIMEOUT_MS + EXIT_TIMEOUT_MS + 3 * CLEANUP_TIMEOUT_MS,
)
