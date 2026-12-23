// Projects WorkItems and QuickCreate (screen/Projects/WorkItems/List.xml, screen/Projects/QuickCreate.xml and QuickProject.xml,
// service/ironstone/projects/WorkItemServices.xml; design-projects.md §5 WorkItems, §3 QuickCreate; impl-projects.md P2) on the
// Projects demo (data/demo/30Projects.xml: IRON on the development flow with a tree, ACME, HIRE only john.doe is on):
// the smart lists and the find, each row decorated with its roll-up; the projects a user sees (Joe Developer not HIRE,
// impl-projects.md F1); the list in qvt with its views, peek pane and saved finds; the quick-add row; the in-place edits,
// the board (status along the flow, assignee, milestone), the calendar and the tree (a level, the ancestors, a move); the
// bulk changes, each item on its own; QuickCreate's work item and the managers' QuickProject (F8, F10). The spec changes
// only the items it makes and moves back what it moves, so the demo stays for the specs after it. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItems
const webroot = "component://webroot/screen/webroot.xml"
const projectsRoot = "component://mr-boss/screen/Projects.xml"
const made = {}

function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters, method) {
    const str = ec.screen.makeTest().rootScreen(projectsRoot).render(path, parameters || {}, method || "post")
    const output = String(str.output || "")
    let json = null
    try { json = JSON.parse(output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const all = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields).list()))
const current = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields)
        .condition(ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", null)).list()))
const rows = (parameters) => sys(() => call("ironstone.projects.WorkItemServices.find#WorkItems", Object.assign({ pageSize: 200 }, parameters || {})))
// the demo's items (this component's data files), not those another spec made, here (BOSS_TEST names) or in another
// component's run before
const demoItems = new Set()
for (const fileRef of ec.resource.getLocationReference("component://mr-boss/data/demo").getDirectoryEntries())
    if (fileRef.location.endsWith(".xml"))
        for (const match of String(ec.resource.getLocationText(fileRef.location) || "").matchAll(/<mantle\.work\.effort\.WorkEffort workEffortId="([^"]+)"/g))
            demoItems.add(match[1])
const idsOf = (out) => (out.rowList || []).filter((row) => demoItems.has(String(row.workEffortId))).map((row) => row.workEffortId)
const keep = (map) => JSON.stringify(map || { list: "open" })
const dayOf = (value) => value == null || value === "" ? "" : ec.l10n.format(value, "yyyy-MM-dd")

feature("closed project work is read only in Projects and Commons, while its manager can reopen it", {
    when() {
        const projectId = "BCLSD"
        sys(() => {
            call("mantle.work.ProjectServices.create#Project", {workEffortId: projectId, workEffortName: "Closed access control", visibilityEnumId: "WevGeneral",
                ownerPartyId: "ORG_ZIZI_SERVICES", vendorPartyId: "ORG_ZIZI_SERVICES"})
            call("mantle.work.TaskServices.create#Task", {workEffortId: projectId + "-1", rootWorkEffortId: projectId,
                workEffortName: "Closed access task", ownerPartyId: "EX_JOHN_DOE"})
            call("update#mantle.work.effort.WorkEffort", {workEffortId: projectId, statusId: "WeClosed"})
        })
        const access = (app) => sys(() => call("mantle.work.TaskServices.get#TaskAccess", {workEffortId: projectId + "-1", app, need: "check"}))
        const refusal = (service, parameters) => sys(() => {
            try { call(service, parameters); return ec.message.getErrorsString() || "" }
            catch (error) { return String(error.message || error) }
            finally { ec.message.clearErrors() }
        })
        const projects = access("projects")
        const commons = access("commons")
        const project = sys(() => call("mantle.work.ProjectServices.get#ProjectAccess", {workEffortId: projectId, need: "none"}))
        const settings = sys(() => call("ironstone.projects.ProjectServices.get#ProjectSettingsInfo", {workEffortId: projectId}).info)
        const team = sys(() => call("ironstone.projects.ProjectServices.get#ProjectTeam", {workEffortId: projectId}))
        const fixedAdd = post("Projects/ProjectDetail/WorkItems/quickAdd", {workEffortId: projectId, projectId: "IRON",
            workEffortName: "BOSS_TEST Wrong project fallback", keep: keep({rootWorkEffortId: projectId})})
        const misplacedCount = all("mantle.work.effort.WorkEffort", {workEffortName: "BOSS_TEST Wrong project fallback"}).length
        const renamed = refusal("ironstone.projects.ProjectServices.save#ProjectGeneral", {workEffortId: projectId, workEffortName: "Refused rename"})
        const changedName = one("mantle.work.effort.WorkEffort", {workEffortId: projectId}).workEffortName
        const described = post("Projects/ProjectDetail/Overview/saveDescription", {workEffortId: projectId, description: "Refused description"})
        const description = one("mantle.work.effort.WorkEffort", {workEffortId: projectId}).description
        const otherReopen = as("joe.developer", () => refusal("ironstone.projects.ProjectServices.set#ProjectStatus", {workEffortId: projectId, statusId: "WeInPlanning"}))
        const managerScope = refusal("mantle.work.ProjectServices.get#ProjectAccess", {workEffortId: projectId, need: "manage"})
        const reopened = refusal("ironstone.projects.ProjectServices.set#ProjectStatus", {workEffortId: projectId, statusId: "WeInPlanning"})
        return {projects, commons, project, settings, team, fixedAdd, misplacedCount, renamed, changedName, described, description, otherReopen, managerScope, reopened,
            status: one("mantle.work.effort.WorkEffort", {workEffortId: projectId}).statusId,
            openProjects: access("projects"), openCommons: access("commons")}
    },
    then({projects, commons, project, settings, team, fixedAdd, misplacedCount, renamed, changedName, described, description, otherReopen, managerScope, reopened, status, openProjects, openCommons}) {
        projects.visible && !projects.canUpdate
        commons.visible && !commons.canUpdate
        project.canView && project.canManage && !project.canUpdate && !project.canChange
        settings.canManage && !settings.canChange
        !team.canManage
        fixedAdd.errors.includes("PROJECT_CLOSED")
        misplacedCount == 0
        renamed.includes("PROJECT_CLOSED")
        changedName == "Closed access control"
        described.errors.includes("PROJECT_CLOSED")
        description != "Refused description"
        otherReopen.includes("Only the managers")
        managerScope == ""
        reopened == ""
        status == "WeInPlanning"
        openProjects.canUpdate && openCommons.canUpdate
    },
})

spec({
    setupSpec() { login("john.doe") },
})

feature("the smart lists and the find narrow the work items, each row with its type, status, people, plan items, labels and roll-up", {
    when() {
        return {
            open: rows({}), project: rows({ rootWorkEffortId: "IRON" }),
            projectAll: rows({ rootWorkEffortId: "IRON", list: "all" }), projectDone: rows({ rootWorkEffortId: "IRON", list: "done" }),
            bugs: rows({ purposeEnumId: "WepFix" }), review: rows({ statusId: "WeInReview" }),
            key: rows({ text: "iron-9" }), words: rows({ text: "timesheet" }), label: rows({ labelId: "BOSS_DEMO_LBL_UI" }), milestone: rows({ milestoneId: "IRON-MS-1" }),
            release: rows({ releaseId: "IRON-REL-1", list: "all" }), top: rows({ rootWorkEffortId: "IRON", topLevel: "Y" }),
            level: rows({ parentWorkEffortId: "IRON-2", treeOrder: true }), under: rows({ underWorkEffortId: "IRON-1", list: "all" }),
            done: rows({ list: "done" }), high: rows({ rootWorkEffortId: "IRON", priorityBand: "high" }),
            assignee: rows({ assigneePartyId: "ORG_ZIZI_BD" }), restricted: rows({ visibilityEnumId: "WevGeneral", rootWorkEffortId: "ACME" }),
        }
    },
    then(found) {
        const ids = Object.fromEntries(Object.entries(found).map(([key, out]) => [key, idsOf(out)]))
        ids.open.includes("IRON-3")
        ids.open.includes("ACME-1")
        ids.open.includes("HIRE-1")
        !ids.open.includes("IRON-5")
        found.open.counts.open >= 14
        found.open.counts.done >= 2
        ids.project.every((id) => id.startsWith("IRON-"))
        // A project's smart-list counts describe its own work; the global list retains its wider counts.
        found.project.counts.open == found.project.rowCount
        found.project.counts.all == found.projectAll.rowCount
        found.project.counts.done == found.projectDone.rowCount
        found.open.counts.all > found.project.counts.all
        ids.bugs == ["IRON-9"]
        ids.review == ["IRON-3"]
        found.key.keyMatch == "IRON-9"
        ids.key == ["IRON-9"]
        ids.words == ["IRON-8"]
        ids.label.sort() == ["IRON-3", "IRON-4", "IRON-9"]
        ids.milestone.sort() == ["IRON-3", "IRON-4", "IRON-7", "IRON-9"]
        ids.release.sort() == ["IRON-5", "IRON-8"]
        ids.top.sort() == ["IRON-1", "IRON-10", "IRON-6", "IRON-9"]
        // a level of the tree in rank order
        ids.level == ["IRON-3", "IRON-4"]
        ids.under.sort() == ["IRON-2", "IRON-3", "IRON-4", "IRON-5"]
        ids.done.includes("IRON-5")
        ids.done.includes("ACME-2")
        ids.high.sort() == ["IRON-1", "IRON-2", "IRON-3", "IRON-6", "IRON-7", "IRON-9"]
        // Bob Developer's open items: IRON's and the support desk's of the time demo (impl-projects.md P6a)
        ids.assignee.sort() == ["IRON-7", "IRON-9", "SUPP-1", "SUPP-3"]
        ids.restricted.sort() == ["ACME-1", "ACME-4", "ACME-5"]
        // a row as the views read it
        const three = found.review.rowList[0]
        three.statusLabel == "In Review"
        three.priorityText == "High (3)"
        three.assigneeText == "Joe Developer"
        three.assigneePartyId == "ORG_ZIZI_JD"
        three.milestoneId == "IRON-MS-1"
        three.milestoneName == "Beta"
        three.labelText == "UI"
        three.typeIcon == "sym_o_new_releases"
        three.projectName == "IronStone Projects"
        three.parentName == "Work item tree view"
        three.url == "/qapps/Projects/WorkItems/WorkItemDetail?workEffortId=IRON-3"
        three.canUpdate
        // the epic's roll-up: its subtree's 6 + 8 + 5 hours, 1 of 4 done
        const epic = found.top.rowList.find((row) => row.workEffortId === "IRON-1")
        epic.childCount == 2
        epic.totalEstimatedText == "19"
        epic.doneOfTotal == "1/4"
    },
})

feature("Employees see their member and organization-visible projects; the Work group project HIRE stays private", {
    when() {
        return { joe: as("joe.developer", () => idsOf(rows({ list: "all" }))), bob: as("bob.developer", () => idsOf(rows({ list: "all" }))),
            joeOptions: as("joe.developer", () => sys(() => call("ironstone.projects.WorkItemServices.get#ProjectOptions", {}).projectList.map((option) => option.key))) }
    },
    then({ joe, bob, joeOptions }) {
        joe.includes("IRON-3")
        joe.includes("ACME-3")
        !joe.includes("HIRE-1")
        bob.includes("IRON-9")
        bob.includes("ACME-1")
        !bob.includes("HIRE-1")
        joeOptions.includes("IRON")
        !joeOptions.includes("HIRE")
    },
})

feature("the list renders in qvt with the chips and counts, the four views, the peek pane, the find, the saved finds and the quick-add row", {
    when() {
        // The export uses the same decorated rows, with scalar values rather than the editable/chip widgets.
        const exportId = "BOSS_TEST_CSV_WORK"
        sys(() => call("mantle.work.TaskServices.create#Task", {workEffortId: exportId, rootWorkEffortId: "IRON",
            workEffortName: 'BOSS_TEST "quoted", export', purposeEnumId: "WepTask", priority: 4,
            estimatedCompletionDate: ec.l10n.parseTimestamp("2026-11-30 12:00:00", "yyyy-MM-dd HH:mm:ss")}))
        const csv = ec.screen.makeTest().rootScreen(webroot).renderMode("csv")
            .render("apps/Projects/WorkItems", {text: exportId, list: "all", lastStandalone: "true"}, null)
        const exported = {status: csv.status, errors: csv.errorMessages.join(" | "), output: String(csv.output || "")}
        ec.message.clearErrors()
        sys(() => call("update#mantle.work.effort.WorkEffort", {workEffortId: exportId, statusId: "WeCancelled"}))
        return { list: render("apps/Projects/WorkItems", {text: "IRON-3"}),
            project: render("apps/Projects/Projects/ProjectDetail/WorkItems", {workEffortId: "IRON", text: "IRON-10", list: "all"}),
            joe: as("joe.developer", () => render("apps/Projects/WorkItems", { list: "all" })),
            menu: ec.screen.makeTest().rootScreen(webroot).render("menuData/apps/Projects/WorkItems", {}, null).output, exported }
    },
    then({ list, project, joe, menu, exported }) {
        list.status == 200
        list.errors == ""
        !list.broken
        list.output.includes("Assigned to me")
        list.output.includes("Recently changed")
        list.output.includes("Add a work item")
        list.output.includes("IRON-3")
        list.output.includes("Expand and collapse rows")
        // the views, the tree's parent and roll-ups, the board's group fields, the peek pane
        list.output.includes("'parentField':'parentWorkEffortId'")
        list.output.includes("'groupField':'statusId'")
        list.output.includes("'field':'assigneePartyId'")
        list.output.includes("'field':'milestoneId'")
        list.output.includes("'rangeFind':true") || list.output.includes("rangeFind")
        list.output.includes("WorkItemDetail")
        list.output.includes("Move to project")
        project.output.includes("IRON-10")
        !project.output.includes("ACME-1")
        // Clear the find in both existing renders; the embedded list keeps only its fixed project context.
        const clearTargets = (output) => Array.from(output.matchAll(/<m-link\b[^>]*href=["']([^"']+)["'][^>]*>Clear filters<\/m-link>/g), (match) =>
            Object.fromEntries((match[1].replace(/&amp;/g, "&").split("?")[1] || "").split("&").filter(Boolean)
                .map((part) => part.split("=").map(decodeURIComponent))))
        const globalClear = clearTargets(list.output)
        const fixedClear = clearTargets(project.output)
        globalClear.length > 0
        fixedClear.length > 0
        globalClear.every((parameters) => parameters.list == "open" && !parameters.text && !parameters.rootWorkEffortId)
        fixedClear.every((parameters) => parameters.list == "all" && parameters.workEffortId == "IRON" && parameters.rootWorkEffortId == "IRON" && !parameters.text)
        joe.status == 200
        !joe.output.includes("HIRE-1")
        // the seeded saved finds of the Projects groups
        menu.includes("Open bugs")
        menu.includes("In review")
        exported.status == 200
        exported.errors == ""
        exported.output.includes('BOSS_TEST_CSV_WORK,"BOSS_TEST ""quoted"", export",Task,In Planning,4,')
        // a calendar date, not "Today" or a yearless "Nov 30"
        exported.output.includes("2026-11-30")
        !exported.output.includes("<q-chip")
        !exported.output.includes("WeInPlanning")
    },
})

feature("the quick-add row makes a work item in a project the user is on, numbered from the project's key; one the user is not on is refused", {
    allowMessageErrors: true,
    when() {
        const added = post("WorkItems/List/quickAdd", { workEffortName: "BOSS_TEST Quick work item", projectId: "IRON", purposeEnumId: "WepFix",
            assignToPartyId: "ORG_ZIZI_JD", keep: keep() })
        const item = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Quick work item" })[0] || null
        made.quick = item ? item.workEffortId : null
        const refused = as("joe.developer", () => post("WorkItems/List/quickAdd", { workEffortName: "BOSS_TEST Not on HIRE", projectId: "HIRE", keep: keep() }))
        return { added, item, refused, reporter: item ? current("mantle.work.effort.WorkEffortParty", { workEffortId: item.workEffortId, roleTypeId: "Reporter" }) : [],
            assignee: item ? current("mantle.work.effort.WorkEffortParty", { workEffortId: item.workEffortId, roleTypeId: "Assignee" }) : [],
            notMade: all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Not on HIRE" }).length,
            notified: item ? all("moqui.security.user.NotificationMessage", { topic: "WorkItemAssigned" }).filter((row) => String(row.messageJson).includes(item.workEffortId)).length : 0 }
    },
    then({ added, item, refused, reporter, assignee, notMade, notified }) {
        added.errors == ""
        item != null
        /^IRON-\d+$/.test(item.workEffortId)
        item.rootWorkEffortId == "IRON"
        item.parentWorkEffortId == null
        item.purposeEnumId == "WepFix"
        item.visibilityEnumId == "WevWorkGroup"
        item.ownerPartyId == "EX_JOHN_DOE"
        Number(String(item.sequenceNum)) > 4000
        reporter.length == 1
        assignee[0].partyId == "ORG_ZIZI_JD"
        notified == 1
        refused.errors.includes("You may not add work items to project HIRE")
        notMade == 0
    },
})

feature("in-place edits, the board's moves (the status along the flow, the assignee, the milestone) and the calendar's due date", {
    when() {
        const id = made.quick
        const priority = post("WorkItems/List/updateField", { workEffortId: id, field: "priority", value: "2" })
        const loaded = post("WorkItems/List/fieldValue", { workEffortId: id, field: "priority" })
        const begun = post("WorkItems/List/moveCard", { workEffortId: id, groupField: "statusId", statusId: "WeInProgress" })
        const toBob = post("WorkItems/List/moveCard", { workEffortId: id, groupField: "assigneePartyId", assigneePartyId: "ORG_ZIZI_BD" })
        const inBeta = post("WorkItems/List/moveCard", { workEffortId: id, groupField: "milestoneId", milestoneId: "IRON-MS-1" })
        const due = post("WorkItems/List/moveDue", { workEffortId: id, estimatedCompletionDate: "2026-12-01" })
        return { priority, loaded, begun, toBob, inBeta, due, item: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).map((row) => row.partyId),
            milestones: current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: id, workEffortAssocTypeEnumId: "WeatMilestone" }).map((row) => row.workEffortId) }
    },
    then({ priority, loaded, begun, toBob, inBeta, due, item, assignees, milestones }) {
        priority.errors == ""
        priority.json.valueText == "High (2)"
        loaded.json.value == "2"
        begun.errors == ""
        toBob.errors == ""
        inBeta.errors == ""
        due.errors == ""
        item.statusId == "WeInProgress"
        item.priority == 2
        dayOf(item.estimatedCompletionDate) == "2026-12-01"
        assignees == ["ORG_ZIZI_BD"]
        milestones == ["IRON-MS-1"]
    },
})

feature("the tree: a level through the form request, the ancestors of a match, and a move under another item and back", {
    allowMessageErrors: true,
    when() {
        const level = post("WorkItems/List/actions/WorkItemList", { parentWorkEffortId: "IRON-6", list: "all", view: "tree" }, "get")
        const ancestors = post("WorkItems/List/workItemAncestors", { ids: "IRON-2" }, "get")
        const deepAncestors = post("WorkItems/List/workItemAncestors", { ids: "IRON-3" }, "get")
        const moved = post("WorkItems/List/moveWorkItem", { workEffortId: made.quick, parentWorkEffortId: "IRON-6", previousSiblingId: "IRON-7" })
        const after = one("mantle.work.effort.WorkEffort", { workEffortId: made.quick })
        const intoOwn = post("WorkItems/List/moveWorkItem", { workEffortId: "IRON-1", parentWorkEffortId: "IRON-3" })
        const back = post("WorkItems/List/moveWorkItem", { workEffortId: made.quick, parentWorkEffortId: "", previousSiblingId: "IRON-10" })
        return { level, ancestors, deepAncestors, moved, after, intoOwn, back, backItem: one("mantle.work.effort.WorkEffort", { workEffortId: made.quick }) }
    },
    then({ level, ancestors, deepAncestors, moved, after, intoOwn, back, backItem }) {
        level.status == 200
        level.output.includes("IRON-7")
        level.output.includes("IRON-8")
        !level.output.includes("IRON-3")
        ancestors.json.workItemRows.map((row) => row.workEffortId) == ["IRON-1", "IRON-2"]
        deepAncestors.json.workItemRows.map((row) => row.workEffortId) == ["IRON-1", "IRON-2", "IRON-3"]
        deepAncestors.json.workItemRows[0].totalEstimatedText == "19"
        moved.errors == ""
        after.parentWorkEffortId == "IRON-6"
        intoOwn.errors.includes("cannot go under itself or one of its sub-items")
        back.errors == ""
        backItem.parentWorkEffortId == null
    },
})

feature("the bulk changes take each selected item on its own: one Joe may not change is skipped and named, the others are changed", {
    when() {
        const labelled = post("WorkItems/List/bulkAction", { bulk: "label", selectedIds: `${made.quick},IRON-10`, value: "BOSS_DEMO_LBL_DOCS", keep: keep() })
        const unlabelled = post("WorkItems/List/bulkAction", { bulk: "unlabel", selectedIds: "IRON-10", value: "BOSS_DEMO_LBL_DOCS", keep: keep() })
        const joePriority = as("joe.developer", () => post("WorkItems/List/bulkAction", { bulk: "priority", selectedIds: `${made.quick},HIRE-1`, value: "7", keep: keep() }))
        // a parent chosen before its sub-item: the sub-item goes first; Bob, who has both, gets one notice of them
        const make = (more) => call("mantle.work.TaskServices.create#Task", Object.assign({ rootWorkEffortId: "IRON", assignToPartyId: "ORG_ZIZI_BD" }, more)).workEffortId
        const [parent, child] = sys(() => { const top = make({ workEffortName: "BOSS_TEST Parent" }); return [top, make({ workEffortName: "BOSS_TEST Part", parentWorkEffortId: top })] })
        const cancelled = post("WorkItems/List/bulkAction", { bulk: "status", selectedIds: `${parent},${child}`, value: "WeCancelled", keep: keep() })
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const notices = all("moqui.security.user.NotificationMessage", { topic: "WorkItemChanged" }).map((row) => Object.assign(JSON.parse(row.messageJson), { title: row.titleText }))
            .filter((row) => JSON.stringify(row).includes("BOSS_TEST Part"))
        return { notices, labelled, unlabelled, joePriority, cancelled, both: [parent, child].map((id) => one("mantle.work.effort.WorkEffort", { workEffortId: id }).statusId), quick: one("mantle.work.effort.WorkEffort", { workEffortId: made.quick }),
            hire: one("mantle.work.effort.WorkEffort", { workEffortId: "HIRE-1" }),
            quickLabels: all("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: made.quick }).map((row) => row.workEffortCategoryId),
            tenLabels: all("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: "IRON-10" }).map((row) => row.workEffortCategoryId) }
    },
    allowMessageErrors: true,
    then({ notices, labelled, unlabelled, joePriority, cancelled, both, quick, hire, quickLabels, tenLabels }) {
        notices.map((row) => [row.itemCount, row.itemList.map((item) => item.workEffortName).join()]) == [[2, "BOSS_TEST Part,BOSS_TEST Parent"]]
        notices[0].title.startsWith("John Doe changed 2 work items: ")
        labelled.errors == ""
        unlabelled.errors == ""
        quickLabels == ["BOSS_DEMO_LBL_DOCS"]
        tenLabels == []
        joePriority.errors == ""
        cancelled.errors == ""
        both == ["WeCancelled", "WeCancelled"]
        quick.priority == 7
        hire.priority == 5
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
        afterConflict.item.workEffortName == "BOSS_TEST Quick work item"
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
        newest.bodyHtml.includes("<strong>Title</strong>: BOSS_TEST Quick work item → BOSS_TEST Edited")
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

feature("QuickCreate's work item in the project of the screen context; QuickTime logs time (P6a); the project kind is the managers' QuickProject", {
    allowMessageErrors: true,
    when() {
        const forms = { workItem: render("apps/Projects/QuickCreate", { kind: "workItem", recordEntity: "mantle.work.effort.WorkEffort", recordId: "ACME" }),
            time: render("apps/Projects/QuickCreate", { kind: "time" }), project: render("apps/Projects/QuickProject", {}),
            teamProject: as("joe.developer", () => render("apps/Projects/QuickProject", {})) }
        const created = post("QuickCreate/createWorkItem", { rootWorkEffortId: "ACME", workEffortName: "BOSS_TEST Quick create item", purposeEnumId: "WepTask",
            assignToMe: "Y", priority: "2", estimatedCompletionDate: "2026-11-30", recordEntity: "mantle.party.Party", recordId: "ORG_ACME" })
        const item = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Quick create item" })[0] || null
        const project = post("QuickProject/createProject", { workEffortName: "BOSS_TEST Quick project", workEffortId: "bqp", clientPartyId: "ORG_ACME" })
        const byJoe = as("joe.developer", () => sys(() => {
            try { call("ironstone.projects.WorkItemServices.create#QuickProject", { workEffortName: "BOSS_TEST Joe project", workEffortId: "BQJ" }); return null }
            catch (err) { ec.message.clearErrors(); return String(err.message) }
        }))
        return { forms, created, item, records: item ? all("mantle.work.effort.WorkEffortRecord", { workEffortId: item.workEffortId }) : [],
            assignees: item ? current("mantle.work.effort.WorkEffortParty", { workEffortId: item.workEffortId, roleTypeId: "Assignee" }).map((row) => row.partyId) : [],
            project, newProject: one("mantle.work.effort.WorkEffort", { workEffortId: "BQP" }), byJoe,
            managers: current("mantle.work.effort.WorkEffortParty", { workEffortId: "BQP", roleTypeId: "ProjectManager" }).map((row) => row.partyId),
            customers: current("mantle.work.effort.WorkEffortParty", { workEffortId: "BQP", roleTypeId: "Customer" }).map((row) => row.partyId) }
    },
    then({ forms, created, item, records, assignees, project, newProject, byJoe, managers, customers }) {
        forms.workItem.status == 200
        forms.workItem.errors == ""
        forms.workItem.output.includes("QuickWorkItem")
        forms.workItem.output.includes("Acme customer portal")
        forms.time.output.includes("QuickTime")
        forms.time.output.includes("Log time")
        forms.project.status == 200
        forms.project.output.includes("QuickProject")
        forms.teamProject.errors.includes("not authorized")
        created.errors == ""
        created.json.url.startsWith("/qapps/Projects/WorkItems/WorkItemDetail?workEffortId=ACME-")
        item.rootWorkEffortId == "ACME"
        item.priority == 2
        records.length == 1
        records[0].recordId == "ORG_ACME"
        assignees == ["EX_JOHN_DOE"]
        project.errors == ""
        newProject.workEffortName == "BOSS_TEST Quick project"
        newProject.visibilityEnumId == "WevGeneral"
        newProject.purposeEnumId == "WepPrClient"
        managers.includes("EX_JOHN_DOE")
        customers == ["ORG_ACME"]
        byJoe.includes("not authorized for AT_SERVICE [ironstone.projects.ProjectServices.create#NewProject]")
        one("mantle.work.effort.WorkEffort", { workEffortId: "BQJ" }) == null
    },
})
