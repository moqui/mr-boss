// What a page that waits for work in the background is told when it asks (the state transitions of the screens that show
// ImportProgress.qvue, service/ironstone/commons/Progress.js): the three imports from the user's own draft and the period close from
// its run. The duplicate scan's is in ContactsDuplicates; the page's side is the client spec ProgressAsync.
// Run: ./moq test mr-boss --spec BackgroundProgress
const state = (root, path, importId) => {
    const out = ec.screen
        .makeTest()
        .rootScreen("component://mr-boss/screen/" + root + ".xml")
        .render(path + "/state", {importId}, "get")
    const errors = Array.from(out.errorMessages || []).join(" | ")
    ec.message.clearErrors()
    return errors ? {errors} : JSON.parse(out.output)
}
function sys(run) {
    const disabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!disabled) ec.artifactExecution.enableAuthz()
    }
}
function as(username, run) {
    login(username)
    try {
        return run()
    } finally {
        login("john.doe")
    }
}

feature("an import says running, then done with its counts or failed, to its own user only", {
    where: [
        {folder: "ContactImport", root: "Commons", path: "Contacts/ImportProgress"},
        {folder: "WorkItemImport", root: "Projects", path: "WorkItems/ImportProgress"},
        {folder: "TimeImport", root: "Projects", path: "Time/ImportProgress"}
    ],
    when({folder, root, path}) {
        const importId = "SPEC-PROGRESS"
        const draft = as("john.doe", () =>
            ec.resource.getLocationReference(`dbresource://ironstone/${folder}/${ec.user.userId}/${importId}/draft.json`)
        )
        const asked = fields => {
            sys(() => draft.putText(JSON.stringify({rowCount: 3, ...fields})))
            return state(root, path, importId)
        }
        try {
            const running = asked({status: "running"})
            const other = as("joe.developer", () => state(root, path, importId))
            return {
                running,
                other,
                done: asked({
                    status: "done",
                    result: {createdCount: 1, updatedCount: 1, skippedCount: 0, failedCount: 1, rowCount: 3}
                }),
                failed: asked({status: "failed", error: "The file is gone"})
            }
        } finally {
            sys(() => draft.delete())
        }
    },
    then({running, other, done, failed}) {
        running == {finished: false, failed: false}
        // nothing of it: as for an import that is not there
        other == {finished: true, failed: false}
        done ==
            {finished: true, failed: false, createdCount: 1, updatedCount: 1, skippedCount: 0, failedCount: 1, total: 3, done: 3}
        failed == {finished: true, failed: true}
    }
})

feature("a period close says running, then failed when it ended without closing the period, to who may read the period", {
    when() {
        const disabled = ec.artifactExecution.disableAuthz()
        const run = {accountingCloseRunId: "SPEC_PROGRESS"}
        const RUN = "mantle.ledger.transaction.AccountingCloseRun"
        const asked = username =>
            as(username, () => {
                ec.artifactExecution.enableAuthz()
                try {
                    return state("Accounting", "PeriodClose/CloseProgress", run.accountingCloseRunId)
                } finally {
                    ec.artifactExecution.disableAuthz()
                }
            })
        try {
            call("create#" + RUN, {
                ...run,
                organizationPartyId: "BOSS_ACCT_ORG",
                timePeriodId: "BOSS_ACCT_CLOSE_PERIOD",
                statusId: "CrnRequested",
                closedDate: ec.user.nowTimestamp
            })
            const running = asked("finance.approve")
            call("update#" + RUN, {...run, statusId: "CrnFailed"})
            return {running, failed: asked("finance.approve"), reader: asked("finance.read")}
        } finally {
            call("delete#" + RUN, run)
            if (!disabled) ec.artifactExecution.enableAuthz()
        }
    },
    then({running, failed, reader}) {
        running == {finished: false, failed: false}
        failed == {finished: true, failed: true}
        reader.errors.includes("not authorized")
    }
})
