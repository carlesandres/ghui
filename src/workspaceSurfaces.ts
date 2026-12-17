export const repositoryWorkspaceSurfaces = ["pullRequests", "issues"] as const
export const userWorkspaceSurfaces = ["repos", "pullRequests", "issues"] as const
export const workspaceSurfaces = userWorkspaceSurfaces

export type WorkspaceSurface = (typeof workspaceSurfaces)[number]

export const workspaceSurfaceLabels: Record<WorkspaceSurface, string> = {
	repos: "REPOS",
	pullRequests: "PULL REQUESTS",
	issues: "ISSUES",
}
