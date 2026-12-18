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
