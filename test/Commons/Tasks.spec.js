// Commons Tasks, the list (screen/Commons/Tasks/List.xml, service/ironstone/commons/TaskServices.xml; impl-drawers-commons.md M6,
// design-drawers-commons.md §8): john.doe's smart lists on the demo (DemoServices.load#TasksDemo with the Today demo of
// load#CommonsDemo), the find, the list with its chips, the quick-add row, the in-place due and priority, and the row actions.
// The bulk actions, the board and the calendar are in TaskViews, a task's own page in TaskDetail.
// Authorization stays on, as for a browser request. Run: ./moq test mr-boss --spec Tasks
const { render, post, sys, one, current, rows, idsOf, dayOf, keep, quickAdd, dayStart, dayText } =
    ec.resource.script("component://mr-boss/test/Commons/TaskSpecLib.js")
let todayText, tomorrowText, inThreeText
const made = {}
const listFindsOf = (output) => Array.from(output.matchAll(/taskListFind=([^&"'<>\s]+)/g)).flatMap((match) => {
    try { return [JSON.parse(decodeURIComponent(match[1].replace(/\+/g, " ")))] } catch (err) { return [] }
})

spec({
    setupSpec() {
        login("john.doe")
        todayText = dayText(0); tomorrowText = dayText(1); inThreeText = dayText(3)
        // the demo again, so this spec sees its records as loaded whatever ran before
        sys(() => call("ironstone.commons.DemoServices.load#TasksDemo", {}))
    },
})

feature("each smart list has john.doe's tasks of the demo, with the counts of every list", {
    when() {
        const lists = {}
        for (const list of ["all", "today", "week", "overdue", "assigned", "created", "watching", "done"]) lists[list] = rows(list)
        const due = Object.fromEntries(["today", "overdue"].map((list) => [list, rows(list, { dueOnly: true })]))
        return { due, lists, ids: Object.fromEntries(Object.entries(lists).map(([key, out]) => [key, idsOf(out)])), counts: lists.all.counts }
    },
    then({ due, lists, ids, counts }) {
        // of what is due alone the two lists are the same, with their counts
        idsOf(due.today) == ids.today
        idsOf(due.overdue) == ids.overdue
        due.overdue.counts.overdue == counts.overdue && due.overdue.counts.today == counts.today
        due.overdue.counts.all == counts.overdue + ids.all.filter((id) => ids.today.includes(id)).length
        // all open: the project's tasks, the watched one and the one from Joe; nothing done
        ids.all.includes("BOSS_DEMO_TASK_PLAN")
        ids.all.includes("BOSS_DEMO_TASK_FROMJOE")
        ids.all.includes("BOSS_DEMO_TASK_WATCH")
        ids.all.includes("BOSS_DEMO_SUB_FLOORPLAN")
        !ids.all.includes("BOSS_DEMO_SUB_BOXES")
        // today: the Today demo's call and shared task
        ids.today.includes("BOSS_DEMO_TODAY_CALL")
        ids.today.includes("BOSS_DEMO_TODAY_DUE")
        !ids.today.includes("BOSS_DEMO_TASK_PLAN")
        // the next seven days, today on; not overdue, not without a due date
        ids.week.includes("BOSS_DEMO_TASK_PLAN")
        ids.week.includes("BOSS_DEMO_SUB_MOVERS")
        ids.week.includes("BOSS_DEMO_TASK_WATCH")
        ids.week.includes("BOSS_DEMO_TODAY_DUE")
        !ids.week.includes("BOSS_DEMO_TASK_FROMJOE")
        !ids.week.includes("BOSS_DEMO_TODAY_OVERDUE")
        ids.overdue.includes("BOSS_DEMO_TODAY_OVERDUE")
        !ids.overdue.includes("BOSS_DEMO_TASK_PLAN")
        // assigned to me, from Joe too; not the one john.doe watches or gave Joe
        ids.assigned.includes("BOSS_DEMO_TASK_FROMJOE")
        ids.assigned.includes("BOSS_DEMO_TASK_PLAN")
        !ids.assigned.includes("BOSS_DEMO_TASK_WATCH")
        !ids.assigned.includes("BOSS_DEMO_SUB_FLOORPLAN")
        // created by me: the floor plan john.doe gave Joe; not what Joe made
        ids.created.includes("BOSS_DEMO_SUB_FLOORPLAN")
        ids.created.includes("BOSS_DEMO_TASK_PLAN")
        !ids.created.includes("BOSS_DEMO_TASK_FROMJOE")
        !ids.created.includes("BOSS_DEMO_TASK_WATCH")
        ids.watching.includes("BOSS_DEMO_TASK_WATCH")
        !ids.watching.includes("BOSS_DEMO_TASK_PLAN")
        ids.done.includes("BOSS_DEMO_SUB_BOXES")
        !ids.done.includes("BOSS_DEMO_TASK_PLAN")
        // the counts are those of the lists
        counts.today == ids.today.length
        counts.watching == ids.watching.length
        counts.done == ids.done.length
        counts.all >= 6
        // a row: its project, record, assignees and what john.doe may do
        const plan = lists.all.rowList.find((row) => row.workEffortId === "BOSS_DEMO_TASK_PLAN")
        plan.projectName == "Office move"
        plan.statusLabel == "In Progress"
        plan.statusColor == "primary"
        plan.canUpdate
        plan.priorityText == "High (2)"
        plan.url == "/qapps/Commons/Tasks/TaskDetail?workEffortId=BOSS_DEMO_TASK_PLAN"
        const call_ = lists.today.rowList.find((row) => row.workEffortId === "BOSS_DEMO_TODAY_CALL")
        call_.recordCaption.includes("Set up the shared team calendar")
        call_.recordUrl == "/qapps/Commons/Requests/RequestDetail?requestId=BOSS_DEMO_REQUEST"
        call_.dueText.startsWith("Today")
        const watched = lists.watching.rowList.find((row) => row.workEffortId === "BOSS_DEMO_TASK_WATCH")
        !watched.canUpdate
        watched.assigneeText == "Joe Developer"
        lists.overdue.rowList[0].overdue
    },
})

feature("what is due alone has a task due by its start, and one that is only followed, and none that is due later or done", {
    when() {
        const at = (days) => new Date(dayStart(days) + 12 * 3600000)
        const joe = one("moqui.security.UserAccount", { username: "joe@public.com" }).partyId
        const mine = { ownerPartyId: ec.user.userAccount.partyId }, joes = { ownerPartyId: joe }
        const tasks = Object.entries({
            startsToday: { ...mine, estimatedStartDate: at(0) }, startedBefore: { ...mine, estimatedStartDate: at(-2) },
            startsLater: { ...mine, estimatedStartDate: at(3) }, dueLater: { ...mine, estimatedStartDate: at(-2), estimatedCompletionDate: at(3) },
            followedToday: { ...joes, estimatedCompletionDate: at(0) }, followedBefore: { ...joes, estimatedStartDate: at(-2) },
            followedLater: { ...joes, estimatedCompletionDate: at(3) },
            followedDone: { ...joes, estimatedCompletionDate: at(-2), statusId: "WeComplete" },
        })
        const follow = (workEffortId) => ({ recordEntityName: "mantle.work.effort.WorkEffort", recordId: workEffortId, userId: ec.user.userId })
        return sys(() => {
            for (const [workEffortId, fields] of tasks) {
                call("create#mantle.work.effort.WorkEffort", { workEffortId, workEffortTypeEnumId: "WetTask", statusId: "WeInPlanning", workEffortName: "BOSS_TEST due", ...fields })
                if (workEffortId.startsWith("followed")) call("create#mantle.record.RecordFollower", follow(workEffortId))
            }
            const made = tasks.map(([id]) => id)
            const [all, due] = [{}, { dueOnly: true }].map((more) => ["today", "overdue", "all"].map((list) => idsOf(rows(list, more)).filter((id) => made.includes(id)).sort()))
            for (const id of made) {
                ec.entity.find("mantle.record.RecordFollower").condition(follow(id)).deleteAll()
                ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", id).deleteAll()
            }
            return { all, due }
        })
    },
    then({ all, due }) {
        const [today, overdue] = [["followedToday", "startsToday"], ["followedBefore", "startedBefore"]]
        assert.deepEqual(all.slice(0, 2), [today, overdue])
        assert.deepEqual(due, [today, overdue, [...overdue, ...today].sort()])
    },
})

feature("the find narrows a list: text, status, purpose, project, due period and a linked record", {
    when() {
        return {
            text: idsOf(rows("all", { text: "floor plan" })),
            status: idsOf(rows("all", { statusId: "WeInProgress" })),
            doneStatus: idsOf(rows("assigned", { statusId: "WeComplete" })),
            purpose: idsOf(rows("all", { purposeEnumId: "WepPhoneCall" })),
            project: idsOf(rows("all", { rootWorkEffortId: "BOSS_DEMO_PROJECT" })),
            record: idsOf(rows("all", { recordId: "BOSS_DEMO_REQUEST" })),
            due: idsOf(rows("all", { dueFrom: ec.l10n.parseTimestamp(todayText + " 00:00:00.000", "yyyy-MM-dd HH:mm:ss.SSS"),
                dueThru: ec.l10n.parseTimestamp(tomorrowText + " 00:00:00.000", "yyyy-MM-dd HH:mm:ss.SSS") })),
            sorted: idsOf(rows("all", { rootWorkEffortId: "BOSS_DEMO_PROJECT", orderByField: "priority" })),
        }
    },
    then({ text, status, doneStatus, purpose, project, record, due, sorted }) {
        text == ["BOSS_DEMO_SUB_FLOORPLAN"]
        status.includes("BOSS_DEMO_TASK_PLAN")
        !status.includes("BOSS_DEMO_SUB_MOVERS")
        // a status in the find takes the place of the list's open
        doneStatus.includes("BOSS_DEMO_SUB_BOXES")
        purpose.includes("BOSS_DEMO_TODAY_CALL")
        !purpose.includes("BOSS_DEMO_TASK_PLAN")
        project.includes("BOSS_DEMO_TASK_PLAN")
        project.includes("BOSS_DEMO_SUB_MOVERS")
        !project.includes("BOSS_DEMO_TASK_WATCH")
        record.includes("BOSS_DEMO_TODAY_CALL")
        !record.includes("BOSS_DEMO_TASK_PLAN")
        due.includes("BOSS_DEMO_TODAY_DUE")
        !due.includes("BOSS_DEMO_TASK_PLAN")
        sorted[0] == "BOSS_DEMO_TASK_PLAN"
    },
})

feature("the list renders in qvt with the chips and counts, the views, the find, the quick-add row, the done checks and the in-place edits", {
    // a task without a due date sorts after the dated ones, past the first page once the demo's project items have dates (P4c): found by its text.
    // All open's first page is john.doe's earliest due: the demo's fixed-date project items and the open tasks the specs before this one
    // leave him (Mantle's WorkProjectHub and WorkProjectPlan, QuickCreate's, AccountingCollections' call) can fill it before the demo's
    // tasks, so a demo task is read on Next 7 days, which holds only this week's
    when() { return { shown: render("apps/Commons/Tasks", { view: "board" }), found: render("apps/Commons/Tasks", { text: "backup restore" }),
        week: render("apps/Commons/Tasks", { list: "week" }), done: render("apps/Commons/Tasks", { list: "done", pageNoLimit: "true" }) } },
    then({ shown, found, week, done }) {
        shown.status == 200
        shown.errors == ""
        !shown.broken
        shown.output.includes("All open · ")
        shown.output.includes("Next 7 days · ")
        shown.output.includes("Watching · ")
        // the views of the list: the board by status and the calendar by due day, over the rows of the page; no more links away
        shown.output.includes('<m-list-views id="Tasks_views"')
        shown.output.includes("moveTaskStatus")
        shown.output.includes("moveTaskDue")
        shown.output.includes("calendarAdd")
        // the calendar asks for the dates it shows
        shown.output.includes("'rangeFind':true")
        shown.output.includes("/actions/Tasks")
        shown.output.includes("'listName':'taskRows'")
        !shown.output.includes("Projects/WorkItems")
        !shown.output.includes("showTasks")
        // the cards are written for the view shown alone, and the list with it
        shown.output.includes("v-slot:card_0")
        !found.output.includes("v-slot:card_0")
        shown.output.includes("Add a task")
        shown.output.includes('id="Tasks_table"')
        found.output.includes("Check the backup restore")
        // Board/calendar row URLs and table links carry the same list find into the detail.
        found.output.includes("taskListFind=")
        listFindsOf(found.output).some((find) => find.list === "all" && find.text === "backup restore")
        shown.output.includes("<m-editable")
        shown.output.includes("updateTaskField")
        shown.output.includes("sym_o_radio_button_unchecked")
        shown.output.includes("Move to project")
        shown.output.includes("Set priority")
        shown.output.includes('<m-screen-context selection-form="Tasks"')
        // the watched task is Joe's: no done check or in-place edit on it, as on the others
        week.status == 200
        !week.broken
        week.output.includes("Renew the domain name")
        week.output.includes("Plan the office move")
        !week.output.includes("Check the backup restore")
        done.output.includes("Order packing boxes")
        done.output.includes("sym_o_check_circle")
    },
})

feature("the quick-add row makes a task for john.doe, due on the date given, or today on the Today list", {
    when() {
        const dated = quickAdd("BOSS_TEST Buy a label printer", tomorrowText, "week")
        const today = quickAdd("BOSS_TEST Call the landlord", "", "today")
        made.printer = dated.id
        made.landlord = today.id
        return { dated, today, assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: dated.id, roleTypeId: "Assignee" }),
            week: idsOf(rows("week")), todayIds: idsOf(rows("today")) }
    },
    then({ dated, today, assignees, week, todayIds }) {
        dated.added.errors == ""
        dated.id != null
        dated.task.ownerPartyId == "EX_JOHN_DOE"
        dayOf(dated.task.estimatedCompletionDate) == tomorrowText
        assignees.length == 1
        assignees[0].partyId == "EX_JOHN_DOE"
        week.includes(dated.id)
        today.added.errors == ""
        dayOf(today.task.estimatedCompletionDate) == todayText
        todayIds.includes(today.id)
    },
})

feature("the due date and the priority change in place, as JSON for m-editable; a task john.doe may not change is refused", {
    allowMessageErrors: true,
    when() {
        const due = post("Tasks/List/updateTaskField", { workEffortId: made.printer, field: "due", value: inThreeText })
        const priority = post("Tasks/List/updateTaskField", { workEffortId: made.printer, field: "priority", value: "2" })
        const loaded = post("Tasks/List/taskFieldValue", { workEffortId: made.printer, field: "due" })
        const watched = post("Tasks/List/updateTaskField", { workEffortId: "BOSS_DEMO_TASK_WATCH", field: "priority", value: "1" })
        return { due, priority, loaded, watched, task: one("mantle.work.effort.WorkEffort", { workEffortId: made.printer }),
            watchedTask: one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_TASK_WATCH" }) }
    },
    then({ due, priority, loaded, watched, task, watchedTask }) {
        due.errors == ""
        due.json.valueText == inThreeText
        due.json.messageInfos[0].message.includes("due " + inThreeText)
        priority.errors == ""
        priority.json.valueText == "High (2)"
        loaded.json.value == inThreeText
        dayOf(task.estimatedCompletionDate) == inThreeText
        // a date only keeps the time of day: none
        ec.l10n.format(task.estimatedCompletionDate, "HH:mm") == "00:00"
        task.priority == 2
        watched.status == 400
        watched.errors.includes("You may not change task BOSS_DEMO_TASK_WATCH")
        watchedTask.priority == 3
    },
})

feature("the row actions: the done check completes a task and opens it again; Add to Today makes it due today", {
    when() {
        const doneOnce = post("Tasks/List/toggleDone", { workEffortId: made.landlord, keep: keep({ list: "today" }) })
        const afterDone = one("mantle.work.effort.WorkEffort", { workEffortId: made.landlord })
        const doneTwice = post("Tasks/List/toggleDone", { workEffortId: made.landlord, keep: keep({ list: "done" }) })
        const afterOpen = one("mantle.work.effort.WorkEffort", { workEffortId: made.landlord })
        // a link in a row posts the row's status and type as well: the answer has the find alone, or the list would show only those
        const toToday = post("Tasks/List/addToToday", { workEffortId: made.printer, statusId: "WeInPlanning", purposeEnumId: "WepTask",
            keep: keep({ list: "all", text: "printer" }) })
        const today = sys(() => call("mantle.work.WorkEffortServices.get#UserTodayItems", {}))
        return { doneOnce, afterDone, doneTwice, afterOpen, toToday, printer: one("mantle.work.effort.WorkEffort", { workEffortId: made.printer }),
            onToday: (today.dueToday || []).some((item) => item.workEffortId === made.printer) }
    },
    then({ doneOnce, afterDone, doneTwice, afterOpen, toToday, printer, onToday }) {
        doneOnce.errors == ""
        afterDone.statusId == "WeComplete"
        afterDone.resolutionEnumId == "WerCompleted"
        afterDone.actualCompletionDate != null
        doneTwice.errors == ""
        afterOpen.statusId == "WeInProgress"
        afterOpen.actualCompletionDate == null
        toToday.errors == ""
        toToday.location.includes("text=printer")
        !toToday.location.includes("WeInPlanning") && !toToday.location.includes("WepTask")
        dayOf(printer.estimatedCompletionDate) == todayText
        onToday
    },
})

feature("the task list return context accepts only find fields and never a return destination", {
    expect() {
        const context = (findJson) => sys(() => call("ironstone.commons.TaskServices.get#TaskListFind", { findJson }))
        const kept = { list: "assigned", text: "Compare the calendar", statusId: "WeInProgress", due_period: "week", pageIndex: "2" }
        context(keep(kept)).findMap == kept
        context(keep(Object.assign({}, kept, { returnUrl: "https://example.invalid", workEffortId: "other", tab: "files", pageNoLimit: "true" }))).findMap == kept
        context(keep({ list: "https://example.invalid", text: { nested: "ignored" } })).findMap == {}
        context("not JSON").findMap == {}
        context("[]").findJson == null
        context(null).findJson == null
    },
})
