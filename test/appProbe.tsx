import { RegistryProvider } from "@effect/atom-react"
import { TextAttributes } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { createRoot } from "@opentui/react"
import { act } from "react"
import type { AppFrame, AppStep } from "./runAppProbe.ts"

// Renders the whole app against the mock runtime, presses each step's keys and
// reports the frame once the step's condition holds. Run through `runAppProbe`
// so the mock env and the config directory (read once at import time) stay out
// of the shared test process.

// A generous ceiling for a step's condition, not an expected duration.
const stepTimeoutMs = 5_000
// The keymap's sequence timeout: how long a lone digit waits for a motion.
const sequenceTimeoutMs = 500

export const probeApp = async (steps: readonly AppStep[], width: number): Promise<readonly AppFrame[]> => {
	// @ts-expect-error -- React's act environment flag is intentionally global.
	globalThis.IS_REACT_ACT_ENVIRONMENT = true
	const { App } = await import("../src/App.tsx")
	const setup = await createTestRenderer({ width, height: 24 })
	const root = createRoot(setup.renderer)
	act(() => {
		root.render(
			<RegistryProvider>
				<App />
			</RegistryProvider>,
		)
	})

	const frame = (): AppFrame => {
		const screen = setup.captureCharFrame()
		const lines = screen.split("\n")
		// The active tab's label is the only bold text on the tab row.
		const active = setup
			.captureSpans()
			.lines[2]!.spans.filter((span) => (span.attributes & TextAttributes.BOLD) !== 0 && span.text.trim() !== "")
			.map((span) => span.text.trim())
			.join(" ")
		return { screen, header: lines[0]!.trim().replace(/ {2,}/g, "  "), tabs: lines[2]!.trim(), active }
	}
	const waitFor = async (description: string, condition: () => boolean, timeoutMs: number): Promise<AppFrame> => {
		const deadline = Date.now() + timeoutMs
		while (Date.now() < deadline) {
			await act(async () => {
				await setup.renderOnce()
				await new Promise<void>((resolve) => setTimeout(resolve, 1))
			})
			if (condition() && !setup.captureCharFrame().includes("Loading")) return frame()
		}
		throw new Error(`Timed out waiting for ${description}:\n${setup.captureCharFrame()}`)
	}

	try {
		const frames = [await waitFor("the app to load", () => /PULL REQUESTS [1-9]/.test(setup.captureCharFrame()), 20_000)]
		for (const step of steps) {
			const before = setup.captureCharFrame()
			let sequenceTimedOut = false
			act(() => {
				for (const key of step.keys.split(" ")) {
					if (key === "tab") setup.mockInput.pressTab()
					else if (key === "shift+tab") setup.mockInput.pressTab({ shift: true })
					else if (key === "return") setup.mockInput.pressEnter()
					else if (key === "escape") setup.mockInput.pressEscape()
					else if (key === "down") setup.mockInput.pressArrow("down")
					else if (key === "ctrl+p") setup.mockInput.pressKey("p", { ctrl: true })
					else setup.mockInput.pressKey(key)
				}
				// Armed after the keymap's own timer with the same delay, so it fires
				// after it however slow the machine is.
				if (step.nothingHappens) setTimeout(() => (sequenceTimedOut = true), sequenceTimeoutMs)
			})
			const condition = () => {
				if (step.nothingHappens) return sequenceTimedOut
				const current = frame()
				if (step.active !== undefined && current.active !== step.active) return false
				if (step.screen !== undefined && !new RegExp(step.screen).test(current.screen)) return false
				return step.active !== undefined || step.screen !== undefined || current.screen !== before
			}
			frames.push(await waitFor(`step ${JSON.stringify(step)}`, condition, stepTimeoutMs))
		}
		return frames
	} finally {
		// Also on failure, or the live renderer would keep the process from exiting.
		act(() => root.unmount())
		setup.renderer.destroy()
	}
}
