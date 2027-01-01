// Projects' work items as saved whole and by sprint (service/ironstone/projects/WorkItemServices.xml update#WorkItem;
// design-projects.md §5): the Edit form's save with its time and note, its conflicts and what the history and the notices show
// of it, a save that hands the item on, private notes, and the sprints of the list. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemSaves
const {render, post, sys, as, one, all, current, rows, idsOf, keep, in2026, itemOfNobody} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const made = {}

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
        as("joe.developer", () => post("WorkItems/List/updateField", { workEffortId: id, field: "priority", value: "3", currentValue: opened.priority }))
        const conflict = save({ readValues, values: { title: "BOSS_TEST Not saved", priority: "2" }, hours: 1 })
        const afterConflict = state()
        // the priority is as the form was opened with it: Joe's stays
        const saved = save({ readValues, values: JSON.stringify({ title: "BOSS_TEST Edited", description: "A List<String> when a < b", priority: opened.priority, labels: "BOSS_DEMO_LBL_UI",
            assignees: "ORG_ZIZI_BD,ORG_ZIZI_JD" }), hours: 1.5, timeDay: "2026-07-01", timeWorkTypeEnumId: "WktpProgramming", timeBillable: "N", timeComments: "BOSS_TEST time",
            note: "<p>BOSS_TEST why</p>" })
        const afterSave = state()
        const entry = one("mantle.work.time.TimeEntry", { timeEntryId: saved.timeEntryId })
        const refused = save({ values: { title: "BOSS_TEST Half saved", parent: "NO_SUCH_ITEM" }, hours: 2, note: "<p>Not kept</p>" })
        const afterRefused = state()
        const dropped = [{ values: { status: "WeInProgress", resolution: "WerDuplicate" }, timeComments: "BOSS_TEST no hours" }, { values: "title=1" },
            { values: { title: "A <b>title</b>" } }, { values: { title: "", type: "" } }, { values: '{"__proto__": "x", "toString": "x"}' },
            { values: { start: "2026-08-10", due: "2026-08-03" } }, { hours: 1, timeDay: "nonsense" }, { hours: 1, timeDay: "2026-02-31" }].map((parameters) => save(parameters).errors)
        // the same from a request: a field by a name that every object has, and a form's values that are not JSON
        const garbled = [["saveField", { field: "constructor", value: "x" }], ["fieldValue", { field: "constructor" }], ["Edit/save", { readValues: "{", title: "x" }]]
            .map(([name, parameters]) => post("WorkItems/WorkItemDetail/" + name, { workEffortId: id, ...parameters }).errors)
        // Commons offers a part of the fields
        const commons = { dropped: save({ app: "commons", values: { points: "3", priority: "2" } }).errors, saved: save({ app: "commons", values: { due: "2026-08-03", points: opened.points } }),
            rules: sys(() => call(`${service}.get#WorkItemEdit`, { workEffortId: id, app: "commons" }).fieldRules) }
        const afterCommons = state()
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
        return { dropped, garbled, commons, afterCommons, entry, notices, opened, conflict, afterConflict, saved, afterSave, refused, afterRefused, byOutsider, newest: changes[1],
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).map((row) => row.partyId).sort() }
    },
    then({ dropped, garbled, commons, afterCommons, entry, notices, opened, conflict, afterConflict, saved, afterSave, refused, afterRefused, byOutsider, newest, assignees }) {
        opened.priority == "7"
        opened.assignees == "ORG_ZIZI_BD"
        conflict.errors == ""
        conflict.saved == false
        conflict.conflictList.map((row) => [row.field, row.value, row.yourValue, row.changedByName]) == [["priority", "3", "2", "Joe Developer"]]
        conflict.message.includes("Priority (Joe Developer set High (3) at ")
        afterConflict.item.workEffortName == "BOSS_TEST Saved item"
        afterConflict.time == 0
        saved.errors == ""
        saved.saved == true
        saved.changedFields == ["title", "description", "labels", "assignees"]
        saved.valueTexts.title == "BOSS_TEST Edited"
        saved.valueTexts.assignees == "Bob Developer, Joe Developer"
        ec.l10n.format(entry.fromDate, "yyyy-MM-dd HH:mm") == "2026-07-01 09:00"
        [entry.workTypeEnumId, entry.rateTypeEnumId, entry.comments] == ["WktpProgramming", "RatpNoCharge", "BOSS_TEST time"]
        afterSave.item.description == "A List<String> when a < b"
        afterSave.item.workEffortName == "BOSS_TEST Edited"
        afterSave.item.priority == 3
        afterSave.time == 1
        afterSave.notes == afterConflict.notes + 1
        assignees == ["ORG_ZIZI_BD", "ORG_ZIZI_JD"]
        // after the title and the time were written: its reason alone
        refused.errors == "service ironstone.projects.WorkItemServices.update#WorkItem failed: Work item NO_SUCH_ITEM is not available"
        afterRefused.item.workEffortName == "BOSS_TEST Edited"
        afterRefused.time == 1
        afterRefused.notes == afterSave.notes
        dropped[0].includes("An item that is In Progress has no resolution")
        dropped[0].includes("Enter the hours")
        dropped[1].includes("values is not a map of the fields of a work item")
        dropped[2].includes("HTML not allowed")
        dropped[3].includes("Title is required")
        dropped[3].includes("Type is required")
        dropped[4].includes("__proto__, toString is not a field of a work item")
        dropped[5].includes(`It would be due ${in2026("Aug 3")}, before it starts ${in2026("Aug 10")}`)
        dropped[6].includes("Not a date: nonsense")
        dropped[7].includes("Not a date: 2026-02-31")
        garbled[0].includes("constructor is not a field of a work item") && garbled[1].includes("constructor is not a field of a work item")
        garbled[2].includes("readValues is not a map of the fields of a work item")
        commons.dropped.includes("Points is not changed in this app")
        commons.saved.changedFields == ["due"]
        commons.saved.valueTexts.due == in2026("Aug 3")
        afterCommons.item.priority == 3
        afterCommons.item.estimatedPoints == null
        [commons.rules.points.shown, commons.rules.due.shown, commons.rules.title.required, commons.rules.due.required] == [false, true, true, false]
        byOutsider != ""
        // one a save, to the reporter and the assignees but who made it, and as they follow it; Joe, assigned in the save, is told so
        // on WorkItemAssigned
        notices == [["Joe Developer", "Priority", "bob.developer,john.doe"], ["John Doe", "Title,Description,Label,Assignee,Note", "bob.developer"],
            ["John Doe", "Due", "bob.developer,joe.developer"], ["John Doe", "Title", "joe.developer"]]
        newest.authorName == "John Doe"
        newest.changesHtml.includes("<strong>Title</strong>: BOSS_TEST Saved item → BOSS_TEST Edited")
        newest.changesHtml.includes("<strong>Label</strong>")
        newest.changesHtml.includes("<strong>Assignee</strong>: Added")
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
        const bulk = post("WorkItems/List/bulkAction", { bulk: "edit", selectedIds: item.workEffortId, sprint: "_none", keep: keep() })
        const afterBulk = current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: item.workEffortId, workEffortAssocTypeEnumId: "WeatSprint" }).map((row) => row.workEffortId)
        // a complete sprint takes no items: the bulk change skips it
        post("WorkItems/List/bulkAction", { bulk: "edit", selectedIds: item.workEffortId, sprint: "IRON-SP-1", keep: keep() })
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

// a member of another organization's project, not its manager, is told no label of that organization, in the Edit form as on the
// page, and a save of the labels they do see leaves it on
feature("the Edit form names no label its user may not see, and a save of the others keeps it", {
    when() {
        const {organization, employee} = ec.resource.script("component://mr-mantle/test/work/WorkAccessSpecLib.js")
        const grants = ec.resource.script("component://mr-mantle/test/ServiceGrants.js")
        const service = "ironstone.projects.WorkItemServices."
        const workEffortId = "BTLB-1"
        const mia = sys(() => {
            organization("BTLB_ORG", "BOSS_TEST Works")
            organization("BTLB_ORG2", "BOSS_TEST Other")
            const person = employee("btlb.mia", "Mia", "BTLB_ORG")
            call("mantle.work.ProjectServices.create#Project", {workEffortId: "BTLB", workEffortName: "BOSS_TEST Other's project",
                visibilityEnumId: "WevWorkGroup", ownerPartyId: "BTLB_ORG2", statusId: "WeInProgress",
                assignToPartyId: person.partyId, assignRoleTypeId: "Worker"})
            call("mantle.work.TaskServices.create#Task", {rootWorkEffortId: "BTLB", workEffortId, workEffortName: "One", ownerPartyId: person.partyId})
            for (const [id, description, ownerPartyId] of [["BTLB_SECRET", "BOSS_TEST inner", "BTLB_ORG2"], ["BTLB_OWN", "BOSS_TEST own", "BTLB_ORG"]])
                call("create#mantle.work.effort.WorkEffortCategory", {workEffortCategoryId: id, categoryTypeEnumId: "WcatLabel", description, ownerPartyId})
            call("create#mantle.work.effort.WorkEffortCategoryAppl", {workEffortCategoryId: "BTLB_SECRET", workEffortId})
            call("create#moqui.security.UserGroup", {userGroupId: "BTLB_G", description: "BOSS_TEST labels"})
            call("create#moqui.security.UserGroupMember", {userGroupId: "BTLB_G", userId: person.userId, fromDate: 0})
            grants.services("BTLB_G", [service + "get#WorkItemEdit", service + "update#WorkItem", service + "update#WorkItemField"])
            return person
        })
        const out = grants.granted("btlb.mia", () => {
            const opened = call(service + "get#WorkItemEdit", {workEffortId})
            const saved = call(service + "update#WorkItem", {workEffortId, values: {labels: "BTLB_OWN"}, readValues: {labels: opened.values.labels}})
            const again = call(service + "get#WorkItemEdit", {workEffortId})
            return {opened: opened.values.labels, named: JSON.stringify(opened).includes("BOSS_TEST inner"), saved: saved.saved,
                texts: saved.valueTexts, again: again.values.labels}
        }, "Lantern-quartz-41!")
        return {mia, out, on: all("mantle.work.effort.WorkEffortCategoryAppl", {workEffortId}).map((row) => row.workEffortCategoryId).sort()}
    },
    then({out, on}) {
        out.opened == ""
        out.named == false
        out.saved == true
        out.texts.labels == "BOSS_TEST own"
        out.again == "BTLB_OWN"
        on == ["BTLB_OWN", "BTLB_SECRET"]
    },
})
