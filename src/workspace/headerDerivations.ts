import { fitCell } from "../ui/primitives.js"

export interface HeaderDerivations {
	readonly headerRight: string
	readonly headerLeftWidth: number
	readonly footerNotice: string | null
	readonly homeCrumb: string
	readonly breadcrumbSeparator: string
	readonly breadcrumbSeparatorText: string
	readonly headerRepoWidth: number
	readonly headerQueueWidth: number
}

/**
 * Pure header/footer text math:
 *   - `@username` chip on the right,
 *   - the truncated notice string (or null),
 *   - the breadcrumb separator + repo and custom queue slot widths used by
 *     `WorkspaceHeader` (HOME / owner/repo / queue name).
 */
export const computeHeaderDerivations = (input: {
	readonly username: string | null
	readonly notice: string | null
	readonly headerFooterWidth: number
	readonly selectedRepository: string | null
	readonly customQueueName?: string | null
}): HeaderDerivations => {
	const { username, notice, headerFooterWidth, selectedRepository, customQueueName = null } = input
	const headerRight = username ? `@${username}` : ""
	const headerLeftWidth = Math.max(0, headerFooterWidth - headerRight.length)
	const footerNotice = notice ? fitCell(notice, headerFooterWidth) : null
	const homeCrumb = "HOME"
	const breadcrumbSeparator = "/"
	const breadcrumbSeparatorText = ` ${breadcrumbSeparator} `
	const crumbsWidth = Math.max(0, headerLeftWidth - homeCrumb.length - breadcrumbSeparatorText.length)
	// With a custom queue open the repository keeps its natural width and the
	// queue name takes the rest; otherwise the last crumb takes it all.
	const headerRepoWidth = !selectedRepository
		? 0
		: customQueueName === null
			? crumbsWidth
			: Math.min(selectedRepository.length, Math.max(0, crumbsWidth - breadcrumbSeparatorText.length))
	const headerQueueWidth = customQueueName === null ? 0 : selectedRepository ? Math.max(0, crumbsWidth - headerRepoWidth - breadcrumbSeparatorText.length) : crumbsWidth
	return { headerRight, headerLeftWidth, footerNotice, homeCrumb, breadcrumbSeparator, breadcrumbSeparatorText, headerRepoWidth, headerQueueWidth }
}

/**
 * Binary search over the sorted `groupStarts` index list. Used to map
 * a selection index back to its PR group so j/k can hop to the next
 * group's first row.
 */
export const groupIndexAt = (groupStarts: readonly number[], current: number): number => {
	if (groupStarts.length === 0) return 0
	let low = 0
	let high = groupStarts.length - 1
	while (low < high) {
		const mid = (low + high + 1) >>> 1
		if (groupStarts[mid]! <= current) low = mid
		else high = mid - 1
	}
	return low
}
