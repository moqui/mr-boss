// The commits linked to work items (WorkEffortGitCommit), of the repositories the current user may view.
//
// Not inert: it reads the links with authorization off, and asks for the user's access to each repository. The caller checks the
// user's access to the work item.
const {find, unique} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const COMMIT = "mantle.work.effort.WorkEffortGitCommit"

// A function of a repository's id: the user's access to it (get#GitRepositoryAccess), or null when they may not view it. Each is
// asked for once.
function repositories() {
    const known = new Map()
    const ask = repositoryId => {
        ec.message.pushErrors()
        try {
            const access = ec.service.sync().name("org.moqui.git.GitServices.get#GitRepositoryAccess").parameters({repositoryId}).call()
            return !ec.message.hasError() && access?.canView ? access : null
        } catch (error) {
            return null
        } finally {
            ec.message.clearErrors()
            ec.message.popErrors()
        }
    }
    return repositoryId => {
        if (!known.has(repositoryId)) known.set(repositoryId, ask(repositoryId))
        return known.get(repositoryId)
    }
}
// Whether the project of the id uses code: its Code module is on, or a repository is linked to it.
function usesCode(projectId) {
    if (!projectId) return false
    const settings =
        ec.service.sync().name("mantle.work.ProjectServices.get#ProjectSettings").parameters({workEffortId: projectId}).call()
            ?.settings || {}
    return (
        String(settings.modules || "")
            .split(",")
            .map(key => key.trim())
            .includes("code") ||
        find("mantle.work.effort.WorkEffortGitRepository", {workEffortId: projectId})
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .count() > 0
    )
}
// The rows of the item's commits, newest first, at most limit and before a time when given. accessOf is one of repositories.
function commits(workEffortId, {before, limit, accessOf = repositories()}) {
    const linked = Array.from(find(COMMIT, {workEffortId}).selectField("repositoryId").distinct(true).list(), row => row.repositoryId)
    const viewable = unique(linked).filter(id => accessOf(id))
    if (!viewable.length) return []
    const query = find(COMMIT, {workEffortId}).condition("repositoryId", "in", viewable).orderBy("-commitDate,commitId").limit(limit)
    if (before != null) query.condition("commitDate", "less", before)
    return Array.from(query.list())
}

;({repositories, usesCode, commits})
