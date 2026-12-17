import { RegistryProvider } from "@effect/atom-react"
import { TextAttributes } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { createRoot } from "@opentui/react"
import { act } from "react"

// Renders the whole app against the mock runtime and reports the screen and
// the active tab after each step. Run through `runIsolatedProbe` so the mock
// env and the config directory (read once at import time) stay out of the
// shared test process.

// "tab", "return", or printable keys (an upper-case letter is that key with
// shift); space-separated keys are pressed back to back within one step
// (e.g. "2 j" for a vim count).
type Step = { readonly key: string }

// Waits by time rather than by render count: a lone digit only fires once the
// keymap's sequence timeout (500ms) has passed.
const settle = async (renderOnce: () => Promise<void>, predicate: () => boolean, timeoutMs: number) => {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		await act(async () => {
			await renderOnce()
			await new Promise<void>((resolve) => setTimeout(resolve, 1))
		})
		if (predicate()) return true
	}
	return false
}

export const probeNumberKeys = async (steps: readonly Step[]) => {
	// @ts-expect-error -- React's act environment flag is intentionally global.
	globalThis.IS_REACT_ACT_ENVIRONMENT = true
	const { App } = await import("../src/App.tsx")
	const setup = await createTestRenderer({ width: 120, height: 24 })
	const root = createRoot(setup.renderer)
	act(() => {
		root.render(
			<RegistryProvider>
				<App />
			</RegistryProvider>,
		)
	})
	const frame = () => {
		const screen = setup.captureCharFrame()
		// The active tab's label is the only bold text on the tab row.
		const active = setup
			.captureSpans()
			.lines[2]!.spans.filter((span) => (span.attributes & TextAttributes.BOLD) !== 0 && span.text.trim() !== "")
			.map((span) => span.text.trim())
			.join(" ")
		return { screen, header: screen.split("\n")[0]!.trim(), active }
	}
	const loaded = await settle(setup.renderOnce, () => /PULL REQUESTS \d/.test(setup.captureCharFrame()), 10_000)
	if (!loaded) throw new Error(`App did not load:\n${setup.captureCharFrame()}`)
	const frames = [frame()]
	for (const step of steps) {
		const before = setup.captureCharFrame()
		act(() => {
			for (const key of step.key.split(" ")) {
				if (key === "tab") setup.mockInput.pressTab()
				else if (key === "return") setup.mockInput.pressEnter()
				else setup.mockInput.pressKey(key)
			}
		})
		await settle(setup.renderOnce, () => setup.captureCharFrame() !== before && !setup.captureCharFrame().includes("Loading"), 1_000)
		frames.push(frame())
	}
	act(() => root.unmount())
	setup.renderer.destroy()
	return frames
}
