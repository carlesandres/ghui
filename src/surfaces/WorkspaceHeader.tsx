import { TextAttributes } from "@opentui/core"
import { colors, rowHoverBackground } from "../ui/colors.js"
import { fitCell, TextLine } from "../ui/primitives.js"

export interface WorkspaceHeaderProps {
	readonly selectedRepository: string | null
	// Name of the open custom queue tab, shown as the last crumb.
	readonly customQueueName: string | null
	readonly homeCrumb: string
	readonly breadcrumbSeparatorText: string
	readonly headerLeftWidth: number
	readonly headerRepoWidth: number
	readonly headerQueueWidth: number
	readonly homeCrumbHovered: boolean
	readonly setHomeCrumbHovered: (hovered: boolean) => void
	readonly goUpWorkspaceScope: () => void
}

const Separator = ({ text }: { text: string }) => (
	<TextLine width={text.length}>
		<span fg={colors.separator} attributes={TextAttributes.BOLD}>
			{text}
		</span>
	</TextLine>
)

export const WorkspaceHeader = ({
	selectedRepository,
	customQueueName,
	homeCrumb,
	breadcrumbSeparatorText,
	headerLeftWidth,
	headerRepoWidth,
	headerQueueWidth,
	homeCrumbHovered,
	setHomeCrumbHovered,
	goUpWorkspaceScope,
}: WorkspaceHeaderProps) => {
	if (!selectedRepository && customQueueName === null) {
		return (
			<TextLine width={headerLeftWidth}>
				<span fg={colors.text} attributes={TextAttributes.BOLD}>
					{fitCell(homeCrumb, headerLeftWidth)}
				</span>
			</TextLine>
		)
	}
	// HOME only leads somewhere (up out of the repository) when one is selected.
	const homeCrumbBg = selectedRepository && homeCrumbHovered ? rowHoverBackground() : undefined
	const homeMouse = selectedRepository
		? { onMouseDown: () => goUpWorkspaceScope(), onMouseOver: () => setHomeCrumbHovered(true), onMouseOut: () => setHomeCrumbHovered(false) }
		: {}
	return (
		<>
			<box width={homeCrumb.length} height={1} {...homeMouse}>
				<text wrapMode="none" truncate fg={colors.muted} {...(homeCrumbBg === undefined ? {} : { bg: homeCrumbBg })} attributes={TextAttributes.BOLD}>
					{homeCrumb}
				</text>
			</box>
			{selectedRepository ? (
				<>
					<Separator text={breadcrumbSeparatorText} />
					<TextLine width={headerRepoWidth}>
						<span fg={customQueueName === null ? colors.text : colors.muted} attributes={TextAttributes.BOLD}>
							{headerRepoWidth > 0 ? fitCell(selectedRepository, headerRepoWidth) : ""}
						</span>
					</TextLine>
				</>
			) : null}
			{customQueueName === null ? null : (
				<>
					<Separator text={breadcrumbSeparatorText} />
					<TextLine width={headerQueueWidth}>
						<span fg={colors.text} attributes={TextAttributes.BOLD}>
							{headerQueueWidth > 0 ? fitCell(customQueueName, headerQueueWidth) : ""}
						</span>
					</TextLine>
				</>
			)}
		</>
	)
}
