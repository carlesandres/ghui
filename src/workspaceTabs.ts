import type { PullRequestView } from "./pullRequestViews.js"
import type { CustomQueueConfig } from "./themeStore.js"
import { workspaceSurfaceLabels, type WorkspaceSurface } from "./workspaceSurfaces.js"

// The tab row: the built-in surfaces first, then one tab per configured
// custom queue. A custom queue tab is the pull request surface showing that
// queue's view, so it needs no surface of its own; the PULL REQUESTS tab is
// active only while the pull request surface shows a built-in view.
export type WorkspaceTab =
	| { readonly _tag: "Surface"; readonly surface: WorkspaceSurface }
	| { readonly _tag: "CustomQueue"; readonly position: number; readonly name: string; readonly query: string }

export const workspaceTabsFor = (surfaces: readonly WorkspaceSurface[], customQueues: readonly CustomQueueConfig[] = []): readonly WorkspaceTab[] => [
	...surfaces.map((surface) => ({ _tag: "Surface" as const, surface })),
	...customQueues.map(({ name, query }, position) => ({ _tag: "CustomQueue" as const, position, name, query })),
]

// Surface tabs keep their surface name as key, so counts and React keys for
// the built-in tabs are unchanged. Custom tabs are keyed by position because
// names and queries may repeat.
export const workspaceTabKey = (tab: WorkspaceTab, index: number): string => (tab._tag === "Surface" ? tab.surface : `custom:${index}`)

export const workspaceTabLabel = (tab: WorkspaceTab): string => (tab._tag === "Surface" ? workspaceSurfaceLabels[tab.surface] : tab.name)

export const activeWorkspaceTabIndex = (tabs: readonly WorkspaceTab[], surface: WorkspaceSurface, view: PullRequestView): number => {
	if (surface === "pullRequests" && view._tag === "CustomQueue") {
		const index = tabs.findIndex((tab) => tab._tag === "CustomQueue" && tab.position === view.position)
		if (index >= 0) return index
	}
	return tabs.findIndex((tab) => tab._tag === "Surface" && tab.surface === surface)
}

export const nextWorkspaceTabIndex = (activeIndex: number, delta: 1 | -1, tabCount: number): number => {
	if (tabCount === 0) return 0
	const index = Math.max(0, activeIndex)
	return (index + delta + tabCount) % tabCount
}

// Keyed by `workspaceTabKey`: the surface name for built-in tabs.
export type WorkspaceTabCounts = Readonly<Record<string, number | string>>

export interface WorkspaceTabCell {
	readonly index: number
	readonly key: string
	readonly label: string
	readonly count: number | string | undefined
	readonly width: number
}

// What the tab row shows: a run of tabs, with a marker on each side that has
// tabs out of view. Every cell and marker except a right marker is followed by
// a one-column separator; `separatorColumns` are where those land, for the
// junctions in the dividers above and below the row.
export interface WorkspaceTabLayout {
	readonly cells: readonly WorkspaceTabCell[]
	readonly hiddenBefore: boolean
	readonly hiddenAfter: boolean
	readonly separatorColumns: readonly number[]
}

export const workspaceTabMarkerWidth = 3
const maxCustomLabelWidth = 16

const shorten = (label: string, width: number) => (label.length > width ? `${label.slice(0, Math.max(0, width - 1)).trimEnd()}…` : label)

// Full labels when they all fit; otherwise long custom names are shortened;
// if that is still too wide, the row scrolls just far enough to show the
// active tab.
export const layoutWorkspaceTabs = ({
	tabs,
	counts,
	activeIndex,
	width,
}: {
	readonly tabs: readonly WorkspaceTab[]
	readonly counts: WorkspaceTabCounts
	readonly activeIndex: number
	readonly width: number
}): WorkspaceTabLayout => {
	const cell = (index: number, maxLabelWidth: number): WorkspaceTabCell => {
		const tab = tabs[index]!
		const key = workspaceTabKey(tab, index)
		const count = counts[key]
		const label = shorten(workspaceTabLabel(tab), maxLabelWidth)
		return { index, key, label, count, width: label.length + 2 + (count === undefined ? 0 : `${count}`.length + 1) }
	}
	const layout = (cells: readonly WorkspaceTabCell[]): WorkspaceTabLayout => {
		const hiddenBefore = cells.length > 0 && cells[0]!.index > 0
		const separatorColumns: number[] = []
		let column = 0
		for (const cellWidth of [...(hiddenBefore ? [workspaceTabMarkerWidth] : []), ...cells.map((entry) => entry.width)]) {
			column += cellWidth
			separatorColumns.push(column)
			column += 1
		}
		return { cells, hiddenBefore, hiddenAfter: cells.length > 0 && cells.at(-1)!.index < tabs.length - 1, separatorColumns }
	}
	const fits = ({ separatorColumns, hiddenAfter }: WorkspaceTabLayout) => (separatorColumns.at(-1) ?? -1) + 1 + (hiddenAfter ? workspaceTabMarkerWidth : 0) <= width

	const full = layout(tabs.map((_, index) => cell(index, Number.POSITIVE_INFINITY)))
	if (fits(full)) return full

	const cells = tabs.map((tab, index) => cell(index, tab._tag === "CustomQueue" ? maxCustomLabelWidth : Number.POSITIVE_INFINITY))
	const active = Math.min(Math.max(0, activeIndex), tabs.length - 1)
	for (let start = 0; start <= active; start++) {
		for (let end = tabs.length; end > active; end--) {
			const candidate = layout(cells.slice(start, end))
			if (fits(candidate)) return candidate
		}
	}
	// Not even the active tab fits on its own: shorten it to what is left.
	const alone = layout([cells[active]!])
	const overflow = alone.separatorColumns.at(-1)! + 1 + (alone.hiddenAfter ? workspaceTabMarkerWidth : 0) - width
	return layout([cell(active, Math.max(1, cells[active]!.label.length - overflow))])
}
