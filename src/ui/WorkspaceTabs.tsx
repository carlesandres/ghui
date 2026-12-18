import { TextAttributes } from "@opentui/core"
import { Fragment, useState } from "react"
import { colors, mixHex, rowHoverBackground } from "./colors.js"
import { fitCell, TextLine } from "./primitives.js"
import { type WorkspaceTabLayout, workspaceTabMarkerWidth } from "../workspaceTabs.js"

const Separator = () => (
	<box width={1} height={1}>
		<text wrapMode="none" truncate fg={colors.separator}>
			│
		</text>
	</box>
)

// Stands in for the tabs out of view on one side; clicking it opens the nearest.
const HiddenTabsMarker = ({ text, onSelect }: { text: string; onSelect: () => void }) => (
	<box width={workspaceTabMarkerWidth} height={1} onMouseDown={onSelect}>
		<text wrapMode="none" truncate fg={colors.muted}>
			{` ${text} `}
		</text>
	</box>
)

export const WorkspaceTabs = ({ activeIndex, width, layout, onSelect }: { activeIndex: number; width: number; layout: WorkspaceTabLayout; onSelect: (index: number) => void }) => {
	const [hoveredKey, setHoveredKey] = useState<string | null>(null)
	const activeCountColor = mixHex(colors.separator, colors.accent, 0.45)
	const { cells, hiddenBefore, hiddenAfter, separatorColumns } = layout
	const filler = Math.max(0, width - (separatorColumns.at(-1) ?? -1) - 1 - (hiddenAfter ? workspaceTabMarkerWidth : 0))

	return (
		<box width={width} height={1} flexDirection="row">
			{hiddenBefore ? (
				<>
					<HiddenTabsMarker text="‹" onSelect={() => onSelect(cells[0]!.index - 1)} />
					<Separator />
				</>
			) : null}
			{cells.map((tab) => {
				const active = tab.index === activeIndex
				const hover = hoveredKey === tab.key ? { bg: rowHoverBackground() } : {}
				return (
					<Fragment key={tab.key}>
						<box
							width={tab.width}
							height={1}
							onMouseDown={() => onSelect(tab.index)}
							onMouseOver={() => setHoveredKey(tab.key)}
							onMouseOut={() => setHoveredKey((current) => (current === tab.key ? null : current))}
						>
							<text wrapMode="none" truncate>
								<span> </span>
								<span fg={active ? colors.accent : colors.muted} attributes={active ? TextAttributes.BOLD : 0} {...hover}>
									{tab.label}
								</span>
								{tab.count === undefined ? null : (
									<>
										<span {...hover}> </span>
										<span fg={active ? activeCountColor : colors.separator} {...hover}>
											{tab.count}
										</span>
									</>
								)}
								<span> </span>
							</text>
						</box>
						<Separator />
					</Fragment>
				)
			})}
			{hiddenAfter ? <HiddenTabsMarker text="›" onSelect={() => onSelect(cells.at(-1)!.index + 1)} /> : null}
			{filler > 0 ? <TextLine width={filler}>{fitCell("", filler)}</TextLine> : null}
		</box>
	)
}

export const IssuesPlaceholder = ({ width, height, repository }: { width: number; height: number; repository: string | null }) => {
	const rowWidth = Math.max(1, width - 2)
	const context = repository ? repository : "No repository selected"
	const fillerRows = Math.max(0, height - 8)

	return (
		<box width={width} height={height} flexDirection="column" paddingLeft={1} paddingRight={1}>
			<TextLine width={rowWidth}>
				<span fg={colors.accent} attributes={TextAttributes.BOLD}>
					ISSUES
				</span>
			</TextLine>
			<TextLine width={rowWidth}>
				<span fg={colors.muted}>Project </span>
				<span fg={colors.text}>{context}</span>
			</TextLine>
			<box height={1} />
			<TextLine width={rowWidth}>
				<span fg={colors.text}>Issue list/detail will live here.</span>
			</TextLine>
			<TextLine width={rowWidth}>
				<span fg={colors.muted}>This keeps the new workspace shell visible while PRs stay fully usable.</span>
			</TextLine>
			<box height={1} />
			<TextLine width={rowWidth}>
				<span fg={colors.count}>1</span>
				<span fg={colors.muted}> pull requests </span>
				<span fg={colors.count}>2</span>
				<span fg={colors.muted}> issues </span>
				<span fg={colors.count}>tab</span>
				<span fg={colors.muted}> switch surface</span>
			</TextLine>
			{Array.from({ length: fillerRows }, (_, index) => (
				<box key={index} height={1} />
			))}
		</box>
	)
}
