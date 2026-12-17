import { RegistryProvider } from "@effect/atom-react"
import { TextAttributes } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { createRoot } from "@opentui/react"
import { act } from "react"

// Renders the whole app against the mock runtime and reports the header and
// tab rows after each step. Run through `runIsolatedProbe` so the mock env
// and the config directory (read once at import time) stay out of the shared
// test process.

// "tab", "shift+tab", "return", or printable keys; space-separated keys are
// pressed back to back within one step (e.g. "4 j" for a vim count).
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

export const probeCustomQueueTabs = async (steps: readonly Step[]) => {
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
	const rows = () => {
		const lines = setup.captureCharFrame().split("\n")
		// The active tab's label is the only bold text on the tab row.
		const active = setup
			.captureSpans()
			.lines[2]!.spans.filter((span) => (span.attributes & TextAttributes.BOLD) !== 0 && span.text.trim() !== "")
			.map((span) => span.text.trim())
			.join(" ")
		return { header: lines[0]!.trim(), tabs: lines[2]!.trim(), active }
	}
	const loaded = await settle(setup.renderOnce, () => rows().tabs.includes("PULL REQUESTS") && /PULL REQUESTS \d/.test(setup.captureCharFrame()), 10_000)
	if (!loaded) throw new Error(`App did not load:\n${setup.captureCharFrame()}`)
	const frames = [rows()]
	for (const step of steps) {
		const before = setup.captureCharFrame()
		act(() => {
			for (const key of step.key.split(" ")) {
				if (key === "tab") setup.mockInput.pressTab()
				else if (key === "shift+tab") setup.mockInput.pressTab({ shift: true })
				else if (key === "return") setup.mockInput.pressEnter()
				else setup.mockInput.pressKey(key)
			}
		})
		await settle(setup.renderOnce, () => setup.captureCharFrame() !== before && !setup.captureCharFrame().includes("Loading"), 1_000)
		frames.push(rows())
	}
	act(() => root.unmount())
	setup.renderer.destroy()
	return frames
}
