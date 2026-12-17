import { RegistryProvider } from "@effect/atom-react"
import { TextAttributes } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { createRoot } from "@opentui/react"
import { act } from "react"

// Renders the whole app against the mock runtime and reports the header and
// tab rows after each step. Run through `runIsolatedProbe` so the mock env
// and the config directory (read once at import time) stay out of the shared
// test process.

// "tab", "shift+tab", "return", or a printable key.
type Step = { readonly key: string }

const settle = async (renderOnce: () => Promise<void>, predicate: () => boolean, attempts = 120) => {
	for (let i = 0; i < attempts; i++) {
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
	const loaded = await settle(setup.renderOnce, () => rows().tabs.includes("PULL REQUESTS") && /PULL REQUESTS \d/.test(setup.captureCharFrame()))
	if (!loaded) throw new Error(`App did not load:\n${setup.captureCharFrame()}`)
	const frames = [rows()]
	for (const step of steps) {
		const before = setup.captureCharFrame()
		act(() => {
			if (step.key === "tab") setup.mockInput.pressTab()
			else if (step.key === "shift+tab") setup.mockInput.pressTab({ shift: true })
			else if (step.key === "return") setup.mockInput.pressEnter()
			else setup.mockInput.pressKey(step.key)
		})
		await settle(setup.renderOnce, () => setup.captureCharFrame() !== before && !setup.captureCharFrame().includes("Loading"), 40)
		frames.push(rows())
	}
	act(() => root.unmount())
	setup.renderer.destroy()
	return frames
}
