// Projects WorkItemDetail's changes of one item (screen/Shared/WorkItemDetail.xml; design-projects.md §5 WorkItemDetail): a
// sub-item added and moved in the tree, the status along the flow with a resolution, the Edit dialog's fields, labels, Assign
// to me and Watch, the repeat rule and Stop repeating. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemEdits
const {render, post, one, all, current, ask, pageOf} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const made = {}

spec({
    setupSpec() { login("john.doe") },
})

feature("the sub-items: a level of the tree as JSON, one added under the item, one that is there put under it and taken out, and a move within it", {
    allowMessageErrors: true,
    when() {
        const level = post("WorkItems/WorkItemDetail/subItemLevel", { workEffortId: "IRON-1", parentWorkEffortId: "IRON-2" }, "get")
        const added = post("WorkItems/WorkItemDetail/addSubItem", { workEffortId: "IRON-2", workEffortName: "BOSS_TEST Sub-item", purposeEnumId: "WepTask",
            estimatedWorkTime: "2" })
        const item = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Sub-item" })[0] || null
        made.sub = item ? item.workEffortId : null
        // within the subtree of IRON-1: under IRON-5 (a sibling of IRON-2), then back to IRON-2 first
        const moved = post("WorkItems/WorkItemDetail/moveSubItem", { workEffortId: "IRON-1", subItemId: made.sub, parentWorkEffortId: "IRON-5", previousSiblingId: "" })
        const underFive = one("mantle.work.effort.WorkEffort", { workEffortId: made.sub }).parentWorkEffortId
        const toTop = post("WorkItems/WorkItemDetail/moveSubItem", { workEffortId: "IRON-1", subItemId: made.sub, parentWorkEffortId: "", previousSiblingId: "IRON-2" })
        const atTop = one("mantle.work.effort.WorkEffort", { workEffortId: made.sub }).parentWorkEffortId
        const place = (parameters) => post("WorkItems/WorkItemDetail/placeSubItem", { workEffortId: "IRON-6", subItemId: made.sub, ...parameters }).errors
        const parent = () => one("mantle.work.effort.WorkEffort", { workEffortId: made.sub }).parentWorkEffortId || null
        const placed = [place({}), parent(), place({ workEffortId: "IRON-5", remove: "Y" }), place({ remove: "Y" }), parent()]
        return { level, added, item, moved, underFive, toTop, atTop, placed }
    },
    then({ level, added, item, moved, underFive, toTop, atTop, placed }) {
        // taken out only from the item it is under
        placed == ["", "IRON-6", placed[2], "", null] && placed[2].includes("IRON-5 is not available")
        level.json.subItemList.map((row) => row.subItemId) == ["IRON-3", "IRON-4"]
        level.json.subItemList[0].parentWorkEffortId == "IRON-2"
        // the item of the page keeps its own id beside a row's
        !("workEffortId" in level.json.subItemList[0])
        added.errors == ""
        item.parentWorkEffortId == "IRON-2"
        item.rootWorkEffortId == "IRON"
        moved.errors == ""
        underFive == "IRON-5"
        toTop.errors == ""
        // the top of the subtree is the item shown
        atTop == "IRON-1"
    },
})

feature("the status along the flow from the status-bar: a skip refused, review, then complete with a resolution", {
    allowMessageErrors: true,
    when() {
        const id = made.sub
        const skip = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeInReview" })
        const begun = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeInProgress" })
        const review = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeInReview" })
        const shown = pageOf(id).item.statusId
        const completed = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeComplete", resolutionEnumId: "WerDuplicate" })
        const after = one("mantle.work.effort.WorkEffort", { workEffortId: id })
        const reopened = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeInProgress" })
        return { skip, begun, review, shown, completed, after, reopened, reopenedRow: one("mantle.work.effort.WorkEffort", { workEffortId: id }) }
    },
    then({ skip, begun, review, shown, completed, after, reopened, reopenedRow }) {
        skip.errors.includes("Status change not allowed from In Planning to In Review")
        begun.errors == ""
        review.errors == ""
        shown == "WeInReview"
        completed.errors == ""
        after.statusId == "WeComplete"
        after.resolutionEnumId == "WerDuplicate"
        reopened.errors == ""
        reopenedRow.statusId == "WeInProgress"
        reopenedRow.resolutionEnumId == "WerUnresolved"
    },
})

feature("the Edit dialog saves the fields that changed (estimate, milestone, parent); labels, Assign to me and Watch", {
    allowMessageErrors: true,
    when() {
        const id = made.sub
        const read = JSON.stringify(ask("projects.WorkItemServices.get#WorkItemEdit", { workEffortId: id }).values)
        const save = (values) => post("WorkItems/WorkItemDetail/Edit/save", { workEffortId: id, readValues: read, ...JSON.parse(read), ...values })
        const saved = save({ title: "BOSS_TEST Sub-item renamed", type: "WepFix", priority: "3", visibility: "WevGeneral", start: "", due: "2026-12-04", estimate: "5", remaining: "4",
            points: "3", parent: "IRON-6", milestone: "IRON-MS-1", release: "", component: "", description: "Some **markdown**" })
        const badParent = post("WorkItems/WorkItemDetail/saveField", { workEffortId: id, field: "parent", value: "ACME-1", currentValue: "IRON-6" })
        // work that is no work item is no type of one, whatever the form posts (Mantle's rules for it are others)
        const badType = ["WepProductionRun", "WepNone"].map((value) => post("WorkItems/WorkItemDetail/saveField", { workEffortId: id, field: "type", value, currentValue: "WepFix" }).errors)
        // the last label and assignee taken off in the form post nothing
        const more = render("apps/Projects/WorkItems/WorkItemDetail/Edit", { workEffortId: id, fields: "release,component" })
        const label = post("WorkItems/WorkItemDetail/addLabel", { workEffortId: id, labelId: "BOSS_DEMO_LBL_UI" })
        const labels = all("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: id }).map((row) => row.workEffortCategoryId)
        const unlabel = post("WorkItems/WorkItemDetail/removeLabel", { workEffortId: id, labelId: "BOSS_DEMO_LBL_UI" })
        const mine = post("WorkItems/WorkItemDetail/assignToMe", { workEffortId: id })
        const watched = post("WorkItems/WorkItemDetail/watch", { workEffortId: id })
        const shown = pageOf(id)
        const emptied = post("WorkItems/WorkItemDetail/Edit/save", { workEffortId: id, readValues: JSON.stringify({ assignees: "EX_JOHN_DOE", priority: "3" }), priority: "3" })
        const left = current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).length
        mine.again = post("WorkItems/WorkItemDetail/assignToMe", { workEffortId: id }).errors
        return { badType, more, emptied, left, saved, badParent, label, labels, unlabel, mine, watched, shown, item: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            milestones: current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: id, workEffortAssocTypeEnumId: "WeatMilestone" }).map((row) => row.workEffortId),
            labelsAfter: all("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: id }).length,
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).map((row) => row.partyId),
            followers: all("mantle.record.RecordFollower", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: id }).length }
    },
    then({ badType, more, emptied, left, saved, badParent, label, labels, unlabel, mine, watched, shown, item, milestones, labelsAfter, assignees, followers }) {
        saved.errors == ""
        item.workEffortName == "BOSS_TEST Sub-item renamed"
        item.purposeEnumId == "WepFix"
        item.priority == 3
        item.visibilityEnumId == "WevGeneral"
        Number(String(item.estimatedWorkTime)) == 5
        Number(String(item.estimatedPoints)) == 3
        item.parentWorkEffortId == "IRON-6"
        item.description == "Some **markdown**"
        milestones == ["IRON-MS-1"]
        badParent.errors.includes("is in another project")
        badType.every((error) => error.includes("is not a work item type"))
        !more.broken && more.output.includes("WorkItemEditForm_release") && !more.output.includes("WorkItemEditForm_title")
        emptied.errors == "" && left == 0 && mine.again == ""
        label.errors == ""
        labels == ["BOSS_DEMO_LBL_UI"]
        unlabel.errors == ""
        labelsAfter == 0
        mine.errors == ""
        assignees == ["EX_JOHN_DOE"]
        watched.errors == ""
        followers == 1
        shown.isFollowing && shown.people.some((group) => group.key == "Followers" && group.list[0].name == "John Doe")
        shown.path.map((place) => place.label).at(-1).startsWith("IRON-6 ")
    },
})

feature("the repeat rule: set, in words among the facts, then stopped", {
    when() {
        const id = made.sub
        const repeat = post("WorkItems/WorkItemDetail/setRepeat", { workEffortId: id, frequency: "MONTHLY", interval: "1", byMonthDay: "4", fromCompletion: "N" })
        const rule = one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id })
        const shown = pageOf(id)
        const stopped = post("WorkItems/WorkItemDetail/setRepeat", { workEffortId: id, frequency: "" })
        return { repeat, rule, shown, stopped, gone: one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id }) }
    },
    then({ repeat, rule, shown, stopped, gone }) {
        repeat.errors == ""
        rule.rrule == "FREQ=MONTHLY;BYMONTHDAY=4"
        shown.texts.repeats == "Every month on the 4th; next made on completion"
        shown.recurrence == { ...shown.recurrence, frequency: "MONTHLY", interval: "1", byMonthDay: "4", fromCompletion: "N" }
        stopped.errors == ""
        gone == null
    },
})
