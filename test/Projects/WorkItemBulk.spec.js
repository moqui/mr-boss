// Projects' change of several work items at once (screen/Projects/WorkItems/List.xml, BulkProgress.xml;
// service/ironstone/projects/WorkItemBulk.js; design-projects.md §5 WorkItems), on items of its own in the demo's IRON. The changes
// of one item are WorkItemEdits' and WorkItemSaves' to test. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemBulk
const {post, sys, ask, as, one, all, keep} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const dayText = (days) => ec.l10n.format(new Date(Date.now() + days * 86400000), "yyyy-MM-dd")
const make = (more) => call("mantle.work.TaskServices.create#Task", { rootWorkEffortId: "IRON", assignToPartyId: "ORG_ZIZI_BD", priority: 5, ...more }).workEffortId
const bulk = (ids, fields) => post("WorkItems/List/bulkAction", { selectedIds: ids.join(), keep: keep({ list: "mine" }), ...fields })

spec({
    setupSpec() { login("john.doe") },
})

feature("a bulk change saves fields, people, labels and a note on each selected item for itself, names those refused with why, and tells who is on them once", {
    when() {
        const own = sys(() => make({ workEffortName: "BOSS_TEST Joe's", assignToPartyId: "ORG_ZIZI_JD", priority: 2 }))
        const [parent, child] = sys(() => { const top = make({ workEffortName: "BOSS_TEST Parent", estimatedWorkTime: 3 })
            return [top, make({ workEffortName: "BOSS_TEST Part", parentWorkEffortId: top, estimatedCompletionDate: ec.user.nowTimestamp })] })
        const state = () => [parent, child].map((id) => { const item = ask("projects.WorkItemServices.get#WorkItemEdit", { workEffortId: id }).values
            return [item.priority, item.due, item.estimate, item.release, item.assignees, item.labels, item.status].join("|") })
        const day = dayText(3)
        const edited = bulk([parent, child], { bulk: "edit", priority: "2", due: day, estimateClear: "Y", release: "IRON-REL-1", peopleMode: "add", people: "ORG_ZIZI_JD",
            addLabels: "BOSS_DEMO_LBL_DOCS,BOSS_DEMO_LBL_UI", note: "BOSS_TEST all to 1.0" })
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const notices = all("moqui.security.user.NotificationMessage", { topic: "WorkItemChanged" }).map((row) => Object.assign(JSON.parse(row.messageJson), { title: row.titleText }))
            .filter((row) => JSON.stringify(row).includes("BOSS_TEST Part"))
        const afterEdit = state()
        const again = bulk([parent, child], { bulk: "edit", dueClear: "Y", release: "_none", peopleMode: "remove", people: "ORG_ZIZI_BD", removeLabels: "BOSS_DEMO_LBL_UI" }).errors
        const afterClear = state()
        // the parent chosen before its sub-item: the sub-item goes first
        const cancelled = bulk([parent, child], { bulk: "edit", peopleMode: "none", status: "WeCancelled" }).errors
        // one Joe may not see, one that has no such status and one that is so already
        const joe = (fields) => as("joe.developer", () => ask("projects.WorkItemServices.bulk#WorkItems", fields))
        const mixed = joe({ workEffortIds: [own, "HIRE-1", child], values: { priority: "2", resolution: "WerUnresolved" } })
        const refused = [{ values: { priority: "2" } }, { workEffortIds: "IRON-1" }, { workEffortIds: "IRON-1", values: { nothing: "1" } }, { workEffortIds: "IRON-1", action: "copyAll" },
            { workEffortIds: Array.from({ length: 201 }, (_, index) => "X-" + index), values: { priority: "2" } }, { workEffortIds: "IRON-1", action: "move" }].map((fields) => joe(fields).errors)
        const answer = as("joe.developer", () => bulk([own, "HIRE-1"], { bulk: "edit", priority: "7" }))
        // a sub-item chosen before its parent stays under it, and is moved too
        const [top, part] = sys(() => { const above = make({ workEffortName: "BOSS_TEST Goes" }); return [above, make({ workEffortName: "BOSS_TEST Goes along", parentWorkEffortId: above })] })
        const move = ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [part, top], action: "move", rootWorkEffortId: "ACME" })
        const moved = [move.doneCount, move.sameCount, ...[part, top].map((id) => one("mantle.work.effort.WorkEffort", { workEffortId: id })).flatMap((row) => [row.rootWorkEffortId, row.parentWorkEffortId])]
        // a project of another organization is not offered for the item, and refuses it in words
        const elsewhere = sys(() => call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_RETAIL", workEffortTypeEnumId: "WetProject", workEffortName: "BOSS_TEST Retail",
            statusId: "WeInPlanning", organizationPartyId: "ORG_ZIZI_RETAIL" }).workEffortId)
        const offered = [ask("projects.WorkItemServices.get#ProjectOptions", { memberOnly: true }).projectList.map(({ key }) => key),
            post("WorkItems/WorkItemDetail/projectOptions", { workEffortId: top }, "get").json.map(({ value }) => value)]
        const away = offered.map((keys) => [keys.includes("ACME"), keys.includes(elsewhere)])
            .concat(ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [top], action: "move", rootWorkEffortId: elsewhere }).message)
        // the row's own values, which its menu's address has too, are no filters of the list it goes back to
        const timed = ["start", "stop"].map((timer) => post("WorkItems/List/rowTimer", { timedId: own, timer, statusId: "WeInPlanning", releaseId: "IRON-REL-1", keep: keep({ list: "mine" }) }))
            .map(({ errors, location }) => [errors, location.split("?")[1]])
        // a save of another request, after this one read the item, is kept and added to: a request's transaction remembers its lists
        sys(() => {
            call("create#moqui.security.UserGroup", { userGroupId: "BOSS_TEST_BULK", description: "BOSS_TEST labels" })
            call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_TEST_BULK", userId: ec.user.userId, fromDate: 0 })
            ec.resource.script("component://mr-mantle/test/ServiceGrants.js").services("BOSS_TEST_BULK", ["mantle.work.TaskServices.add#TaskLabel"])
        })
        login("john.doe")
        const late = ec.transaction.runRequireNew(null, "Error in a bulk change", () => {
            sys(() => ec.service.sync().name("ironstone.projects.WorkItemServices.get#WorkItemEdit").parameters({ workEffortId: own }).useTransactionCache(true).call())
            ec.service.async().name("mantle.work.TaskServices.add#TaskLabel").parameters({ workEffortId: own, workEffortCategoryId: "BOSS_DEMO_LBL_DOCS" }).callFuture().get()
            return ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [own], addLabels: "BOSS_DEMO_LBL_UI" }).message
        })
        const lateLabels = ask("projects.WorkItemServices.get#WorkItemEdit", { workEffortId: own }).values.labels
        return { top, moved, away, late, lateLabels, timed, edited, day, notices, afterEdit, again, afterClear, cancelled, both: state(), child, mixed, refused, answer, hire: one("mantle.work.effort.WorkEffort", { workEffortId: "HIRE-1" }).priority,
            quick: one("mantle.work.effort.WorkEffort", { workEffortId: own }).priority, link: String(answer.location) }
    },
    allowMessageErrors: true,
    then({ top, moved, away, late, lateLabels, timed, edited, day, notices, afterEdit, again, afterClear, cancelled, both, child, mixed, refused, answer, hire, quick, link }) {
        edited.errors == ""
        const people = "ORG_ZIZI_BD,ORG_ZIZI_JD"
        afterEdit == [0, 1].map(() => `2|${day}||IRON-REL-1|${people}|BOSS_DEMO_LBL_DOCS,BOSS_DEMO_LBL_UI|WeInPlanning`)
        notices.map((row) => [row.itemCount, row.itemList.map((item) => item.workEffortName).join()]) == [[2, "BOSS_TEST Parent,BOSS_TEST Part"]]
        notices[0].title.startsWith("John Doe changed 2 work items: ")
        again == ""
        afterClear == [0, 1].map(() => "2||||ORG_ZIZI_JD|BOSS_DEMO_LBL_DOCS|WeInPlanning")
        cancelled == ""
        both == [0, 1].map(() => "2|||||BOSS_DEMO_LBL_DOCS|WeCancelled")
        mixed.failures == [{ workEffortId: "HIRE-1", reason: "not available" }]
        [mixed.doneCount, mixed.sameCount, mixed.failedCount] == [1, 1, 1]
        mixed.message == "1 work item changed; 1 was so already; 1 not: HIRE-1: not available"
        refused.map((errors, index) => errors.includes(["Select one or more", "Choose what to change", "nothing is not a field", "copyAll is not a bulk change", "201 work items are selected: change 200", "Choose the project"][index])) ==
            [true, true, true, true, true, true]
        // the list again, with its find and a way to those that were not changed
        link.includes("list=mine")
        link.includes("notChanged=HIRE-1")
        [quick, hire] == [7, 5]
        moved == [2, 0, "ACME", top, "ACME", null]
        away == [[true, true], [true, false], `1 not: ${top}: Project BOSS_TEST_RETAIL is of another organization; ${top} moves only to a project of its own`]
        [late, lateLabels] == ["1 work item changed", "BOSS_DEMO_LBL_DOCS,BOSS_DEMO_LBL_UI"]
        timed == [["", "list=mine"], ["", "list=mine"]]
    },
})

feature("a change of many items runs on as the user's own job, one at a time, and tells how far it is to no one else", {
    allowMessageErrors: true,
    when() {
        const many = Array.from({ length: 25 }, (_, index) => "NONE-" + index).concat(sys(() => make({ workEffortName: "BOSS_TEST Runs on" })))
        const saved = (at) => sys(() => ec.user.setPreference("ironstone.projects.bulkChange", JSON.stringify({ runId: "BOSS_TEST", status: "running", at, done: 10, total: 30 })))
        saved(Date.now())
        const second = bulk(many, { bulk: "edit", priority: "4" }).errors
        // one that told nothing for ten minutes has stopped, and holds no other
        saved(Date.now() - 600000)
        const stopped = post("WorkItems/BulkProgress/state", { importId: "BOSS_TEST" }, "get").json
        const ran = bulk(many, { bulk: "edit", priority: "3" })
        const runId = /bulkRun=([^&]+)/.exec(ran.location)?.[1]
        const progress = () => post("WorkItems/BulkProgress/state", { importId: runId }, "get").json
        const others = as("joe.developer", progress)
        assert(ec.factory.waitWorkerPoolEmpty(100), "The change still runs")
        const ended = progress()
        return { second, stopped, others, ended }
    },
    then({ second, stopped, others, ended }) {
        second.includes("still running")
        [stopped.finished, stopped.failed, stopped.message] == [true, true, "The change stopped after 10 of 30 work items"]
        [others.finished, others.total, others.message] == [true, undefined, undefined]
        [ended.finished, ended.failed, ended.done, ended.total, ended.notChanged.length] == [true, false, 26, 26, 25]
        ended.message == "1 work item changed; 25 not: NONE-0, NONE-1, NONE-2, NONE-3, NONE-4 and 20 more: not available"
    },
})

// its first sub-item has points that no new item may have, so the job ends there
feature("an item with its sub-items over a hundred in all is copied as a job of the user's, and in Commons or by a call that waits for it refused", {
    allowMessageErrors: true,
    when() {
        const WORK = "mantle.work.effort.WorkEffort"
        const top = sys(() => make({ workEffortName: "BOSS_TEST Large" }))
        sys(() => { for (let index = 0; index < 100; index++) ec.entity.makeValue(WORK).setAll({ workEffortId: "BOSS_LARGE-" + index, workEffortTypeEnumId: "WetTask", workEffortName: "BOSS_TEST part", rootWorkEffortId: "IRON", parentWorkEffortId: top, statusId: "WeInPlanning", sequenceNum: index + 1, estimatedPoints: index ? null : -1 }).create() })
        const refused = [{}, { background: true, app: "commons" }].map((more) => ask("projects.WorkItemServices.copy#WorkItem", { workEffortId: top, ...more }).errors)
        const alone = ask("projects.WorkItemServices.copy#WorkItem", { workEffortId: top, title: "BOSS_TEST Large alone", parts: [] }).errors
        const { location } = post("WorkItems/WorkItemDetail/Copy/copyItem", { workEffortId: top, title: "BOSS_TEST Large copy", copyParts: "subItems" })
        assert(ec.factory.waitWorkerPoolEmpty(300), "The copy still runs")
        const ended = post("WorkItems/BulkProgress/state", { importId: /bulkRun=([^&]+)/.exec(location)?.[1] }, "get").json
        return { refused, alone, top, ended, copies: all(WORK, { workEffortName: "BOSS_TEST Large copy" }).length }
    },
    then({ refused, alone, top, ended, copies }) {
        refused.filter((errors) => !errors.includes("has 100 sub-items, too many to copy at once: copy it without them")) == []
        alone == ""
        [ended.finished, ended.failed, ended.total] == [true, false, 101]
        ended.message.startsWith(`1 not: ${top}: Nothing was copied, as BOSS_LARGE-0 cannot be: `)
        copies == 0
    },
})

feature("a label of another organization is not named, found, offered, put on or taken off by one who does not see it", {
    allowMessageErrors: true,
    when() {
        const [item, plain] = sys(() => {
            for (const [workEffortCategoryId, ownerPartyId] of [["BOSS_TEST_LBL_OTHER", "ORG_ZIZI_BD"], ["BOSS_TEST_LBL_OWN", null]])
                call("create#mantle.work.effort.WorkEffortCategory", { workEffortCategoryId, categoryTypeEnumId: "WcatLabel", description: workEffortCategoryId + " name", ownerPartyId })
            const both = [1, 2].map((number) => make({ workEffortName: "BOSS_TEST Label " + number, assignToPartyId: "ORG_ZIZI_JD" }))
            call("create#mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: both[0], workEffortCategoryId: "BOSS_TEST_LBL_OTHER" })
            return both
        })
        const onItem = () => all("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: item }).map((row) => row.workEffortCategoryId).sort()
        const joe = as("joe.developer", () => {
            const found = (labelId) => ask("projects.WorkItemServices.find#WorkItems", { list: "mine", text: "BOSS_TEST Label", labelId })
            const change = (workEffortId, labels) => ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [workEffortId], ...labels })
            return {
                rows: found(null).rowList.map((row) => [row.workEffortId, row.labelText || ""]).sort(),
                counts: ["BOSS_TEST_LBL_OTHER", "_any", "_none"].map((labelId) => found(labelId).rowCount),
                offered: ask("projects.WorkItemServices.search#WorkItemFindOptions", { field: "labelId", term: "BOSS_TEST", use: "change", rootWorkEffortId: "IRON" }).optionList.map((row) => row.value),
                add: change(plain, { addLabels: "BOSS_TEST_LBL_OTHER" }),
                remove: change(item, { removeLabels: "BOSS_TEST_LBL_OTHER" }),
                own: change(item, { addLabels: "BOSS_TEST_LBL_OWN" }),
                // with a label of the same find that Joe sees on it too
                both: ["BOSS_TEST_LBL_OTHER", "BOSS_TEST_LBL_OTHER,BOSS_TEST_LBL_OWN"].map((labelId) => found(labelId).rowCount),
                made: ask("projects.WorkItemServices.create#WorkItem", { rootWorkEffortId: "IRON", values: { title: "BOSS_TEST Label 3", labels: "BOSS_TEST_LBL_OTHER" } }).errors
            }
        })
        return { joe, item, plain, on: onItem(), made: all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Label 3" }).length }
    },
    then({ joe, item, plain, on, made }) {
        joe.rows == [[item, ""], [plain, ""]].sort()
        joe.counts == [0, 0, 2]
        joe.both == [0, 1]
        joe.offered == ["BOSS_TEST_LBL_OWN"]
        [joe.add.failedCount, joe.remove.doneCount, joe.own.doneCount] == [1, 0, 1]
        !JSON.stringify(joe).includes("LBL_OTHER name")
        on == ["BOSS_TEST_LBL_OTHER", "BOSS_TEST_LBL_OWN"]
        joe.made.includes("is not a label")
        made == 0
    },
})
