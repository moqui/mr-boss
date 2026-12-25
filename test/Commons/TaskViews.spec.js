// Commons Tasks' changes of more than a row (screen/Commons/Tasks/List.xml, service/ironstone/commons/TaskServices.xml;
// design-drawers-commons.md §8): the bulk actions, a task put into a project or taken out of it, the list's board (a card moved
// to another status column, along the flow) and its calendar (a task moved to another day, a task added on an empty day, the
// tasks of the dates it shows).
// Authorization stays on, as for a browser request. Run: ./moq test mr-boss --spec TaskViews
const { commonsRoot, post, sys, as, asNobody, one, all, current, rows, idsOf, dayOf, keep, quickAdd, dayStart, dayText } =
    ec.resource.script("component://mr-boss/test/Commons/TaskSpecLib.js")
let tomorrowText, inThreeText

spec({
    setupSpec() {
        login("john.doe")
        tomorrowText = dayText(1); inThreeText = dayText(3)
    },
})

feature("the bulk actions take each selected task on its own: complete, reassign, set due, set priority, move to project", {
    when() {
        const ids = ["BOSS_TEST Bulk one", "BOSS_TEST Bulk two", "BOSS_TEST Bulk three"].map((name) => quickAdd(name, "", "all").id)
        const selected = ids.slice(0, 2).join(",")
        const due = post("Tasks/List/bulkAction", { bulk: "setDue", selectedTaskIds: selected, dueDate: tomorrowText, keep: keep() })
        const priority = post("Tasks/List/bulkAction", { bulk: "setPriority", selectedTaskIds: ids.join(","), priority: "8", keep: keep() })
        const moved = post("Tasks/List/bulkAction", { bulk: "moveToProject", selectedTaskIds: selected, projectId: "BOSS_DEMO_PROJECT", keep: keep() })
        // the watched task is not john.doe's to complete: it is skipped, the others are done
        const completed = post("Tasks/List/bulkAction", { bulk: "complete", selectedTaskIds: ids[0] + ",BOSS_DEMO_TASK_WATCH," + ids[1], keep: keep() })
        const reassigned = post("Tasks/List/bulkAction", { bulk: "reassign", selectedTaskIds: ids[2], assignToPartyId: "ORG_ZIZI_JD", keep: keep() })
        const outOfProject = post("Tasks/List/bulkAction", { bulk: "moveToProject", selectedTaskIds: ids[1], projectId: "", keep: keep() })
        const tasks = ids.map((id) => one("mantle.work.effort.WorkEffort", { workEffortId: id }))
        // a project of another organization is not offered for a task of the first one's, and refuses it in words
        const elsewhere = sys(() => call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_ELSEWHERE", workEffortTypeEnumId: "WetProject",
            workEffortName: "BOSS_TEST Elsewhere", statusId: "WeInPlanning", organizationPartyId: "ORG_ZIZI_RETAIL" }).workEffortId)
        const theirs = quickAdd("BOSS_TEST Bulk of ACME").id
        post("Tasks/List/bulkAction", { bulk: "moveToProject", selectedTaskIds: theirs, projectId: "ACME", keep: keep() })
        const options = ["ACME", elsewhere].map((key) => ({ key, text: key }))
        const { forItems } = ec.resource.script("component://mr-boss/service/ironstone/projects/ProjectAccess.js")
        const away = [[theirs], [theirs, ids[2]]].map((of) => forItems(options, of).map(({ key }) => key))
            .concat(sys(() => call("ironstone.commons.TaskServices.bulk#Tasks", { action: "moveToProject", workEffortIds: theirs, rootWorkEffortId: elsewhere }).failures[0].reason))
        return { due, priority, moved, completed, reassigned, outOfProject, tasks, away, watched: one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_TASK_WATCH" }),
            thirdAssignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: ids[2], roleTypeId: "Assignee" }).map((row) => row.partyId),
            done: idsOf(rows("done")) }
    },
    allowMessageErrors: true,
    then({ due, priority, moved, completed, reassigned, outOfProject, tasks, away, watched, thirdAssignees, done }) {
        due.errors == ""
        priority.errors == ""
        moved.errors == ""
        completed.errors == ""
        reassigned.errors == ""
        outOfProject.errors == ""
        dayOf(tasks[0].estimatedCompletionDate) == tomorrowText
        dayOf(tasks[1].estimatedCompletionDate) == tomorrowText
        tasks[2].estimatedCompletionDate == null
        tasks.every((task) => task.priority == 8)
        tasks[0].rootWorkEffortId == "BOSS_DEMO_PROJECT"
        tasks[1].rootWorkEffortId == null
        away.slice(0, 2) == [["ACME"], ["ACME", "BOSS_TEST_ELSEWHERE"]]
        /^Project BOSS_TEST_ELSEWHERE is of another organization; \d+ moves only to a project of its own$/.test(away[2])
        tasks[0].statusId == "WeComplete"
        tasks[1].statusId == "WeComplete"
        tasks[2].statusId == "WeInPlanning"
        watched.statusId != "WeComplete"
        thirdAssignees == ["ORG_ZIZI_JD"]
        done.includes(tasks[0].workEffortId)
    },
})

feature("tasks that duplicate each other, completed together: who is on them gets one notice of them all", {
    when() {
        const ids = ["BOSS_TEST Twin one", "BOSS_TEST Twin two"].map((name) => quickAdd(name).id)
        asNobody(() => {
            for (const workEffortId of ids) call("create#mantle.work.effort.WorkEffortParty", { workEffortId, partyId: "ORG_ZIZI_JD", roleTypeId: "Assignee", statusId: "WeptAssigned" })
            for (const [from, to] of [ids, [...ids].reverse()])
                call("create#mantle.work.effort.WorkEffortAssoc", { workEffortId: from, toWorkEffortId: to, workEffortAssocTypeEnumId: "WeatDuplicates" })
        })
        const completed = post("Tasks/List/bulkAction", { bulk: "complete", selectedTaskIds: ids.join(","), keep: keep() })
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const notices = all("moqui.security.user.NotificationMessage", { topic: "WorkItemChanged" }).map((row) => JSON.parse(row.messageJson))
                .filter((row) => (row.itemList || [row]).some((item) => ids.includes(item.workEffortId)) && row.authorName === "John Doe")
        return { completed, notices, statuses: ids.map((id) => one("mantle.work.effort.WorkEffort", { workEffortId: id }).statusId) }
    },
    then({ completed, notices, statuses }) {
        completed.errors == ""
        statuses == ["WeComplete", "WeComplete"]
        notices.map((row) => row.itemCount) == [2]
    },
})

// SEC-BOS-110: a task goes into a project, or out of one, only for a member of the project (or a Projects manager of one they see):
// joe sees a General project of his organization he is not on, and may neither add a task to it nor take one out of it
feature("a task goes into or out of a project only for a member of it: a General project joe is not on is refused (SEC-BOS-110)", {
    allowMessageErrors: true,
    when() {
        sys(() => {
            call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_GEN_PRJ", workEffortTypeEnumId: "WetProject", workEffortName: "BOSS_TEST General project",
                statusId: "WeInProgress", visibilityEnumId: "WevGeneral", ownerPartyId: "ORG_ZIZI_SERVICES" })
            call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_GEN_TASK", workEffortTypeEnumId: "WetTask", workEffortName: "BOSS_TEST General task",
                statusId: "WeInPlanning", rootWorkEffortId: "BOSS_TEST_GEN_PRJ", parentWorkEffortId: "BOSS_TEST_GEN_PRJ", ownerPartyId: "ORG_ZIZI_JD" })
            call("create#mantle.work.effort.WorkEffortParty", { workEffortId: "BOSS_TEST_GEN_TASK", partyId: "ORG_ZIZI_JD", roleTypeId: "Assignee",
                statusId: "WeptAssigned", fromDate: new Date(0) })
            // a task tree whose root is a task, no project: its sub-task needs no project rule
            call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_TREE_TOP", workEffortTypeEnumId: "WetTask", workEffortName: "BOSS_TEST Tree top",
                statusId: "WeInPlanning", ownerPartyId: "ORG_ZIZI_JD" })
            call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_TREE_CHILD", workEffortTypeEnumId: "WetTask", workEffortName: "BOSS_TEST Tree child",
                statusId: "WeInPlanning", rootWorkEffortId: "BOSS_TEST_TREE_TOP", parentWorkEffortId: "BOSS_TEST_TREE_TOP", ownerPartyId: "ORG_ZIZI_JD" })
        })
        const refusal = (run) => {
            let thrown = ""
            try { run() } catch (err) { thrown = String(err && err.message ? err.message : err) }
            const error = ec.message.getErrorsString() + thrown
            ec.message.clearErrors()
            return error
        }
        return as("joe.developer", () => ({
            added: post("Tasks/List/quickAdd", { workEffortName: "BOSS_TEST Into a general project", list: "all", rootWorkEffortId: "BOSS_TEST_GEN_PRJ" }),
            out: sys(() => call("ironstone.commons.TaskServices.bulk#Tasks", { action: "moveToProject", workEffortIds: "BOSS_TEST_GEN_TASK", rootWorkEffortId: null })),
            // Projects' bulk move checks the item's own project too, and a sub-task goes into the parent's project only for a member
            projectsOut: sys(() => call("ironstone.projects.WorkItemServices.bulk#WorkItems", { action: "move", workEffortIds: "BOSS_TEST_GEN_TASK",
                rootWorkEffortId: "BOSS_DEMO_PROJECT" })),
            subTask: refusal(() => sys(() => call("ironstone.commons.TaskServices.add#SubTask", { workEffortId: "BOSS_TEST_GEN_TASK", workEffortName: "BOSS_TEST Sub-task" }))),
            treeSubTask: refusal(() => sys(() => call("ironstone.commons.TaskServices.add#SubTask", { workEffortId: "BOSS_TEST_TREE_CHILD", workEffortName: "BOSS_TEST Tree sub-task" }))),
            projects: sys(() => call("ironstone.commons.TaskServices.get#ProjectOptions", {})),
            made: all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Into a general project" }).length,
            subTasks: all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Sub-task" }).length,
            task: one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_GEN_TASK" }),
        }))
    },
    then({ added, out, projectsOut, subTask, treeSubTask, projects, made, subTasks, task }) {
        treeSubTask == ""
        one("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Tree sub-task" })?.rootWorkEffortId == "BOSS_TEST_TREE_TOP"
        added.errors.includes("You may not add tasks to or take them out of project BOSS_TEST General project")
        out.failedCount == 1
        out.failures[0].reason.includes("You may not add tasks to or take them out of project BOSS_TEST General project")
        projectsOut.failedCount == 1
        projectsOut.failures[0].reason.includes("You may not add tasks to or take them out of project BOSS_TEST General project")
        subTask.includes("You may not add tasks to or take them out of project BOSS_TEST General project")
        made == 0
        subTasks == 0
        task.rootWorkEffortId == "BOSS_TEST_GEN_PRJ"
        !projects.projectList.map((option) => option.key).includes("BOSS_TEST_GEN_PRJ")
        // the find still filters by it
        projects.findProjectList.map((option) => option.key).includes("BOSS_TEST_GEN_PRJ")
    },
})

feature("the board moves a task's status along the flow and refuses a move the flow has not; the calendar moves its due day and adds a task on an empty day", {
    allowMessageErrors: true,
    when() {
        const task = quickAdd("BOSS_TEST Board card", tomorrowText, "week").id
        const status = () => one("mantle.work.effort.WorkEffort", { workEffortId: task }).statusId
        // the row as the views read it: the key, the group, the due day as a whole day
        const row = rows("week").rowList.find((entry) => entry.workEffortId === task)
        // In Planning to On Hold: the flow has no such step, so the card goes back
        const held = post("Tasks/List/moveTaskStatus", { workEffortId: task, toStatusId: "WeOnHold" })
        const afterHeld = status()
        const begun = post("Tasks/List/moveTaskStatus", { workEffortId: task, toStatusId: "WeInProgress" })
        const afterBegin = status()
        const completed = post("Tasks/List/moveTaskStatus", { workEffortId: task, toStatusId: "WeComplete" })
        const afterComplete = one("mantle.work.effort.WorkEffort", { workEffortId: task })
        // the calendar: to another day, as the in-place edit (the time of day stays)
        const moved = post("Tasks/List/moveTaskDue", { workEffortId: task, estimatedCompletionDate: inThreeText })
        const afterMove = one("mantle.work.effort.WorkEffort", { workEffortId: task })
        const added = post("Tasks/List/calendarAdd", { workEffortName: "BOSS_TEST Calendar add", estimatedCompletionDate: tomorrowText, dueAllDay: "Y", list: "all" })
        const addedTask = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Calendar add" })[0] || null
        return { row, held, afterHeld, begun, afterBegin, completed, afterComplete, moved, afterMove, added, addedTask,
            addedAssignees: addedTask ? current("mantle.work.effort.WorkEffortParty", { workEffortId: addedTask.workEffortId, roleTypeId: "Assignee" }) : [] }
    },
    then({ row, held, afterHeld, begun, afterBegin, completed, afterComplete, moved, afterMove, added, addedTask, addedAssignees }) {
        row.statusId == "WeInPlanning"
        row.estimatedCompletionDate == tomorrowText
        row.dueAllDay == "Y"
        row.workEffortName == "BOSS_TEST Board card"
        held.status == 400
        held.errors.includes("Status change not allowed from In Planning to On Hold")
        afterHeld == "WeInPlanning"
        begun.errors == ""
        begun.json.messageInfos[0].message == "BOSS_TEST Board card: In Progress"
        afterBegin == "WeInProgress"
        completed.errors == ""
        afterComplete.statusId == "WeComplete"
        afterComplete.resolutionEnumId == "WerCompleted"
        afterComplete.actualCompletionDate != null
        moved.errors == ""
        moved.json.messageInfos[0].message.includes("due " + inThreeText)
        dayOf(afterMove.estimatedCompletionDate) == inThreeText
        ec.l10n.format(afterMove.estimatedCompletionDate, "HH:mm") == "00:00"
        added.errors == ""
        addedTask != null
        dayOf(addedTask.estimatedCompletionDate) == tomorrowText
        addedTask.ownerPartyId == "EX_JOHN_DOE"
        addedAssignees.length == 1
    },
})

feature("the calendar asks for the tasks due on the dates it shows (range-find), so a task past the list's page shows in its range", {
    when() {
        // 26 tasks of john.doe's due a day apart from 400 days on: the list's page (25, by due) leaves out the last
        const ids = []
        for (let i = 0; i < 26; i++) ids.push(quickAdd(`BOSS_TEST Range ${String(i + 1).padStart(2, "0")}`, dayText(400 + i)).id)
        const last = ids[25]
        // the form request the calendar asks (the screen's actions, the list's rows as JSON), with the list's find and without
        const ask = (parameters) => {
            const str = ec.screen.makeTest().rootScreen(commonsRoot).render("Tasks/List/actions/Tasks", Object.assign({ list: "all", text: "BOSS_TEST Range" }, parameters || {}), null)
            let json = null
            try { json = JSON.parse(String(str.output || "")) } catch (err) { json = null }
            ec.message.clearErrors()
            return { status: str.status, ids: ((json && json.taskRows) || []).map((row) => row.workEffortId) }
        }
        const page = ask({})
        // the month the last one is in, as the calendar asks for it: a day wider each side, thru inclusive, no paging
        const range = ask({ estimatedCompletionDate_from: String(dayStart(424 - 1)), estimatedCompletionDate_thru: String(dayStart(425 + 2) - 1), pageNoLimit: "true" })
        // dates with none of them due
        const empty = ask({ estimatedCompletionDate_from: String(dayStart(10)), estimatedCompletionDate_thru: String(dayStart(20) - 1), pageNoLimit: "true" })
        // another list's find stays: Done has none of them
        const done = ask({ list: "done", estimatedCompletionDate_from: String(dayStart(399)), estimatedCompletionDate_thru: String(dayStart(430) - 1), pageNoLimit: "true" })
        // taken out of john.doe's open lists again, so the specs after this one see the demo as it was
        sys(() => ids.forEach((id) => { const row = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", id).one(); row.statusId = "WeCancelled"; row.update() }))
        return { ids, last, page, range, empty, done }
    },
    then({ ids, last, page, range, empty, done }) {
        ids.length == 26
        page.status == 200
        page.ids.length == 25
        !page.ids.includes(last)
        range.status == 200
        range.ids.includes(last)
        range.ids.includes(ids[24])
        range.ids.includes(ids[23])
        !range.ids.includes(ids[0])
        empty.ids == []
        done.ids == []
    },
})
