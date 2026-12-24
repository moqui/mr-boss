// Commons' TaskDetail (screen/Commons/Tasks/TaskDetail.xml, service/ironstone/commons/TaskServices.xml, template/StatusBar.xml;
// impl-drawers-commons.md M6, design-drawers-commons.md §8): its stage chips, tabs and actions: complete through the status
// action, reassign, set due, clone, convert to request, time (clock in and out, add time), add to Today, sub-tasks and delete
// own. A task Joe Developer is not on is "not available" to him and its changes are refused (IronStone R5, R28).
// Authorization stays on, as for a browser request. Run: ./moq test mr-boss --spec TaskDetail
const { render, post, sys, as, one, all, current, dayOf, keep, quickAdd, dayText } =
    ec.resource.script("component://mr-boss/test/Commons/TaskSpecLib.js")
let tomorrowText, inThreeText
const made = {}

// the stages of the framework's status-bar (m-status-bar :bar, as get#StatusBar answered it): statusId to "state color"
const stagesOf = (output) => Object.fromEntries(Array.from(output.matchAll(/\{'statusId':'([^']+)','label':'(?:[^'\\]|\\.)*','color':'([^']*)','state':'(\w+)'\}/g))
        .map((match) => [match[1], match[3] + " " + match[2]]))
// the transitions of the status-bar: label to "next", "danger" or "other"
const transitionsOf = (output) => Object.fromEntries(Array.from(output.matchAll(/'label':'((?:[^'\\]|\\.)*)','color':'[^']*','isNext':(true|false),'isDanger':(true|false)/g))
        .map((match) => [match[1], match[2] === "true" ? "next" : match[3] === "true" ? "danger" : "other"]))

spec({
    setupSpec() {
        login("john.doe")
        tomorrowText = dayText(1); inThreeText = dayText(3)
        // the demo again, so this spec sees its records as loaded whatever ran before
        sys(() => call("ironstone.commons.DemoServices.load#TasksDemo", {}))
    },
})

feature("TaskDetail renders the task with its stage chips, the next status as the primary action, the facts, the tabs and Chatter", {
    when() {
        return { overview: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TASK_PLAN",
                taskListFind: keep({ list: "assigned", text: "Joe's office move" }) }),
            subtasks: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TASK_PLAN", tab: "subtasks" }),
            time: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TASK_PLAN", tab: "time" }),
            files: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TASK_PLAN", tab: "files" }),
            watched: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TASK_WATCH" }) }
    },
    then({ overview, subtasks, time, files, watched }) {
        overview.status == 200
        overview.errors == ""
        !overview.broken
        overview.output.includes("Plan the office move")
        // The explicit Tasks arrow restores the find; tabs/actions retain its context too.
        overview.output.includes("/Commons/Tasks/List?list=assigned")
        overview.output.includes("text=Joe%27s+office+move")
        overview.output.includes("taskListFind")
        // a tab's handler has its link as a JavaScript string, an apostrophe of the find included
        overview.output.includes("Joe\\'s%20office%20move%22%7D&amp;tab=files')")
        watched.output.includes("/Commons/Tasks/List")
        !watched.output.includes("taskListFind=")
        // an assignee who is a user has an avatar with the user id (the user's photo)
        /<m-avatar name="[^"]*" user-id="EX_JOHN_DOE"/.test(overview.output)
        stagesOf(overview.output) == { WeInPlanning: "done grey-7", WeInProgress: "current primary", WeComplete: "todo positive" }
        // the next status, Complete, is the primary action; Hold and Cancel are the others, Cancel in the danger color
        transitionsOf(overview.output).Complete == "next"
        transitionsOf(overview.output).Hold == "other"
        transitionsOf(overview.output).Cancel == "danger"
        overview.output.includes("changeStatus")
        overview.output.includes('parameter-name="toStatusId"')
        overview.output.includes("expectedRevision")
        overview.output.includes("Reassign")
        overview.output.includes("Convert to request")
        overview.output.includes("Office move")
        overview.output.includes('<m-chatter id="TaskChatter" record-entity="mantle.work.effort.WorkEffort" record-id="BOSS_DEMO_TASK_PLAN" default-tab="log">')
        overview.output.includes('<m-screen-context record-entity="mantle.work.effort.WorkEffort" record-id="BOSS_DEMO_TASK_PLAN"')
        // the planning fields of Projects are not shown
        !overview.output.includes("Estimated Hours")
        subtasks.output.includes("Get quotes from two movers")
        subtasks.output.includes("Draw the new floor plan")
        subtasks.output.includes("Order packing boxes")
        subtasks.output.includes("Add a sub-task")
        time.output.includes("Walked the new floor and listed the rooms")
        time.output.includes("Clock in")
        time.output.includes("Add time")
        files.output.includes('<m-record-files id="TaskFiles" record-entity="mantle.work.effort.WorkEffort" record-id="BOSS_DEMO_TASK_PLAN"')
        // Joe's task john.doe watches: shown, without the changes of its people
        watched.status == 200
        watched.output.includes("Renew the domain name")
        !watched.output.includes("TaskReassignDialog")
        !watched.output.includes("changeStatus")
    },
})

feature("a stale task edit cannot replace a newer description, and reopening allows a title change", {
    when() {
        const id = quickAdd("BOSS_TEST Competing task editors", inThreeText, "all").id
        const revision = () => sys(() => call("ironstone.commons.TaskServices.get#TaskDetail", {workEffortId: id}).task.expectedRevision)
        const edit = (expectedRevision, workEffortName, description) =>
            post("Tasks/TaskDetail/updateTask", {workEffortId: id, expectedRevision, workEffortName, description})
        const opened = revision()
        const first = edit(opened, "BOSS_TEST Competing task editors", "First editor's saved description")
        const stale = edit(opened, "Second editor's title", "")
        const after = one("mantle.work.effort.WorkEffort", {workEffortId: id})
        const saved = edit(revision(), "Second editor's title", "First editor's saved description")
        const final = one("mantle.work.effort.WorkEffort", {workEffortId: id})
        return {opened, first, stale, after, saved, final}
    },
    then({opened, first, stale, after, saved, final}) {
        !!opened
        first.errors == ""
        stale.errors.includes("This task changed")
        after.workEffortName == "BOSS_TEST Competing task editors"
        after.description == "First editor's saved description"
        saved.errors == ""
        final.workEffortName == "Second editor's title"
        final.description == "First editor's saved description"
    },
})

feature("TaskDetail's status action completes a task along the flow; reassign, set due and add a sub-task", {
    when() {
        const task = quickAdd("BOSS_TEST Detail actions", inThreeText, "all").id
        made.detail = task
        const begun = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeInProgress" })
        const afterBegin = one("mantle.work.effort.WorkEffort", { workEffortId: task }).statusId
        const shownInProgress = render("apps/Commons/Tasks/TaskDetail", { workEffortId: task }).output
        const completed = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeComplete" })
        const afterComplete = one("mantle.work.effort.WorkEffort", { workEffortId: task })
        const approved = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeApproved" })
        const reopened = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeInProgress" })
        const due = post("Tasks/TaskDetail/setDue", { workEffortId: task, dueDate: tomorrowText })
        const sub = post("Tasks/TaskDetail/addSubTask", { workEffortId: task, workEffortName: "BOSS_TEST Detail sub-task", dueDate: inThreeText })
        const subTask = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Detail sub-task" })[0]
        const subDone = post("Tasks/TaskDetail/toggleSubTask", { workEffortId: task, subTaskId: subTask.workEffortId })
        const reassigned = post("Tasks/TaskDetail/reassign", { workEffortId: task, assignToPartyId: "ORG_ZIZI_JD" })
        return { begun, afterBegin, shownInProgress, completed, afterComplete, approved, reopened, due, sub, subTask, subDone,
            subAfter: one("mantle.work.effort.WorkEffort", { workEffortId: subTask.workEffortId }), reassigned,
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: task, roleTypeId: "Assignee" }).map((row) => row.partyId),
            after: one("mantle.work.effort.WorkEffort", { workEffortId: task }) }
    },
    allowMessageErrors: true,
    then({ begun, afterBegin, shownInProgress, completed, afterComplete, approved, reopened, due, sub, subTask, subDone, subAfter, reassigned, assignees, after }) {
        begun.errors == ""
        afterBegin == "WeInProgress"
        stagesOf(shownInProgress).WeInProgress == "current primary"
        completed.errors == ""
        afterComplete.statusId == "WeComplete"
        afterComplete.resolutionEnumId == "WerCompleted"
        // Approved is the Projects app's
        approved.errors.includes("cannot be set to Approved") && !approved.errors.includes("WeApproved")
        reopened.errors == ""
        due.errors == ""
        dayOf(after.estimatedCompletionDate) == tomorrowText
        sub.errors == ""
        subTask.parentWorkEffortId == made.detail
        subDone.errors == ""
        subAfter.statusId == "WeComplete"
        reassigned.errors == ""
        assignees == ["ORG_ZIZI_JD"]
        // john.doe still owns it
        after.ownerPartyId == "EX_JOHN_DOE"
    },
})

feature("TaskDetail: clone copies the task for john.doe; convert to request drafts a request linked to the task", {
    when() {
        const cloned = post("Tasks/TaskDetail/cloneTask", { workEffortId: "BOSS_DEMO_TASK_WATCH" })
        const copy = all("mantle.work.effort.WorkEffort", { workEffortName: "Renew the domain name (copy)" })[0]
        const converted = post("Tasks/TaskDetail/convertToRequest", { workEffortId: "BOSS_DEMO_TASK_FROMJOE" })
        const link = all("mantle.request.RequestWorkEffort", { workEffortId: "BOSS_DEMO_TASK_FROMJOE" })[0]
        const request = link ? one("mantle.request.Request", { requestId: link.requestId }) : null
        // a description with a < goes along as text, and the request may be edited with it
        const text = "A List<String> when a < b"
        sys(() => call("mantle.work.WorkEffortServices.update#WorkEffort", { workEffortId: copy.workEffortId, description: text }))
        post("Tasks/TaskDetail/convertToRequest", { workEffortId: copy.workEffortId })
        const textLink = all("mantle.request.RequestWorkEffort", { workEffortId: copy.workEffortId })[0]
        const texts = [one("mantle.request.Request", { requestId: textLink?.requestId })?.description]
        sys(() => call("mantle.request.RequestServices.update#Request", { requestId: textLink?.requestId, description: text + " or c" }))
        texts.push(one("mantle.request.Request", { requestId: textLink?.requestId })?.description)
        return { texts, cloned, copy, copyParties: copy ? current("mantle.work.effort.WorkEffortParty", { workEffortId: copy.workEffortId }) : [],
            converted, link, request, reporter: request ? current("mantle.request.RequestParty", { requestId: request.requestId, roleTypeId: "Reporter" }) : [] }
    },
    then({ texts, cloned, copy, copyParties, converted, link, request, reporter }) {
        texts == ["A List<String> when a < b", "A List<String> when a < b or c"]
        cloned.errors == ""
        copy != null
        copy.ownerPartyId == "EX_JOHN_DOE"
        copy.statusId == "WeInPlanning"
        copy.description == "The company domain expires at the end of the month."
        copyParties.length == 1
        copyParties[0].partyId == "EX_JOHN_DOE"
        copyParties[0].roleTypeId == "Assignee"
        converted.errors == ""
        link != null
        request.requestName == "Check the backup restore"
        request.statusId == "ReqDraft"
        request.filedByPartyId == "EX_JOHN_DOE"
        reporter.length == 1
    },
})

feature("TaskDetail time: clock in and out count the hours, add time logs more, and john.doe removes an entry of his", {
    when() {
        const task = made.detail
        const startMillis = Date.now() - 90 * 60000
        ec.user.setEffectiveTime(startMillis)
        const clockedIn = post("Tasks/TaskDetail/clockIn", { workEffortId: task })
        const again = post("Tasks/TaskDetail/clockIn", { workEffortId: task })
        ec.user.setEffectiveTime(startMillis + 90 * 60000)
        const shownOpen = render("apps/Commons/Tasks/TaskDetail", { workEffortId: task, tab: "time" }).output
        const clockedOut = post("Tasks/TaskDetail/clockOut", { workEffortId: task })
        ec.user.setEffectiveTime(null)
        const added = post("Tasks/TaskDetail/addTime", { workEffortId: task, hours: "1.5", comments: "BOSS_TEST wrote the summary" })
        const entries = all("mantle.work.time.TimeEntry", { workEffortId: task })
        const logged = entries.find((entry) => entry.comments === "BOSS_TEST wrote the summary")
        const removed = post("Tasks/TaskDetail/deleteTime", { workEffortId: task, timeEntryId: logged.timeEntryId })
        return { clockedIn, again, shownOpen, clockedOut, added, entries, removed, left: all("mantle.work.time.TimeEntry", { workEffortId: task }),
            shown: render("apps/Commons/Tasks/TaskDetail", { workEffortId: task, tab: "time" }).output }
    },
    allowMessageErrors: true,
    then({ clockedIn, again, shownOpen, clockedOut, added, entries, removed, left, shown }) {
        clockedIn.errors == ""
        again.errors.includes("already clocked in")
        shownOpen.includes("Clock out")
        shownOpen.includes("Clocked in since")
        clockedOut.errors == ""
        added.errors == ""
        entries.length == 2
        entries.some((entry) => entry.thruDate != null && Number(String(entry.hours)) > 1.4 && Number(String(entry.hours)) < 1.6 && entry.comments == null)
        removed.errors == ""
        left.length == 1
        shown.includes("Clock in")
    },
})

feature("TaskDetail: Add to Today, and Delete own only for a task john.doe made with no time", {
    when() {
        const today = post("Tasks/TaskDetail/addToToday", { workEffortId: made.detail })
        const plain = quickAdd("BOSS_TEST Delete me", "", "all").id
        const shown = render("apps/Commons/Tasks/TaskDetail", { workEffortId: plain }).output
        const deleted = post("Tasks/TaskDetail/deleteTask", { workEffortId: plain })
        // the detail task has time logged
        const withTime = post("Tasks/TaskDetail/deleteTask", { workEffortId: made.detail })
        // a task with a comment is not deleted, so Delete is not offered on it (canDelete), as for one with time
        const commented = quickAdd("BOSS_TEST Commented", "", "all").id
        sys(() => {
            const make = (entityName, fields) => { const row = ec.entity.makeValue(entityName); row.setFields(fields, true, null, null); row.create() }
            make("mantle.party.communication.CommunicationEvent", { communicationEventId: "BOSS_TEST_CE_TASKDEL", body: "A comment", entryDate: ec.user.nowTimestamp })
            make("mantle.work.effort.WorkEffortCommEvent", { workEffortId: commented, communicationEventId: "BOSS_TEST_CE_TASKDEL" })
        })
        const commentedDetail = sys(() => call("ironstone.commons.TaskServices.get#TaskDetail", { workEffortId: commented }))
        const commentedDelete = post("Tasks/TaskDetail/deleteTask", { workEffortId: commented })
        return { today, shown, deleted, withTime, commentedCanDelete: commentedDetail.canDelete, commentedDelete, gone: one("mantle.work.effort.WorkEffort", { workEffortId: plain }),
            kept: one("mantle.work.effort.WorkEffort", { workEffortId: made.detail }), watched: one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_TASK_WATCH" }) }
    },
    allowMessageErrors: true,
    then({ today, shown, deleted, withTime, commentedCanDelete, commentedDelete, gone, kept, watched }) {
        commentedCanDelete === false
        commentedDelete.errors.includes("has comments")
        // the detail task went to Joe: john.doe is not on it any more, so not on his Today
        today.errors.includes("assign this one to yourself first")
        shown.includes("deleteTask")
        deleted.errors == ""
        gone == null
        withTime.errors.includes("has time logged")
        kept != null
        watched != null
    },
})

feature("a task Joe Developer is not on is not available to him, and its changes are refused; his own shows", {
    allowMessageErrors: true,
    when() {
        return as("joe.developer", () => ({
            hidden: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TASK" }),
            status: post("Tasks/TaskDetail/changeStatus", { workEffortId: "BOSS_DEMO_TASK", toStatusId: "WeComplete" }),
            loaded: post("Tasks/List/taskFieldValue", { workEffortId: "BOSS_DEMO_TASK", field: "due" }),
            own: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TODAY_DUE" }),
            list: render("apps/Commons/Tasks", {}),
        }))
    },
    then({ hidden, status, loaded, own, list }) {
        hidden.status == 200
        hidden.output.includes("is not available")
        !hidden.output.includes("Review the open support requests")
        !hidden.output.includes("<m-chatter")
        status.errors.includes("Task BOSS_DEMO_TASK is not available")
        !loaded.json.value
        one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_TASK" }).statusId != "WeComplete"
        own.output.includes("Compare the calendar options for the team")
        !own.output.includes("is not available")
        !list.output.includes("Review the open support requests")
        list.output.includes("Draw the new floor plan")
    },
})
