// The one notice of a change of several of Projects' work items (WorkItemServices.xml bulk#WorkItems, PlanningServices.xml;
// Mantle's WorkNotices.js and WorkClosing.js together; design-projects.md §5 Notices of changes): items put into a release and
// taken out of it, and items completed with their duplicates; and of one save with its note. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemNotices
const { projectsRoot, post, sys, ask, as, asNobody, one, all, keep, itemOfNobody } = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")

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
        const told = (parameters, more = () => {}) => {
            ec.artifactExecution.push(projectsRoot, "AT_XML_SCREEN", "AUTHZA_VIEW", false)
            try { sys(() => ec.resource.script("component://mr-mantle/service/mantle/work/WorkNotices.js").together(() => { more(); call("ironstone.projects.WorkItemServices.update#WorkItem", { workEffortId: item, ...parameters }) })) }
            finally { ec.artifactExecution.pop() }
            assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
            return topics.flatMap((topic) => all("moqui.security.user.NotificationMessageByUser", { topic }).map((row) => ({ topic, row, message: JSON.parse(row.messageJson) })))
                .filter(({ row, message }) => message.recordId === item && !seen.has(row.notificationMessageId + row.userId) && seen.add(row.notificationMessageId + row.userId))
                .map(({ topic, row, message }) => [one("moqui.security.UserAccount", { userId: row.userId }).username, topic, message.itemList?.map((entry) => entry.summary).join(" / ") ?? message.summary].join(" | ")).sort()
        }
        const both = told({ values: { priority: "2" }, note: "<p>BOSS_TEST <b>why</b></p>" })
        const kept = told({ values: { priority: "3" }, note: "<p>BOSS_TEST secret</p>", notePrivate: true })
        const alone = told({ note: "<p>BOSS_TEST alone</p>" })
        follow("ORG_ZIZI_JD", "notes")
        const apart = told({ values: { priority: "4" }, note: "<p>BOSS_TEST apart</p>" })
        // a link made with the note changes the other item too, which Bob is on, and comes first
        const other = itemOfNobody("BOSS_TEST Noted other")
        const linked = told({ note: "<p>BOSS_TEST linked</p>" }, () => call("ironstone.projects.WorkItemServices.add#WorkItemLink", { workEffortId: other, otherWorkEffortId: item, kind: "relatesTo" }))
        sys(() => {
            ec.entity.find("moqui.security.UserGroupMember").condition(manager).deleteAll()
            for (const workEffortId of [item, other]) call("update#mantle.work.effort.WorkEffort", { workEffortId, statusId: "WeCancelled" })
        })
        return { both, kept, alone, apart, linked: linked.map((text) => text.replaceAll(item, "it").replaceAll(other, "the other")) }
    },
    allowMessageErrors: true,
    then({ both, kept, alone, apart, linked }) {
        both == ["bob.developer | WorkItemChanged | Priority: 5 → 2; Note: BOSS_TEST why", "joe.developer | WorkItemChanged | Priority: 5 → 2; Note: BOSS_TEST why"]
        kept == ["bob.developer | WorkItemChanged | Priority: 2 → 3; Note: BOSS_TEST secret", "joe.developer | WorkItemChanged | Priority: 2 → 3"]
        alone == ["bob.developer | RecordFollow | BOSS_TEST alone", "joe.developer | RecordFollow | BOSS_TEST alone"]
        linked == ["bob.developer | WorkItemChanged | Relates to: Added the other BOSS_TEST Noted other; Note: BOSS_TEST linked / Relates to: Added it BOSS_TEST Noted", "joe.developer | RecordFollow | BOSS_TEST linked"]
        apart == ["bob.developer | WorkItemChanged | Priority: 3 → 4; Note: BOSS_TEST apart", "joe.developer | RecordFollow | BOSS_TEST apart"]
    },
})

feature("a bulk completion of items that duplicate each other completes the duplicate no one chose too, and tells who is on them once; what is refused keeps no notice of the rest", {
    when() {
        const twins = ["one", "two", "three"].map((name) => itemOfNobody("BOSS_TEST Twin " + name, { statusFlowId: "Default" }))
        asNobody(() => [[0, 1], [1, 0], [2, 0]].forEach(([from, to]) => call("create#mantle.work.effort.WorkEffortAssoc", { workEffortId: twins[from],
            toWorkEffortId: twins[to], workEffortAssocTypeEnumId: "WeatDuplicates" })))
        // one with an open sub-item among them is refused
        const held = itemOfNobody("BOSS_TEST Held", { statusFlowId: "Default" })
        itemOfNobody("BOSS_TEST Part", { parentWorkEffortId: held })
        const completed = post("WorkItems/List/bulkAction", { bulk: "edit", selectedIds: [twins[0], held, twins[1]].join(), status: "WeComplete", keep: keep() })
        // a change committed on its own, then one in place that is rolled back
        const [kept, lost] = ["kept", "lost"].map((name) => itemOfNobody("BOSS_TEST Half " + name))
        const change = (workEffortId) => ec.service.sync().name("update#mantle.work.effort.WorkEffort").parameters({ workEffortId, priority: 1 })
        const half = sys(() => {
            const began = ec.transaction.begin(null)
            try {
                ec.resource.script("component://mr-mantle/service/mantle/work/WorkNotices.js").together(() => {
                    change(kept).requireNewTransaction(true).call()
                    change(lost).call()
                    ec.transaction.setRollbackOnly("BOSS_TEST refused", null)
                })
                return ec.message.getErrorsString() || ""
            } finally {
                ec.transaction.rollback(began, "BOSS_TEST refused", null)
                ec.message.clearErrors()
            }
        })
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const about = (name) => all("moqui.security.user.NotificationMessageByUser", { topic: "WorkItemChanged", userId: "ORG_ZIZI_BD" }).map((row) => JSON.parse(row.messageJson))
            .filter((row) => row.authorName === "John Doe" && JSON.stringify(row).includes("BOSS_TEST " + name))
        return { completed, half, notices: about("Twin").map((row) => row.itemCount), halves: about("Half").map((row) => row.workEffortName),
            statuses: twins.concat(held).map((id) => one("mantle.work.effort.WorkEffort", { workEffortId: id }).statusId) }
    },
    allowMessageErrors: true,
    then({ completed, half, notices, halves, statuses }) {
        completed.errors == ""
        statuses == ["WeComplete", "WeComplete", "WeComplete", "WeInPlanning"]
        notices == [3]
        half == ""
        halves == ["BOSS_TEST Half kept"]
    },
})

// Bob is on all three; Joe copies them, the sub-item chosen too, and one he may not see
feature("items copied with their people tell each once of all that is assigned to them, and those on the originals of nothing; a second press copies nothing", {
    allowMessageErrors: true,
    when() {
        const [top, other, hidden] = ["top", "other", "hidden"].map((name) => itemOfNobody("BOSS_TEST Bulk copy " + name, { visibilityEnumId: name === "hidden" ? "WevRestricted" : "WevWorkGroup" }))
        const part = itemOfNobody("BOSS_TEST Bulk copy part", { parentWorkEffortId: top })
        const [ids, copyParts, operationKey] = [[part, other, top, hidden], ["subItems", "people", "link"], "BOSSTESTCOPY"]
        const answers = as("joe.developer", () => [post("WorkItems/List/bulkAction", { bulk: "copy", selectedIds: ids.join(), copyParts, operationKey, keep: keep() }).errors,
            ask("projects.WorkItemServices.bulk#WorkItems", { action: "copy", workEffortIds: ids, parts: copyParts, operationKey }).message])
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const about = (topic, words) => all("moqui.security.user.NotificationMessageByUser", { topic, userId: "ORG_ZIZI_BD" }).filter((row) => row.messageJson.includes(words))
        const told = about("WorkItemAssigned", "BOSS_TEST Bulk copy").filter((row) => JSON.parse(row.messageJson).assignedByName === "Joe Developer")
        const copies = all("mantle.work.effort.WorkEffort", { ownerPartyId: "ORG_ZIZI_JD" }).filter((row) => row.workEffortName.startsWith("BOSS_TEST Bulk copy"))
        // two of one name and a sub-item with its parent, with none of their sub-items and a key as long as another client's
        const [same, twin] = [1, 2].map(() => itemOfNobody("BOSS_TEST Bulk twin", {}))
        const under = itemOfNobody("BOSS_TEST Bulk twin part", { parentWorkEffortId: twin })
        const twins = [1, 2].map(() => ask("projects.WorkItemServices.bulk#WorkItems", { action: "copy", workEffortIds: [under, same, twin], parts: [], operationKey: "0f8fad5b-d9cb-469f-a165-70867728950e" }).message)
        const twinCopies = all("mantle.work.effort.WorkEffort", { ownerPartyId: "EX_JOHN_DOE" }).filter((row) => row.workEffortName.startsWith("BOSS_TEST Bulk twin") && ![same, twin, under].includes(row.workEffortId))
        const twinTree = twinCopies.map((row) => [row.workEffortName, twinCopies.find((copy) => copy.workEffortId === row.parentWorkEffortId)?.workEffortName]).sort()
        return { twins, twinTree, answers, told: told.map((row) => one("moqui.security.user.NotificationMessage", { notificationMessageId: row.notificationMessageId }).titleText.replace(/IRON-\d+ BOSS_TEST Bulk copy /g, "")), changed: about("WorkItemChanged", "BOSS_TEST Bulk copy").length,
            copies: copies.map((row) => [row.workEffortName.slice(20), copies.find((copy) => copy.workEffortId === row.parentWorkEffortId)?.workEffortName.slice(20)]).sort(), hidden }
    },
    then({ twins, twinTree, answers, told, changed, copies, hidden }) {
        twins == ["3 work items copied", "3 were copied already"]
        twinTree == [["BOSS_TEST Bulk twin (copy)", undefined], ["BOSS_TEST Bulk twin (copy)", undefined], ["BOSS_TEST Bulk twin part", "BOSS_TEST Bulk twin (copy)"]]
        answers == ["", `3 were copied already; 1 not: ${hidden}: not available`]
        copies == [["other (copy)", null], ["part", "top (copy)"], ["top (copy)", null]]
        told == ["Joe Developer assigned you 3 work items: other (copy), top (copy), part"]
        changed == 0
    },
})
