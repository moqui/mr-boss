// Projects WorkItems and QuickCreate (screen/Projects/WorkItems/List.xml, screen/Projects/QuickCreate.xml and QuickProject.xml,
// service/ironstone/projects/WorkItemServices.xml; design-projects.md §5 WorkItems, §3 QuickCreate; impl-projects.md P2) on the
// Projects demo (data/demo/30Projects.xml: IRON on the development flow with a tree, ACME, HIRE only john.doe is on):
// the smart lists and the find, each row decorated with its roll-up; the projects a user sees (Joe Developer not HIRE,
// impl-projects.md F1); the list in qvt with its views, peek pane and saved finds; the quick-add row; the in-place edits,
// the board (status along the flow, assignee, milestone), the calendar and the tree (a level, the ancestors, a move); the
// bulk changes, each item on its own; QuickCreate's work item and the managers' QuickProject (F8, F10). The save of the whole
// form and the sprints are WorkItemSaves' to test. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItems
const {render, post, sys, ask, pageOf, as, one, all, current, rows, idsOf, keep, dayOf} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const made = {}
const dayText = (days) => ec.l10n.format(new Date(Date.now() + days * 86400000), "yyyy-MM-dd")

spec({
    setupSpec() { login("john.doe") },
})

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

// the filters of the find, each with how many of the 510 items of the project below it finds; list all but where it is given
const FILTERS = [
    [{assigneePartyId: "me"}, 1], [{assigneePartyId: "me", assigneePartyId_not: "Y"}, 509], [{assigneePartyId: "_none"}, 508], [{assigneePartyId: "_any"}, 2],
    [{assigneePartyId: "ORG_ZIZI_JD,_none"}, 510], [{reporterPartyId: "me"}, 1], [{reporterPartyId: "me", reporterPartyId_not: "Y"}, 509],
    [{releaseId: "next"}, 5], [{releaseId: "BCNT-R1,BCNT-R2"}, 7], [{releaseId: "BCNT-R1", releaseId_not: "Y"}, 505], [{releaseId: "_none"}, 503], [{releaseId: "_any"}, 7],
    [{releaseId: "_none", releaseId_not: "Y"}, 7], [{milestoneId: "_any"}, 0], [{statusId: "WeComplete", list: "open"}, 10], [{statusId: "WeInProgress", statusId_not: "Y", list: "open"}, 0],
    [{resolutionEnumId: "WerCompleted"}, 3], [{resolutionEnumId: "WerCompleted", resolutionEnumId_not: "Y"}, 507], [{resolutionEnumId: "_none"}, 507],
    [{labelId: "BOSS_DEMO_LBL_UI"}, 1], [{labelId: "_none"}, 509], [{labelId: "_any"}, 1], [{labelId: "_none", labelId_not: "Y"}, 1],
    [{priorityBand: "normal"}, 510], [{priorityBand: "high,5"}, 510], [{priorityBand: "5", priorityBand_not: "Y"}, 0], [{visibilityEnumId: "WevRestricted"}, 1],
    [{workEffortName: "counted 50", workEffortName_op: "contains"}, 11], [{workEffortName: "counted 50", workEffortName_op: "contains", workEffortName_not: "Y"}, 499],
    [{workEffortName: "boss_test counted 5", workEffortName_op: "begins", workEffortName_ic: "Y"}, 22], [{workEffortName: "BOSS_TEST counted 5", workEffortName_op: "equals"}, 1],
    [{description_op: "empty"}, 510], [{description_op: "empty", description_not: "Y"}, 0],
    [{due_from: dayText(-4), due_thru: dayText(-2)}, 2], [{without: "due"}, 508], [{without: "due", without_not: "Y"}, 2], [{without: "start,estimate"}, 509],
    [{start_from: dayText(0)}, 1], [{created_period: "30d", created_poffset: "-1"}, 1], [{updated_period: "7d"}, 510], [{closed_period: "7d", closed_poffset: "-1"}, 5], [{percent_from: "100"}, 10], [{percent_from: "50", percent_thru: "70"}, 500],
    [{estimate_from: "2"}, 0], [{estimate_from: "1", estimate_thru: "1.5"}, 510], [{topLevel: "Y"}, 400], [{underWorkEffortId: "BCNT-1"}, 110], [{recurring: "Y"}, 0],
    [{releaseId: "BCNT-R1", labelId: "BOSS_DEMO_LBL_UI", priorityBand: "5"}, 1],
]
feature("counts, sums, filters, groups and rows are of every item of the find the user sees, an item with two assignees once; an export has them all and the board 500", {
    when() {
        const FIND = "projects.WorkItemServices.find#WorkItems"
        const projectId = "BCNT"
        // straight to the tables: an item each through its service is slow
        const sql = (text) => sys(() => ec.entity.runSqlStatement("transactional", text, 1))
        const effort = "INSERT INTO work_effort (work_effort_id, root_work_effort_id, work_effort_name, work_effort_type_enum_id, status_id, visibility_enum_id, last_updated_stamp"
        sql(`${effort}, organization_party_id) VALUES ('${projectId}', '${projectId}', 'BOSS_TEST counts', 'WetProject', 'WeInProgress', 'WevWorkGroup', now(), 'ORG_ZIZI_SERVICES')`)
        sql(`${effort}, parent_work_effort_id, priority, estimated_work_time, remaining_work_time, actual_work_time, estimated_completion_date) SELECT '${projectId}-' || i, '${projectId}',
            'BOSS_TEST counted ' || i, 'WetTask', CASE WHEN i <= 10 THEN 'WeComplete' ELSE 'WeInProgress' END, CASE WHEN i = 20 THEN 'WevRestricted' ELSE 'WevWorkGroup' END, now(),
            CASE WHEN i > 400 THEN '${projectId}-1' END, 5, 1.5, 0.5, 1, CASE WHEN i IN (15, 16) THEN now() - interval '3 days' END FROM generate_series(1, 510) i`)
        sql(`UPDATE work_effort SET actual_completion_date = CASE WHEN work_effort_id <= '${projectId}-5' AND length(work_effort_id) = 6 THEN now() - interval '1 day' END,
            resolution_enum_id = CASE WHEN work_effort_id IN ('${projectId}-1', '${projectId}-2', '${projectId}-3') THEN 'WerCompleted' END,
            estimated_start_date = CASE WHEN work_effort_id = '${projectId}-30' THEN now() + interval '1 day' END, created_date = CASE WHEN work_effort_id = '${projectId}-50' THEN now() - interval '10 days' END,
            owner_party_id = CASE WHEN work_effort_id = '${projectId}-60' THEN 'EX_JOHN_DOE' END WHERE root_work_effort_id = '${projectId}' AND work_effort_type_enum_id = 'WetTask'`)
        // the release that is due first is not the first by its name or id; items 21 to 25 are in it, 26 and 27 in the other
        sql(`${effort}, estimated_completion_date) VALUES ('${projectId}-R1', '${projectId}', 'BOSS_TEST z', 'WetRelease', 'WeInPlanning', NULL, now(), now() + interval '10 days'),
            ('${projectId}-R2', '${projectId}', 'BOSS_TEST a', 'WetRelease', 'WeInPlanning', NULL, now(), now() + interval '40 days'),
            ('${projectId}-R0', '${projectId}', 'BOSS_TEST b', 'WetRelease', 'WeComplete', NULL, now(), now() + interval '1 day')`)
        sql(`INSERT INTO work_effort_assoc (work_effort_assoc_id, work_effort_id, to_work_effort_id, work_effort_assoc_type_enum_id, from_date) SELECT '${projectId}' || i, '${projectId}-R' || CASE WHEN i > 25 THEN 2 ELSE 1 END,
            '${projectId}-' || i, 'WeatRelease', now() - interval '1 day' FROM generate_series(21, 27) i`)
        sql(`INSERT INTO work_effort_category_appl (work_effort_id, work_effort_category_id) VALUES ('${projectId}-21', 'BOSS_DEMO_LBL_UI')`)
        // the last two have none: one declined, the other is off it
        sql(`INSERT INTO work_effort_party (work_effort_party_id, work_effort_id, party_id, role_type_id, from_date, status_id, thru_date) SELECT '${projectId}' || n, '${projectId}' || item, party,
            role, now() - interval '1 day', status, thru FROM (VALUES (1, '', 'EX_JOHN_DOE', 'ProjectManager', 'WeptAssigned', NULL), (2, '', 'ORG_ZIZI_JD', 'Programmer', 'WeptAssigned', NULL),
            (3, '-11', 'EX_JOHN_DOE', 'Assignee', 'WeptAssigned', NULL), (4, '-11', 'ORG_ZIZI_JD', 'Assignee', 'WeptAssigned', NULL), (5, '-12', 'ORG_ZIZI_JD', 'Assignee', NULL, NULL),
            (6, '-13', 'ORG_ZIZI_JD', 'Assignee', 'WeptDeclined', NULL), (7, '-14', 'ORG_ZIZI_JD', 'Assignee', 'WeptAssigned', now() - interval '1 hour')) people (n, item, party, role, status, thru)`)
        const told = (parameters) => {
            const out = ask(FIND, {rootWorkEffortId: projectId, ...parameters})
            return {rows: out.rowCount, given: out.rowList.length, ...out.totals, ...out.counts, first: out.rowList.map((row) => row.workEffortId)}
        }
        try {
            const csv = render("apps/Projects/WorkItems", {rootWorkEffortId: projectId, list: "all", orderByField: "-workEffortName", renderMode: "csv", pageNoLimit: "true"}, "csv").output
            return {
                manager: told({}), all: told({list: "all"}), mine: told({list: "mine"}),
                found: FILTERS.map(([filters]) => told({list: "all", withCounts: false, pageSize: 1, fields: "workEffortName", ...(filters.list ? {list: filters.list} : {}), filters}).rows),
                // a page that ends one group and begins the next, and the groups' own order
                byRelease: ask(FIND, {rootWorkEffortId: projectId, list: "all", groupBy: "releaseId", orderByField: "-workEffortId", pageSize: 6}),
                byAssignee: ask(FIND, {rootWorkEffortId: projectId, list: "all", groupBy: "assigneePartyId", pageSize: 3, pageIndex: 0}),
                sorted: told({list: "all", orderByField: "statusId,-workEffortName,priority,workEffortId", pageSize: 2}).first,
                parts: pageOf(projectId + "-1", "Projects", {shownSubItems: 100}).subItems,
                board: told({list: "all", pageNoLimit: true, maxRows: 500, fields: "workEffortName"}),
                lines: csv.split("\n").filter((line) => line.startsWith(projectId)).map((line) => line.split(",")[0]),
                ...as("joe.developer", () => ({joe: told({}), joesOwn: told({list: "mine"}), joeAssigned: told({assigneePartyId: "ORG_ZIZI_JD,EX_JOHN_DOE"})})),
                stranger: as("bob.developer", () => told({list: "all"})),
            }
        } finally {
            for (const table of ["work_effort_party", "work_effort_assoc", "work_effort_category_appl"]) sql(`DELETE FROM ${table} WHERE work_effort_id LIKE '${projectId}%'`)
            sql(`DELETE FROM work_effort WHERE root_work_effort_id = '${projectId}'`)
        }
    },
    then({manager, all, mine, found, byRelease, byAssignee, sorted, parts, board, lines, joe, joesOwn, joeAssigned, stranger}) {
        // 500 open and 10 done; Joe does not see the restricted one
        manager.rows == 500
        manager.given == 25
        [manager.all, manager.open, manager.done, manager.mine, manager.unassigned, manager.overdue] == [510, 500, 10, 1, 498, 2]
        [manager.estimatedText, manager.remainingText, manager.actualText] == ["750", "250", "500"]
        [all.rows, all.estimatedText] == [510, "765"]
        mine.first == ["BCNT-11"]
        FILTERS.map(([filters, count], index) => ({...filters, count: found[index]})).filter((entry, index) => entry.count !== FILTERS[index][1]) == []
        byRelease.groupList.map(({text, count, value, param, estimatedText}) => [text, count, value, param, estimatedText]) ==
            [["BOSS_TEST z", 5, "BCNT-R1", "releaseId", "7.5"], ["BOSS_TEST a", 2, "BCNT-R2", "releaseId", "3"], ["No release", 503, "_none", "releaseId", "754.5"]]
        byRelease.rowList.map((row) => row.workEffortId) == ["BCNT-25", "BCNT-24", "BCNT-23", "BCNT-22", "BCNT-21", "BCNT-27"]
        byAssignee.groupList.map(({text, count}) => [text, count]) == [["Joe Developer", 1], ["John Doe", 1], ["Nobody", 508]]
        sorted == ["BCNT-9", "BCNT-8"]
        [joe.all, joe.open, joe.mine, joe.unassigned, joe.estimatedText] == [509, 499, 2, 497, "748.5"]
        joesOwn.first == ["BCNT-11", "BCNT-12"]
        [joeAssigned.rows, joeAssigned.estimatedText] == [2, "3"]
        [stranger.rows, stranger.all, stranger.given] == [0, 0, 0]
        [board.rows, board.given] == [510, 500]
        [parts.total, parts.list.length, parts.next, parts.moreText] == [110, 100, 200, "Show all 110"]
        [lines.length, new Set(lines).size, lines[0], lines[509]] == [510, 510, "BCNT-99", "BCNT-1"]
    },
})

feature("Employees see their member and organization-visible projects; the Work group project HIRE stays private", {
    when() {
        return { joe: as("joe.developer", () => idsOf(rows({ list: "all" }))), bob: as("bob.developer", () => idsOf(rows({ list: "all" }))),
            // the drop-downs of the find, and the names of what a link's find holds
            ...as("joe.developer", () => {
                const options = (field, more) => ask("projects.WorkItemServices.search#WorkItemFindOptions", {field, ...more}).optionList
                return {joeOptions: options("rootWorkEffortId").map((option) => option.value), joeWords: options("rootWorkEffortId", {term: "ironstone"}), joePlans: options("milestoneId", {rootWorkEffortId: "HIRE", use: "change"}).map(({value}) => value),
                    joeChosen: ["IRON", "HIRE"].map((rootWorkEffortId) => ask("projects.WorkItemServices.find#WorkItems", {rootWorkEffortId, releaseId: "IRON-REL-1", list: "all"}).chosen)}
            }) }
    },
    then({ joe, bob, joeOptions, joeWords, joePlans, joeChosen }) {
        joe.includes("IRON-3")
        joe.includes("ACME-3")
        !joe.includes("HIRE-1")
        bob.includes("IRON-9")
        bob.includes("ACME-1")
        !bob.includes("HIRE-1")
        joeOptions.includes("IRON")
        !joeOptions.includes("HIRE")
        joeWords.map((option) => option.value).sort() == ["IRON", "SUPP"]
        joePlans == ["_none"]
        joeChosen[0].rootWorkEffortId == [{key: "IRON", text: "IronStone Projects"}]
        joeChosen[1].rootWorkEffortId == [{key: "HIRE", text: "HIRE"}]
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
        return { list: render("apps/Projects/WorkItems", {text: "IRON-3", groupBy: "statusId", releaseId: "IRON-REL-1,_any"}),
            narrowed: post("WorkItems/List/narrow", {keep: keep({text: "tree", list: "mine", labelId: "BOSS_DEMO_LBL_UI", other: "x"}), purposeEnumId: "WepFix|WepTask", text: ""}).location,
            project: render("apps/Projects/Projects/ProjectDetail/WorkItems", {workEffortId: "IRON", text: "IRON-10", list: "all"}),
            joe: as("joe.developer", () => render("apps/Projects/WorkItems", { list: "all" })),
            menu: ec.screen.makeTest().rootScreen(webroot).render("menuData/apps/Projects/WorkItems", {}, null).output, exported }
    },
    then({ list, narrowed, project, joe, menu, exported }) {
        list.status == 200
        list.errors == ""
        !list.broken
        list.output.includes("Assigned to me")
        list.output.includes("Recently changed")
        list.output.includes("Add a work item")
        list.output.includes("IRON-3")
        list.output.includes("Expand and collapse rows")
        // the find bar, with several values as one, and the strip of groups
        list.output.includes("2 releases")
        list.output.includes("In Review · 1")
        narrowed.split("?")[1].split("&").sort() == ["labelId=BOSS_DEMO_LBL_UI", "list=mine", "purposeEnumId=WepFix%2CWepTask"]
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
        menu.includes("My bugs, next release")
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

feature("in-place edits, the board's moves (the status along the flow, the assignee, the milestone) and the calendar's due date, by the rules of the item's page", {
    allowMessageErrors: true,
    when() {
        const id = made.quick
        const set = (field, value, currentValue) => post("WorkItems/List/updateField", { workEffortId: id, field, value, currentValue })
        const priority = set("priority", "2", String(one("mantle.work.effort.WorkEffort", { workEffortId: id }).priority))
        const loaded = post("WorkItems/List/fieldValue", { workEffortId: id, field: "priority" })
        const begin = set("status", "WeInProgress", "WeInPlanning")
        const hold = set("status", "WeOnHold", "WeInProgress")
        const toJohn = set("assignees", "EX_JOHN_DOE", "ORG_ZIZI_JD")
        // from a page that showed another value
        const stale = set("priority", "9", "7").errors
        const begun = post("WorkItems/List/moveCard", { workEffortId: id, groupField: "statusId", statusId: "WeInProgress" })
        const toBob = post("WorkItems/List/moveCard", { workEffortId: id, groupField: "assigneePartyId", assigneePartyId: "ORG_ZIZI_BD" })
        const inBeta = post("WorkItems/List/moveCard", { workEffortId: id, groupField: "milestoneId", milestoneId: "IRON-MS-1" })
        const due = post("WorkItems/List/moveDue", { workEffortId: id, estimatedCompletionDate: "2026-12-01" })
        // it starts on that day, so it is not due before it; with two people on it, a card is not put on one in the place of both
        const update = (values) => sys(() => call("ironstone.projects.WorkItemServices.update#WorkItem", { workEffortId: id, values }))
        update({ start: "2026-12-01", assignees: "ORG_ZIZI_BD,ORG_ZIZI_JD" })
        const refused = [set("due", "2026-11-30", "2026-12-01"), post("WorkItems/List/moveDue", { workEffortId: id, estimatedCompletionDate: "2026-11-30" }),
            post("WorkItems/List/moveCard", { workEffortId: id, groupField: "assigneePartyId", assigneePartyId: "EX_JOHN_DOE" })].map(({ errors }) => errors)
        const both = current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).length
        update({ start: "", assignees: "ORG_ZIZI_BD" })
        return { priority, inPlace: [begin, hold, toJohn].map(({ errors, json }) => errors || json.valueText), loaded, stale, begun, toBob, inBeta, due, refused, both, item: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).map((row) => row.partyId),
            milestones: current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: id, workEffortAssocTypeEnumId: "WeatMilestone" }).map((row) => row.workEffortId) }
    },
    then({ priority, inPlace, loaded, stale, begun, toBob, inBeta, due, refused, both, item, assignees, milestones }) {
        priority.errors == ""
        priority.json.valueText == "High (2)"
        inPlace == ["In Progress", "On Hold", "John Doe"]
        refused.map((errors) => ["before it starts", "Several people are assigned"].filter((text) => errors.includes(text)).join()) ==
            ["before it starts", "before it starts", "Several people are assigned"]
        both == 2
        stale.includes("Not saved, as this changed meanwhile: Priority")
        loaded.json.selected == "2"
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

feature("a bulk change saves fields, people, labels and a note on each selected item for itself, names those refused with why, and tells who is on them once", {
    when() {
        const bulk = (ids, fields) => post("WorkItems/List/bulkAction", { selectedIds: ids.join(), keep: keep({ list: "mine" }), ...fields })
        const make = (more) => call("mantle.work.TaskServices.create#Task", Object.assign({ rootWorkEffortId: "IRON", assignToPartyId: "ORG_ZIZI_BD", priority: 5 }, more)).workEffortId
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
        const mixed = joe({ workEffortIds: [made.quick, "HIRE-1", child], values: { priority: "2", resolution: "WerUnresolved" } })
        const refused = [{ values: { priority: "2" } }, { workEffortIds: "IRON-1" }, { workEffortIds: "IRON-1", values: { nothing: "1" } }, { workEffortIds: "IRON-1", action: "copyAll" },
            { workEffortIds: Array.from({ length: 201 }, (_, index) => "X-" + index), values: { priority: "2" } }, { workEffortIds: "IRON-1", action: "move" }].map((fields) => joe(fields).errors)
        const answer = as("joe.developer", () => bulk([made.quick, "HIRE-1"], { bulk: "edit", priority: "7" }))
        // the row's own values, which its menu's address has too, are no filters of the list it goes back to
        // many items run on: the user's own job, one at a time, whose state another user is not told
        const many = Array.from({ length: 25 }, (_, index) => "NONE-" + index).concat(parent)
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
        const timed = ["start", "stop"].map((timer) => post("WorkItems/List/rowTimer", { timedId: made.quick, timer, statusId: "WeInPlanning", releaseId: "IRON-REL-1", keep: keep({ list: "mine" }) }))
            .map(({ errors, location }) => [errors, location.split("?")[1]])
        return { second, stopped, others, ended, timed, edited, day, notices, afterEdit, again, afterClear, cancelled, both: state(), child, mixed, refused, answer, hire: one("mantle.work.effort.WorkEffort", { workEffortId: "HIRE-1" }).priority,
            quick: one("mantle.work.effort.WorkEffort", { workEffortId: made.quick }).priority, link: String(answer.location) }
    },
    allowMessageErrors: true,
    then({ second, stopped, others, ended, timed, edited, day, notices, afterEdit, again, afterClear, cancelled, both, child, mixed, refused, answer, hire, quick, link }) {
        edited.errors == ""
        const people = "ORG_ZIZI_BD,ORG_ZIZI_JD"
        afterEdit == [0, 1].map(() => `2|${day}||IRON-REL-1|${people}|BOSS_DEMO_LBL_DOCS,BOSS_DEMO_LBL_UI|WeInPlanning`)
        notices.map((row) => [row.itemCount, row.itemList.map((item) => item.workEffortName).join()]) == [[2, "BOSS_TEST Parent,BOSS_TEST Part"]]
        notices[0].title.startsWith("John Doe changed 2 work items: ")
        again == ""
        afterClear == [0, 1].map(() => "2||||ORG_ZIZI_JD|BOSS_DEMO_LBL_DOCS|WeInPlanning")
        cancelled == ""
        both == ["3|||||BOSS_DEMO_LBL_DOCS|WeCancelled", "2|||||BOSS_DEMO_LBL_DOCS|WeCancelled"]
        mixed.failures == [{ workEffortId: "HIRE-1", reason: "not available" }]
        [mixed.doneCount, mixed.sameCount, mixed.failedCount] == [1, 1, 1]
        mixed.message == "1 work item changed; 1 was so already; 1 not: HIRE-1: not available"
        refused.map((errors, index) => errors.includes(["Select one or more", "Choose what to change", "nothing is not a field", "copyAll is not a bulk change", "201 work items are selected: change 200", "Choose the project"][index])) ==
            [true, true, true, true, true, true]
        // the list again, with its find and a way to those that were not changed
        link.includes("list=mine")
        link.includes("notChanged=HIRE-1")
        [quick, hire] == [7, 5]
        timed == [["", "list=mine"], ["", "list=mine"]]
        second.includes("still running")
        [stopped.finished, stopped.failed, stopped.message] == [true, true, "The change stopped after 10 of 30 work items"]
        [others.finished, others.total, others.message] == [true, undefined, undefined]
        [ended.finished, ended.failed, ended.done, ended.total, ended.notChanged.length] == [true, false, 26, 26, 25]
        ended.message == "1 work item changed; 25 not: NONE-0, NONE-1, NONE-2, NONE-3, NONE-4 and 20 more: not available"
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
