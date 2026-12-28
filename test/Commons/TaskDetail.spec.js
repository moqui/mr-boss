// Commons' TaskDetail (screen/Commons/Tasks/TaskDetail.xml, service/ironstone/commons/TaskServices.xml, template/StatusBar.xml;
// impl-drawers-commons.md M6, design-drawers-commons.md §8): its stage chips, sections and actions: complete through the status
// action, the Edit dialog and the fields edited in place, clone, convert to request, time (the timer, a logged entry), add to
// Today, sub-items and delete own. A task Joe Developer is not on is "not available" to him and its changes are refused (IronStone R5, R28).
// Authorization stays on, as for a browser request. Run: ./moq test mr-boss --spec TaskDetail
const { render, post, sys, as, one, all, current, dayOf, keep, quickAdd, dayText } =
    ec.resource.script("component://mr-boss/test/Commons/TaskSpecLib.js")
const { pageOf } = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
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

feature("TaskDetail renders the task with its stage chips, the next status as the primary action, the facts, its sections and Chatter; one John watches without its changes", {
    when() {
        return { shown: render("apps/Commons/Tasks/TaskDetail", { workEffortId: "BOSS_DEMO_TASK_PLAN",
                taskListFind: keep({ list: "assigned", text: "Joe's office move" }) }),
            watched: pageOf("BOSS_DEMO_TASK_WATCH", "Commons") }
    },
    then({ shown, watched }) {
        shown.status == 200
        shown.errors == ""
        !shown.broken
        shown.output.includes("Plan the office move")
        // The explicit Tasks arrow restores the find; the actions retain its context too.
        shown.output.includes("/Commons/Tasks/List?list=assigned")
        shown.output.includes("text=Joe%27s+office+move")
        shown.output.includes("taskListFind")
        // an assignee who is a user has an avatar with the user id (the user's photo)
        /<m-avatar name="[^"]*" user-id="EX_JOHN_DOE"/.test(shown.output)
        stagesOf(shown.output) == { WeInPlanning: "done grey-7", WeInProgress: "current primary", WeComplete: "todo positive" }
        // the next status, Complete, is the primary action; Hold and Cancel are the others, Cancel in the danger color
        transitionsOf(shown.output).Complete == "next"
        transitionsOf(shown.output).Hold == "other"
        transitionsOf(shown.output).Cancel == "danger"
        shown.output.includes("changeStatus")
        shown.output.includes('parameter-name="toStatusId"')
        shown.output.includes("Convert to request")
        // the facts are edited in place, each by its own editor
        shown.output.includes('id="Fact_due_') && shown.output.includes('id="Fact_assignees_') && shown.output.includes('id="WorkItemTitle"')
        // a sub-item's is saved as one of this task's
        shown.output.includes("'workEffortId':'BOSS_DEMO_TASK_PLAN','itemId':'BOSS_DEMO_SUB_BOXES','field':'priority'}")
        // who is on it is added to in People, a follower too, and Chatter leaves out what the page has in boxes of its own
        /name="roleTypeId"[^>]*Follower/.test(shown.output)
        shown.output.includes('<m-chatter id="TaskChatter" record-entity="mantle.work.effort.WorkEffort" record-id="BOSS_DEMO_TASK_PLAN" default-tab="log" hide="followers,files">')
        shown.output.includes('<m-screen-context record-entity="mantle.work.effort.WorkEffort" record-id="BOSS_DEMO_TASK_PLAN"')
        // the planning of Projects is not shown
        !shown.output.includes("Milestone") && !shown.output.includes("SubItemsTree") && !shown.output.includes("WorkItemLinkList")
        shown.output.includes("Get quotes from two movers")
        shown.output.includes("Draw the new floor plan")
        shown.output.includes("Order packing boxes")
        shown.output.includes("Walked the new floor and listed the rooms")
        shown.output.includes("Start timer") && shown.output.includes("WorkItemLogTimeDialog") && shown.output.includes("WorkItemAllTimeDialog")
        // Joe's task John watches: shown, without the changes of its people
        watched.available && watched.item.name == "Renew the domain name"
        Object.keys(watched.may).filter((key) => watched.may[key]).sort().join() == "copy,request,watch"
        watched.statusBar.allowed.length == 0
    },
})

feature("the Edit dialog: another's change of another field stands and is not asked about; one of the same field opens it again with what was typed, once", {
    allowMessageErrors: true,
    when() {
        const id = quickAdd("BOSS_TEST Competing task editors", inThreeText, "all").id
        const read = sys(() => call("ironstone.projects.WorkItemServices.get#WorkItemEdit", {workEffortId: id, app: "commons"}).values)
        const task = () => one("mantle.work.effort.WorkEffort", {workEffortId: id})
        const save = (values, more) => post("Tasks/TaskDetail/Edit/save", {workEffortId: id, readValues: JSON.stringify(read), ...read, ...values, ...more})
        const first = save({description: "The first description"})
        const other = save({title: "The second title", priority: "2"})
        const merged = task()
        const dialog = () => render("apps/Commons/Tasks/TaskDetail/Edit", {workEffortId: id}).output
        const kept = "<p>BOSS_TEST kept note</p>"
        // the same dialog, still holding the first title: refused as a whole, with the note not logged
        const stale = save({title: "The third title", priority: "2", description: "The first description"}, {note: kept, hours: "1"})
        const refused = {task: task(), notes: all("mantle.work.effort.WorkEffortCommEvent", {workEffortId: id}).length, time: all("mantle.work.time.TimeEntry", {workEffortId: id}).length}
        return {first, other, merged, stale, refused, opened: dialog(), again: dialog()}
    },
    then({first, other, merged, stale, refused, opened, again}) {
        first.errors == ""
        other.errors == ""
        merged.workEffortName == "The second title"
        merged.priority == 2
        merged.description == "The first description"
        stale.errors == ""
        refused == {...refused, task: merged, notes: 0, time: 0}
        opened.includes("Not saved: someone changed this meanwhile")
        opened.includes("The third title")
        opened.includes("The second title")
        opened.includes("BOSS_TEST kept note")
        !again.includes("Not saved") && !again.includes("kept note") && !again.includes("The third")
    },
})

feature("TaskDetail's status action completes a task along the flow; assignee and due set in place, a sub-item added and completed", {
    when() {
        const task = quickAdd("BOSS_TEST Detail actions", inThreeText, "all").id
        made.detail = task
        const begun = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeInProgress" })
        const afterBegin = one("mantle.work.effort.WorkEffort", { workEffortId: task }).statusId
        const shownInProgress = pageOf(task, "Commons")
        const completed = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeComplete" })
        const afterComplete = one("mantle.work.effort.WorkEffort", { workEffortId: task })
        const approved = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeApproved" })
        const reopened = post("Tasks/TaskDetail/changeStatus", { workEffortId: task, toStatusId: "WeInProgress" })
        const saveField = (parameters) => post("Tasks/TaskDetail/saveField", { workEffortId: task, ...parameters })
        const fieldValue = (field) => post("Tasks/TaskDetail/fieldValue", { workEffortId: task, field }).json
        const due = saveField({ field: "due", value: tomorrowText, currentValue: fieldValue("due").value })
        const staleDue = saveField({ field: "due", value: dayText(5), currentValue: inThreeText })
        const sub = post("Tasks/TaskDetail/addSubItem", { workEffortId: task, workEffortName: "BOSS_TEST Detail sub-task", dueDate: inThreeText })
        const subTask = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Detail sub-task" })[0]
        const subDone = saveField({ itemId: subTask.workEffortId, field: "status", value: "WeComplete", currentValue: "WeInPlanning" })
        // an item that is not under this one, and a field Commons does not have
        const refused = [saveField({ itemId: "BOSS_DEMO_TASK_PLAN", field: "priority", value: "1", currentValue: "" }),
            saveField({ field: "points", value: "3", currentValue: "" })].map(({ errors }) => errors)
        const reassigned = saveField({ field: "assignees", value: "ORG_ZIZI_JD", currentValue: fieldValue("assignees").selected })
        return { staleDue, refused, begun, afterBegin, shownInProgress, completed, afterComplete, approved, reopened, due, sub, subTask, subDone,
            subAfter: one("mantle.work.effort.WorkEffort", { workEffortId: subTask.workEffortId }), reassigned,
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: task, roleTypeId: "Assignee" }).map((row) => row.partyId),
            after: one("mantle.work.effort.WorkEffort", { workEffortId: task }) }
    },
    allowMessageErrors: true,
    then({ staleDue, refused, begun, afterBegin, shownInProgress, completed, afterComplete, approved, reopened, due, sub, subTask, subDone, subAfter, reassigned, assignees, after }) {
        begun.errors == ""
        afterBegin == "WeInProgress"
        shownInProgress.item.statusId == "WeInProgress"
        completed.errors == ""
        afterComplete.statusId == "WeComplete"
        afterComplete.resolutionEnumId == "WerCompleted"
        // Approved is the Projects app's
        approved.errors.includes("cannot be set to Approved") && !approved.errors.includes("WeApproved")
        reopened.errors == ""
        due.errors == ""
        due.json.messageInfos.length == 1 && due.json.screenUrl == null
        dayOf(after.estimatedCompletionDate) == tomorrowText
        staleDue.errors.includes("Not saved, as this changed meanwhile: Due")
        refused[0].includes(made.detail + " is not available")
        refused[1] != ""
        sub.errors == ""
        subTask.parentWorkEffortId == made.detail
        subDone.errors == ""
        subAfter.statusId == "WeComplete"
        // the people are shown elsewhere on the page too, so it is shown again
        reassigned.errors == "" && reassigned.json.valueText == "Joe Developer" && reassigned.json.screenUrl.includes("workEffortId=" + made.detail)
        assignees == ["ORG_ZIZI_JD"]
        // john.doe still owns it
        after.ownerPartyId == "EX_JOHN_DOE"
    },
})

feature("People of a task John only watches: he adds a follower but no assignee, and what he is told of is his own choice", {
    allowMessageErrors: true,
    when() {
        const workEffortId = "BOSS_DEMO_TASK_WATCH"
        const add = (roleTypeId, partyId) => post("Tasks/TaskDetail/changePerson", { workEffortId, partyId, roleTypeId }).errors
        const watch = (more) => post("Tasks/TaskDetail/watch", { workEffortId, ...more }).errors
        const added = add("Follower", "ORG_ZIZI_JD")
        const refused = [add("Assignee", "ORG_ZIZI_BD"), add("Follower", "ORG_ZIZI_RETAIL"), add("Follower", "ORG_ZIZI_BD")]
        const watched = [watch(), watch({ choose: "Y", kinds: ["notes", "changes"] })]
        const page = pageOf(workEffortId, "Commons")
        const nothing = watch({ choose: "Y" })
        for (const userId of ["ORG_ZIZI_JD", "EX_JOHN_DOE"]) sys(() => call("mantle.party.CommunicationServices.unfollow#Record",
            { recordEntityName: "mantle.work.effort.WorkEffort", recordId: workEffortId, userId }))
        return { added, refused, watched, nothing, page }
    },
    then({ added, refused, watched, nothing, page }) {
        added == ""
        refused[0].includes("may not") || refused[0].includes("not available")
        refused[1].includes("has no user account")
        // Bob is none of the task's people
        refused[2].includes("may not open this record: Bob Developer")
        watched == ["", ""]
        page.people.find((group) => group.key == "Followers").list.map((person) => person.name).sort() == ["Joe Developer", "John Doe"]
        page.followKinds == ["notes", "changes"]
        nothing.includes("Choose at least one")
    },
})

feature("TaskDetail: Copy copies the task for john.doe; convert to request drafts a request linked to the task", {
    when() {
        const cloned = post("Tasks/TaskDetail/Copy/copyItem", { workEffortId: "BOSS_DEMO_TASK_WATCH" })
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

feature("TaskDetail time: the timer counts the hours, Log time adds more to this task alone, and john.doe removes an entry of his; his own are all he sees", {
    when() {
        const task = made.detail
        const startMillis = Date.now() - 90 * 60000
        ec.user.setEffectiveTime(startMillis)
        const clockedIn = post("Tasks/TaskDetail/startTimer", { workEffortId: task })
        const again = post("Tasks/TaskDetail/startTimer", { workEffortId: task })
        ec.user.setEffectiveTime(startMillis + 90 * 60000)
        const shownOpen = pageOf(task, "Commons").time
        const clockedOut = post("Tasks/TaskDetail/stopTimer", { workEffortId: task })
        ec.user.setEffectiveTime(null)
        const dialog = render("apps/Commons/Tasks/TaskDetail/LogTime", { workEffortId: task })
        const added = post("Tasks/TaskDetail/LogTime/saveEntry", { workEffortId: task, entryItemId: task, day: dayText(0), hours: "1.5", comments: "BOSS_TEST wrote the summary" })
        // in this week: the demo has submitted Joe's week before it
        sys(() => call("mantle.work.TimeServices.store#TimeEntry", { partyId: "ORG_ZIZI_JD", workEffortId: task, fromDate: new Date(), hours: 1 }))
        const entries = all("mantle.work.time.TimeEntry", { workEffortId: task, partyId: "EX_JOHN_DOE" })
        const logged = entries.find((entry) => entry.comments === "BOSS_TEST wrote the summary")
        const shown = pageOf(task, "Commons").time
        const allTime = render("apps/Commons/Tasks/TaskDetail/AllTime", { workEffortId: task }).output
        const removed = post("Tasks/TaskDetail/LogTime/deleteEntry", { workEffortId: task, timeEntryId: logged?.timeEntryId })
        return { clockedIn, again, shownOpen, clockedOut, dialog, added, entries, shown, allTime, removed, left: all("mantle.work.time.TimeEntry", { workEffortId: task, partyId: "EX_JOHN_DOE" }) }
    },
    allowMessageErrors: true,
    then({ clockedIn, again, shownOpen, clockedOut, dialog, added, entries, shown, allTime, removed, left }) {
        clockedIn.errors == ""
        again.errors.includes("already clocked in")
        !!shownOpen.running.sinceText
        clockedOut.errors == ""
        !dialog.broken && dialog.output.includes("What was done")
        added.errors == ""
        entries.length == 2
        entries.some((entry) => entry.thruDate != null && Number(String(entry.hours)) > 1.4 && Number(String(entry.hours)) < 1.6 && entry.comments == null)
        // two of John's; Joe's is not told of in Commons
        shown.running == null && shown.count == 2 && shown.entries.length == 2
        allTime.includes("BOSS_TEST wrote the summary") && !allTime.includes("Joe Developer")
        removed.errors == ""
        left.length == 1
    },
})

feature("TaskDetail: Add to Today, and Delete own only for a task john.doe made with no time", {
    when() {
        const today = post("Tasks/TaskDetail/addToToday", { workEffortId: made.detail })
        const plain = quickAdd("BOSS_TEST Delete me", "", "all").id
        const shown = pageOf(plain, "Commons")
        const plainDialog = render("apps/Commons/Tasks/TaskDetail/Delete", { workEffortId: plain })
        const remove = (workEffortId) => post("Tasks/TaskDetail/Delete/deleteItem", { workEffortId })
        const record = { recordEntityName: "mantle.work.effort.WorkEffort" }
        const make = (entityName, fields) => { const row = ec.entity.makeValue(entityName); row.setFields(fields, true, null, null); row.create() }
        // two users had it open
        sys(() => ["EX_JOHN_DOE", "ORG_ZIZI_JD"].forEach((userId) => make("moqui.screen.UserRecentRecord", { ...record, userId, recordId: plain, title: "Delete me" })))
        const deleted = remove(plain)
        // the detail task has a sub-item and time
        const withTime = remove(made.detail)
        // a task with a comment and a request about it is not deleted, and the dialog says so in the place of its button
        const commented = quickAdd("BOSS_TEST Commented", "", "all").id
        sys(() => {
            make("mantle.party.communication.CommunicationEvent", { communicationEventId: "BOSS_TEST_CE_TASKDEL", body: "A comment", entryDate: ec.user.nowTimestamp })
            make("mantle.work.effort.WorkEffortCommEvent", { workEffortId: commented, communicationEventId: "BOSS_TEST_CE_TASKDEL" })
            make("mantle.request.RequestRecord", { ...record, recordId: commented, requestId: "BOSS_DEMO_REQUEST" })
        })
        const commentedDialog = render("apps/Commons/Tasks/TaskDetail/Delete", { workEffortId: commented }).output
        const commentedDelete = remove(commented)
        return { today, shown, plainDialog, deleted, recent: all("moqui.screen.UserRecentRecord", { ...record, recordId: plain }).length, withTime, commentedDialog, commentedDelete, gone: one("mantle.work.effort.WorkEffort", { workEffortId: plain }),
            kept: one("mantle.work.effort.WorkEffort", { workEffortId: made.detail }), watched: one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_TASK_WATCH" }) }
    },
    allowMessageErrors: true,
    then({ today, shown, plainDialog, deleted, recent, withTime, commentedDialog, commentedDelete, gone, kept, watched }) {
        !plainDialog.broken && plainDialog.output.includes("deleteItem") && !plainDialog.output.includes("so it is not deleted")
        commentedDialog.includes("has comments, requests, so it is not deleted") && !commentedDialog.includes("deleteItem")
        commentedDelete.errors.includes("has comments")
        // the detail task went to Joe: john.doe is not on it any more, so not on his Today
        today.errors.includes("assign this one to yourself first")
        shown.may.delete && shown.may.today
        deleted.errors == "" && recent == 0
        gone == null
        // a task of no project has no other item its time may go to
        withTime.errors.includes("has sub-items, time logged, so it is not deleted: cancel it instead")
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
            follower: post("Tasks/TaskDetail/changePerson", { workEffortId: "BOSS_DEMO_TASK", partyId: "ORG_ZIZI_BD", roleTypeId: "Follower" }),
            edit: post("Tasks/TaskDetail/Edit/save", { workEffortId: "BOSS_DEMO_TASK", readValues: '{"title":""}', title: "BOSS_TEST Taken over" }),
            none: post("Tasks/TaskDetail/changeStatus", { workEffortId: "NO_SUCH_TASK", toStatusId: "WeComplete" }),
            own: pageOf("BOSS_DEMO_TODAY_DUE", "Commons"),
            list: render("apps/Commons/Tasks", {}),
        }))
    },
    then({ hidden, status, loaded, follower, edit, none, own, list }) {
        hidden.status == 200
        hidden.output.includes("is not available")
        !hidden.output.includes("Review the open support requests")
        !hidden.output.includes("<m-chatter")
        status.errors.includes("BOSS_DEMO_TASK is not available")
        // in the same words as a task that does not exist
        none.errors == status.errors.replace("BOSS_DEMO_TASK", "NO_SUCH_TASK")
        edit.errors.includes("BOSS_DEMO_TASK is not available")
        follower.errors.includes("BOSS_DEMO_TASK is not available")
        !one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_TASK" }).workEffortName.includes("Taken over")
        !loaded.json.value
        one("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_DEMO_TASK" }).statusId != "WeComplete"
        own.available && own.item.name == "Compare the calendar options for the team"
        !list.output.includes("Review the open support requests")
        list.output.includes("Draw the new floor plan")
    },
})
