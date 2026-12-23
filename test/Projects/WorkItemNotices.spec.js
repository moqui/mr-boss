// The one notice of a change of several of Projects' work items (WorkItemServices.xml bulk#WorkItems, PlanningServices.xml;
// Mantle's WorkNotices.js and WorkClosing.js together; design-projects.md §5 Notices of changes): items put into a release and
// taken out of it, and items completed with their duplicates. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemNotices
const { post, sys, asNobody, one, all, keep, itemOfNobody } = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")

spec({
    setupSpec() { login("john.doe") },
})

feature("work items put into a release together, and the unfinished ones taken out of it, tell who is on them of each change once", {
    when() {
        const planning = "ironstone.projects.PlanningServices."
        const items = ["one", "two"].map((name) => itemOfNobody("BOSS_TEST Planned " + name))
        const { workEffortId: releaseId } = sys(() => call("mantle.work.ProjectServices.create#Release", { rootWorkEffortId: "IRON", workEffortName: "BOSS_TEST 9.9" }))
        const added = sys(() => call(planning + "set#PlanItemItems", { workEffortId: releaseId, workEffortIds: items }))
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const moved = sys(() => call(planning + "move#UnfinishedItems", { workEffortId: releaseId }))
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const notices = all("moqui.security.user.NotificationMessageByUser", { topic: "WorkItemChanged", userId: "ORG_ZIZI_BD" }).map((row) => JSON.parse(row.messageJson))
            .filter((row) => JSON.stringify(row).includes(items[0])).map((row) => Array.from(row.itemList || [], (item) => item.workEffortId).sort())
        sys(() => items.concat(releaseId).forEach((workEffortId) => call("update#mantle.work.effort.WorkEffort", { workEffortId, statusId: "WeCancelled" })))
        return { added, moved, notices, items: items.sort() }
    },
    allowMessageErrors: true,
    then({ added, moved, notices, items }) {
        added.doneCount == 2
        moved.movedCount == 2
        notices == [items, items]
    },
})

feature("a bulk completion of items that duplicate each other completes the duplicate no one chose too, and tells who is on them once", {
    when() {
        const twins = ["one", "two", "three"].map((name) => itemOfNobody("BOSS_TEST Twin " + name, { statusFlowId: "Default" }))
        asNobody(() => [[0, 1], [1, 0], [2, 0]].forEach(([from, to]) => call("create#mantle.work.effort.WorkEffortAssoc", { workEffortId: twins[from],
            toWorkEffortId: twins[to], workEffortAssocTypeEnumId: "WeatDuplicates" })))
        const completed = post("WorkItems/List/bulkAction", { bulk: "status", selectedIds: twins.slice(0, 2).join(), value: "WeComplete", keep: keep() })
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const notices = all("moqui.security.user.NotificationMessageByUser", { topic: "WorkItemChanged", userId: "ORG_ZIZI_BD" }).map((row) => JSON.parse(row.messageJson))
            .filter((row) => row.authorName === "John Doe" && JSON.stringify(row).includes("BOSS_TEST Twin")).map((row) => row.itemCount)
        return { completed, notices, statuses: twins.map((id) => one("mantle.work.effort.WorkEffort", { workEffortId: id }).statusId) }
    },
    allowMessageErrors: true,
    then({ completed, notices, statuses }) {
        completed.errors == ""
        statuses == ["WeComplete", "WeComplete", "WeComplete"]
        notices == [3]
    },
})
