// The one notice of a change of several of Projects' work items (WorkItemServices.xml bulk#WorkItems, PlanningServices.xml;
// Mantle's WorkNotices.js and WorkClosing.js together; design-projects.md §5 Notices of changes): items put into a release and
// taken out of it, and items completed with their duplicates; and of one save with its note. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemNotices
const { projectsRoot, post, sys, asNobody, one, all, keep, itemOfNobody } = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")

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

// Joe and Bob follow all of the item, then Joe its notes alone; Bob may read private notes, Joe may not
feature("a save with a note tells each reader once: of the changes with the note they may read, and of a note alone who follows only notes", {
    when() {
        const item = itemOfNobody("BOSS_TEST Noted", { assignToPartyId: null })
        const record = { recordEntityName: "mantle.work.effort.WorkEffort", recordId: item }
        const manager = { userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_BD", fromDate: "0" }
        const topics = ["WorkItemChanged", "RecordFollow", "RecordFollowHidden", "ChatterMention"]
        sys(() => {
            call("create#moqui.security.UserGroupMember", manager)
        })
        const follow = (userId, kinds) => sys(() => call("mantle.party.CommunicationServices.follow#Record", { ...record, userId, kinds }))
        follow("ORG_ZIZI_BD")
        follow("ORG_ZIZI_JD")
        const seen = new Set()
        const told = (parameters) => {
            ec.artifactExecution.push(projectsRoot, "AT_XML_SCREEN", "AUTHZA_VIEW", false)
            try { sys(() => call("ironstone.projects.WorkItemServices.update#WorkItem", { workEffortId: item, ...parameters })) }
            finally { ec.artifactExecution.pop() }
            assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
            return topics.flatMap((topic) => all("moqui.security.user.NotificationMessageByUser", { topic }).map((row) => ({ topic, row, message: JSON.parse(row.messageJson) })))
                .filter(({ row, message }) => message.recordId === item && !seen.has(row.notificationMessageId + row.userId) && seen.add(row.notificationMessageId + row.userId))
                .map(({ topic, row, message }) => [one("moqui.security.UserAccount", { userId: row.userId }).username, topic, message.summary].join(" | ")).sort()
        }
        const both = told({ values: { priority: "2" }, note: "<p>BOSS_TEST <b>why</b></p>" })
        const kept = told({ values: { priority: "3" }, note: "<p>BOSS_TEST secret</p>", notePrivate: true })
        const alone = told({ note: "<p>BOSS_TEST alone</p>" })
        follow("ORG_ZIZI_JD", "notes")
        const apart = told({ values: { priority: "4" }, note: "<p>BOSS_TEST apart</p>" })
        sys(() => {
            ec.entity.find("moqui.security.UserGroupMember").condition(manager).deleteAll()
            call("update#mantle.work.effort.WorkEffort", { workEffortId: item, statusId: "WeCancelled" })
        })
        return { both, kept, alone, apart }
    },
    allowMessageErrors: true,
    then({ both, kept, alone, apart }) {
        both == ["bob.developer | WorkItemChanged | Priority: 5 → 2; Note: BOSS_TEST why", "joe.developer | WorkItemChanged | Priority: 5 → 2; Note: BOSS_TEST why"]
        kept == ["bob.developer | WorkItemChanged | Priority: 2 → 3; Note: BOSS_TEST secret", "joe.developer | WorkItemChanged | Priority: 2 → 3"]
        alone == ["bob.developer | RecordFollow | BOSS_TEST alone", "joe.developer | RecordFollow | BOSS_TEST alone"]
        apart == ["bob.developer | WorkItemChanged | Priority: 3 → 4; Note: BOSS_TEST apart", "joe.developer | RecordFollow | BOSS_TEST apart"]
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
