// What a page that waits for work in the background asks (the state transition of a screen that shows ImportProgress.qvue): the
// answer has the fields of the notification that says the same, so that a page whose message was lost learns the end from here.
// hemp: mr-boss:outline/ContactImport mr-boss:outline/TimeEntryImport mr-boss:outline/WorkItemImport
const COUNTS = ["createdCount", "updatedCount", "skippedCount", "failedCount"]
// An import that runs as a job, from its draft (the ImportDraft services, which answer the user's own only): ended once the draft
// no longer says running, with the counts of its result.
function ofImport(draft) {
    const result = draft?.result || {}
    const state = {finished: draft?.status !== "running", failed: draft?.status === "failed"}
    if (!state.finished || result.createdCount == null) return state
    for (const name of COUNTS) state[name] = Number(result[name] || 0)
    state.total = Number(result.rowCount || draft.rowCount || 0)
    state.done = COUNTS.reduce((sum, name) => sum + state[name], 0)
    return state
}
;({ofImport})
