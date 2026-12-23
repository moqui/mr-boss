// Projects' work items as saved whole and by sprint (service/ironstone/projects/WorkItemServices.xml update#WorkItem;
// design-projects.md §5): the Edit form's save with its time and note, its conflicts and what the history and the notices show
// of it, a save that hands the item on, private notes, the sprints of the list, and the one notice of a change of several items.
// Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemSaves
const {render, post, sys, as, asNobody, one, all, current, rows, idsOf, keep} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const made = {}
// a new item of IRON for Bob that no user made: what a user made just now, and their next change, are one save of theirs
const itemOfNobody = (workEffortName, more) => asNobody(() => call("mantle.work.TaskServices.create#Task", { rootWorkEffortId: "IRON", workEffortName,
    ownerPartyId: "EX_JOHN_DOE", assignToPartyId: "ORG_ZIZI_BD", ...more })).workEffortId

spec({
    setupSpec() {
        login("john.doe")
        made.quick = itemOfNobody("BOSS_TEST Saved item", { priority: 7, statusId: "WeInProgress" })
    },
})

feature("the Edit form's save: all or nothing with its time and note, a field someone else changed meanwhile is named with who did, and the history shows it", {
    allowMessageErrors: true,
    when() {
        const id = made.quick
        const service = "ironstone.projects.WorkItemServices"
        const save = (parameters) => {
            try { return Object.assign({ errors: ec.message.getErrorsString() || "" }, sys(() => call(`${service}.update#WorkItem`, Object.assign({ workEffortId: id }, parameters)))) }
            catch (error) { return { errors: String(error.message || error) } }
            finally { ec.message.clearErrors() }
        }
        const state = () => ({ item: one("mantle.work.effort.WorkEffort", { workEffortId: id }), time: all("mantle.work.time.TimeEntry", { workEffortId: id }).length,
            notes: all("mantle.work.effort.WorkEffortCommEvent", { workEffortId: id }).length })
        const opened = sys(() => call(`${service}.get#WorkItemEdit`, { workEffortId: id }).values)
        const readValues = JSON.stringify(opened)
        const began = Date.now()
        as("joe.developer", () => post("WorkItems/List/updateField", { workEffortId: id, field: "priority", value: "3" }))
        const conflict = save({ readValues, values: { title: "BOSS_TEST Not saved", priority: "2" }, hours: 1 })
        const afterConflict = state()
        // the priority is as the form was opened with it: Joe's stays
        const saved = save({ readValues, values: JSON.stringify({ title: "BOSS_TEST Edited", description: "A List<String> when a < b", priority: opened.priority, labels: "BOSS_DEMO_LBL_UI",
            assignees: "ORG_ZIZI_BD,ORG_ZIZI_JD" }), hours: 1.5, timeComments: "BOSS_TEST time", note: "<p>BOSS_TEST why</p>" })
        const afterSave = state()
        const refused = save({ values: { title: "BOSS_TEST Half saved", parent: "NO_SUCH_ITEM" }, hours: 2, note: "<p>Not kept</p>" })
        const afterRefused = state()
        const dropped = [{ values: { status: "WeInProgress", resolution: "WerDuplicate" }, timeComments: "BOSS_TEST no hours" }, { values: "title=1" },
            { values: { title: "A <b>title</b>" } }].map((parameters) => save(parameters).errors)
        const byOutsider = as("joe.developer", () => { const joe = save({ workEffortId: "HIRE-1", values: { priority: "1" } }); return joe.errors })
        const changes = Array.from(sys(() => call("ironstone.shared.ChatterServices.get#Timeline", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: id,
            kinds: "changes" })).entryList)
        // Joe follows the item, Bob its notes alone, and someone who may not open it its changes; in one transaction a title and a
        // link to an item only John may open: Joe is told of the title
        const follow = (userId, kinds) => sys(() => call("mantle.party.CommunicationServices.follow#Record", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: id, userId, kinds }))
        follow("ORG_ZIZI_JD")
        follow("ORG_ZIZI_BD", "notes")
        follow("BOSS_ACCT_AR", "changes")
        sys(() => ec.transaction.runUseOrBegin(null, "Not saved", () => {
            call(`${service}.update#WorkItemField`, { workEffortId: id, field: "title", value: "BOSS_TEST Told" })
            call(`${service}.add#WorkItemLink`, { workEffortId: id, otherWorkEffortId: "HIRE-1", kind: "relatesTo" })
        }))
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const notices = all("moqui.security.user.NotificationMessage", { topic: "WorkItemChanged" }).map((row) => Object.assign(JSON.parse(row.messageJson), { sent: row }))
            .filter((row) => row.workEffortId === id && Number(row.sent.sentDate) >= began).sort((a, b) => Number(a.sent.sentDate) - Number(b.sent.sentDate))
            .map((row) => [row.authorName, row.changeList.map((change) => change.label).join(), all("moqui.security.user.NotificationMessageUser",
                { notificationMessageId: row.sent.notificationMessageId }).map((to) => one("moqui.security.UserAccount", { userId: to.userId }).username).sort().join()])
        return { dropped, notices, opened, conflict, afterConflict, saved, afterSave, refused, afterRefused, byOutsider, newest: changes[0],
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).map((row) => row.partyId).sort() }
    },
    then({ dropped, notices, opened, conflict, afterConflict, saved, afterSave, refused, afterRefused, byOutsider, newest, assignees }) {
        opened.priority == "7"
        opened.assignees == "ORG_ZIZI_BD"
        conflict.errors == ""
        conflict.saved == false
        conflict.conflictList.map((row) => [row.field, row.value, row.yourValue, row.changedByName]) == [["priority", "3", "2", "Joe Developer"]]
        conflict.message.includes("Priority by Joe Developer")
        afterConflict.item.workEffortName == "BOSS_TEST Saved item"
        afterConflict.time == 0
        saved.errors == ""
        saved.saved == true
        saved.changedFields == ["title", "description", "labels", "assignees"]
        afterSave.item.description == "A List<String> when a < b"
        afterSave.item.workEffortName == "BOSS_TEST Edited"
        afterSave.item.priority == 3
        afterSave.time == 1
        afterSave.notes == afterConflict.notes + 1
        assignees == ["ORG_ZIZI_BD", "ORG_ZIZI_JD"]
        refused.errors.includes("NO_SUCH_ITEM")
        afterRefused.item.workEffortName == "BOSS_TEST Edited"
        afterRefused.time == 1
        afterRefused.notes == afterSave.notes
        dropped[0].includes("An item that is In Progress has no resolution")
        dropped[0].includes("Enter the hours")
        dropped[1].includes("values is not a map of the fields of a work item")
        dropped[2].includes("HTML not allowed")
        byOutsider != ""
        // one a save, to the reporter and the assignees but who made it, and as they follow it; Joe, assigned in the save, is told so
        // on WorkItemAssigned
        notices == [["Joe Developer", "Priority", "bob.developer,john.doe"], ["John Doe", "Title,Description,Label,Assignee", "bob.developer"], ["John Doe", "Title", "joe.developer"]]
        newest.authorName == "John Doe"
        newest.bodyHtml.includes("<strong>Title</strong>: BOSS_TEST Saved item → BOSS_TEST Edited")
        newest.bodyHtml.includes("<strong>Label</strong>")
        newest.bodyHtml.includes("<strong>Assignee</strong>: Added")
    },
})

// Joe with a grant of the save that filters nothing, as an app may have that shows more than its user may know
feature("a save by one who hands the item on: the new assignee, then the note, then their own assignment ends; a conflict names no item they may not see", {
    allowMessageErrors: true,
    when() {
        const service = "ironstone.projects.WorkItemServices.update#WorkItem"
        const member = { userGroupId: "BOSS_TEST_SAVE", userId: "ORG_ZIZI_JD", fromDate: "0" }
        const task = (parameters) => call("mantle.work.TaskServices.create#Task", parameters).workEffortId
        const { own, hidden, under } = sys(() => {
            call("create#moqui.security.ArtifactGroup", { artifactGroupId: "BOSS_TEST_SAVE", description: "Work items spec save" })
            call("create#moqui.security.ArtifactGroupMember", { artifactGroupId: "BOSS_TEST_SAVE", artifactName: service, artifactTypeEnumId: "AT_SERVICE", inheritAuthz: "Y" })
            call("create#moqui.security.UserGroup", { userGroupId: "BOSS_TEST_SAVE", description: "Work items spec save" })
            call("create#moqui.security.ArtifactAuthz", { artifactAuthzId: "BOSS_TEST_SAVE", userGroupId: "BOSS_TEST_SAVE", artifactGroupId: "BOSS_TEST_SAVE",
                authzTypeEnumId: "AUTHZT_ALWAYS", authzActionEnumId: "AUTHZA_ALL" })
            call("create#moqui.security.UserGroupMember", member)
            const hidden = task({ rootWorkEffortId: "IRON", workEffortName: "BOSS_TEST Not for Joe", visibilityEnumId: "WevRestricted" })
            return { hidden, own: task({ workEffortName: "BOSS_TEST Handed on", visibilityEnumId: "WevRestricted", assignToPartyId: "ORG_ZIZI_JD" }),
                under: task({ rootWorkEffortId: "IRON", workEffortName: "BOSS_TEST Under it", parentWorkEffortId: hidden }) }
        })
        const save = (parameters) => as("joe.developer", () => {
            try { return Object.assign({ errors: ec.message.getErrorsString() || "" }, call(service, parameters)) }
            catch (error) { return { errors: String(error.message || error) } }
            finally { ec.message.clearErrors() }
        })
        const conflict = save({ workEffortId: under, values: { parent: "IRON-2" }, readValues: { parent: "" } })
        // a visibility that shuts Joe out leaves no note behind that nobody could answer him on
        const shut = save({ workEffortId: under, values: { visibility: "WevRestricted" }, note: "<p>BOSS_TEST lost</p>" })
        const handed = save({ workEffortId: own, values: { assignees: "ORG_ZIZI_BD" }, note: "<p>BOSS_TEST over to you</p>" })
        sys(() => ec.entity.find("moqui.security.UserGroupMember").condition("userGroupId", member.userGroupId).deleteAll())
        return { conflict, hidden, shut, kept: one("mantle.work.effort.WorkEffort", { workEffortId: under }).visibilityEnumId, handed,
            notes: all("mantle.work.effort.WorkEffortCommEvent", { workEffortId: own }).length,
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: own, roleTypeId: "Assignee" }).map((row) => row.partyId) }
    },
    then({ conflict, hidden, shut, kept, handed, notes, assignees }) {
        conflict.errors == ""
        conflict.conflictList.map((row) => [row.field, row.value, row.valueText]) == [["parent", "hidden", "An item you may not see"]]
        !JSON.stringify(conflict).includes(hidden)
        !JSON.stringify(conflict).includes("Not for Joe")
        shut.errors.includes("you may not open the item yourself")
        kept != "WevRestricted"
        handed.errors == ""
        handed.saved == true
        notes == 1
        assignees == ["ORG_ZIZI_BD"]
    },
})

// Joe, on the item's project, may not read private notes: his panel, its actions and the project's activity say nothing of one
// (Mantle's RecordNotes spec has the other readers); the managers group holds both rights
feature("a private note on an item: written in its conversation and in the Edit form's save, read and answered by those who may, nothing to Joe", {
    allowMessageErrors: true,
    when() {
        const record = { recordEntity: "mantle.work.effort.WorkEffort", recordId: made.quick }
        const entries = () => Array.from(post("Chatter/timeline", record, "get").json.entryList || []).filter((entry) => entry.kind === "note")
        const data = () => post("Chatter/chatterData", record, "get").json.canPrivateNote
        const logged = post("Chatter/logNote", Object.assign({ body: "<p>BOSS_TEST private</p>", isPrivate: "true" }, record)).json
        const saved = sys(() => call("ironstone.projects.WorkItemServices.update#WorkItem", { workEffortId: made.quick, note: "<p>BOSS_TEST private save</p>", notePrivate: true }))
        const reply = post("Chatter/reply", Object.assign({ parentCommEventId: logged.communicationEventId, body: "<p>BOSS_TEST private answer</p>" }, record))
        const john = { entries: entries().filter((entry) => entry.isPrivate), may: data() }
        const joe = as("joe.developer", () => ({ entries: entries(), may: data(),
            log: post("Chatter/logNote", Object.assign({ body: "<p>BOSS_TEST Joe's</p>", isPrivate: "true" }, record)).json.errors,
            by: ["reply", "unlink", "editEntry", "deleteEntry"].map((action) => [logged.communicationEventId, "BOSS_TEST_NONE"].map((id) =>
                String(post("Chatter/" + action, Object.assign({ communicationEventId: id, parentCommEventId: id, body: "<p>Mine</p>" }, record)).json.errors).split(id).join(""))),
            activity: JSON.stringify(sys(() => call("mantle.work.ProjectServices.get#ProjectActivity", { workEffortId: one("mantle.work.effort.WorkEffort",
                { workEffortId: made.quick }).rootWorkEffortId, pageSize: 100 }))) }))
        const kept = one("mantle.party.communication.CommunicationEvent", { communicationEventId: logged.communicationEventId })
        const managers = all("moqui.security.UserGroupPermission", { userGroupId: "BOSS_PROJECT_MANAGER" }).map((row) => row.userPermissionId)
        return { logged, saved, reply, john, joe, kept, managers }
    },
    then({ logged, saved, reply, john, joe, kept, managers }) {
        logged.messageInfos[0].message == "Private note logged"
        saved.saved == true
        reply.errors == ""
        john.may == true
        john.entries.length == 3
        john.entries.every((entry) => entry.kindLabel === "Private note" && entry.canReply && !entry.canUnlink && entry.canDelete)
        joe.may == false
        joe.entries.some((entry) => entry.bodyHtml.includes("BOSS_TEST why"))
        !JSON.stringify(joe.entries).includes("private")
        joe.log.includes("may not write private notes")
        joe.by.every(([note, none]) => note === none && note !== "undefined" && note !== "")
        joe.activity.includes("BOSS_TEST why")
        !joe.activity.includes("BOSS_TEST private")
        kept.body.includes("BOSS_TEST private")
        managers.includes("RECORD_NOTE_PRIVATE_VIEW")
        managers.includes("RECORD_NOTE_PRIVATE_ADD")
    },
})

// impl-projects.md P4a: the sprint find, the quick add into a sprint, the board's sprint group and the bulk Sprint
feature("the sprints of WorkItems: the current sprint find, the quick add into a sprint, a board move to a sprint and the bulk Sprint", {
    when() {
        const currentIds = idsOf(rows({ sprintId: "current", list: "all", rootWorkEffortId: "IRON" }))
        const planned = idsOf(rows({ sprintId: "IRON-SP-3", list: "all" }))
        const page = render("apps/Projects/WorkItems/List", { rootWorkEffortId: "IRON", sprintId: "current", list: "all" })
        const added = post("WorkItems/List/quickAdd", { workEffortName: "BOSS_TEST sprint quick add", projectId: "IRON", addSprintId: "IRON-SP-2", keep: keep({ list: "all" }) })
        const item = sys(() => ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortName", "BOSS_TEST sprint quick add").one())
        const inSprint = current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: item.workEffortId, workEffortAssocTypeEnumId: "WeatSprint" }).map((row) => row.workEffortId)
        const card = post("WorkItems/List/moveCard", { workEffortId: item.workEffortId, groupField: "sprintId", sprintId: "IRON-SP-3" })
        const afterCard = current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: item.workEffortId, workEffortAssocTypeEnumId: "WeatSprint" }).map((row) => row.workEffortId)
        const bulk = post("WorkItems/List/bulkAction", { bulk: "sprint", selectedIds: item.workEffortId, value: "", keep: keep() })
        const afterBulk = current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: item.workEffortId, workEffortAssocTypeEnumId: "WeatSprint" }).map((row) => row.workEffortId)
        // a complete sprint takes no items: the bulk change skips it
        post("WorkItems/List/bulkAction", { bulk: "sprint", selectedIds: item.workEffortId, value: "IRON-SP-1", keep: keep() })
        const afterClosed = current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: item.workEffortId, workEffortAssocTypeEnumId: "WeatSprint" }).map((row) => row.workEffortId)
        // the sprint 2 audit row of the quick add: a scope change of the sprint in progress, by john.doe
        const period = sys(() => ec.entity.find("mantle.work.effort.WorkEffortAssoc").condition({workEffortId: "IRON-SP-2",
            toWorkEffortId: item.workEffortId, workEffortAssocTypeEnumId: "WeatSprint"}).one())
        const audit = sys(() => ec.entity.find("moqui.entity.EntityAuditLog").condition({ changedEntityName: "mantle.work.effort.WorkEffortAssoc",
            pkPrimaryValue: period.workEffortAssocId }).list()).map((row) => row.changedFieldName + " " + row.changedByUserId)
        sys(() => { item.statusId = "WeCancelled"; item.update() })
        return { currentIds, planned, page, added, inSprint, card, afterCard, bulk, afterBulk, afterClosed, audit }
    },
    allowMessageErrors: true,
    then({ currentIds, planned, page, added, inSprint, card, afterCard, bulk, afterBulk, afterClosed, audit }) {
        currentIds.sort() == ["IRON-10", "IRON-3", "IRON-7", "IRON-9"]
        planned == ["IRON-8"]
        page.status == 200
        !page.broken
        page.output.includes("Current sprint (in progress)")
        page.output.includes("Sprint 2 · Active")
        added.errors == ""
        inSprint == ["IRON-SP-2"]
        card.errors == ""
        afterCard == ["IRON-SP-3"]
        bulk.errors == ""
        afterBulk == []
        afterClosed == []
        audit.sort() == ["fromDate EX_JOHN_DOE", "thruDate EX_JOHN_DOE"]
    },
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
