// Projects WorkItemDetail's changes of one item (screen/Shared/WorkItemDetail.xml; design-projects.md §5 WorkItemDetail): a
// sub-item added and moved in the tree, the status along the flow with a resolution, the Edit dialog's fields, labels, Assign
// to me and Watch, the repeat rule and Stop repeating. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemEdits
const {detail, post, one, all, current, stagesOf} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const made = {}

spec({
    setupSpec() { login("john.doe") },
})

feature("the sub-items tab: the subtree as a tree with roll-ups, a level as JSON, a quick add under the item and a move within it", {
    allowMessageErrors: true,
    when() {
        const tab = detail({ workEffortId: "IRON-1", tab: "subitems" })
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
        return { tab, level, added, item, moved, underFive, toTop, atTop }
    },
    then({ tab, level, added, item, moved, underFive, toTop, atTop }) {
        tab.status == 200
        tab.errors == ""
        tab.output.includes("Add a sub-item")
        tab.output.includes("'parentField':'parentWorkEffortId'")
        tab.output.includes("Work item tree view")
        tab.output.includes("Board grouped by assignee")
        level.json.subItemList.map((row) => row.subItemId) == ["IRON-3", "IRON-4"]
        level.json.subItemList[0].parentWorkEffortId == "IRON-2"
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
        const shown = detail({ workEffortId: id }).output
        const completed = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeComplete", resolutionEnumId: "WerDuplicate" })
        const after = one("mantle.work.effort.WorkEffort", { workEffortId: id })
        const reopened = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeInProgress" })
        return { skip, begun, review, shown, completed, after, reopened, reopenedRow: one("mantle.work.effort.WorkEffort", { workEffortId: id }) }
    },
    then({ skip, begun, review, shown, completed, after, reopened, reopenedRow }) {
        skip.errors.includes("Status change not allowed from In Planning to In Review")
        begun.errors == ""
        review.errors == ""
        stagesOf(shown).WeInReview == "current"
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
        const saved = post("WorkItems/WorkItemDetail/saveWorkItem", { workEffortId: id, workEffortName: "BOSS_TEST Sub-item renamed", purposeEnumId: "WepFix",
            priority: "3", visibilityEnumId: "WevGeneral", estimatedStartDate: "", estimatedCompletionDate: "2026-12-04", estimatedWorkTime: "5", remainingWorkTime: "4",
            estimatedPoints: "3", parentWorkEffortId: "IRON-6", milestoneId: "IRON-MS-1", releaseId: "", componentId: "", description: "Some **markdown**" })
        const badParent = post("WorkItems/WorkItemDetail/saveWorkItem", { workEffortId: id, parentWorkEffortId: "ACME-1" })
        const label = post("WorkItems/WorkItemDetail/addLabel", { workEffortId: id, labelId: "BOSS_DEMO_LBL_UI" })
        const labels = all("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: id }).map((row) => row.workEffortCategoryId)
        const unlabel = post("WorkItems/WorkItemDetail/removeLabel", { workEffortId: id, labelId: "BOSS_DEMO_LBL_UI" })
        const mine = post("WorkItems/WorkItemDetail/assignToMe", { workEffortId: id })
        const watched = post("WorkItems/WorkItemDetail/watch", { workEffortId: id })
        const shown = detail({ workEffortId: id }).output
        return { saved, badParent, label, labels, unlabel, mine, watched, shown, item: one("mantle.work.effort.WorkEffort", { workEffortId: id }),
            milestones: current("mantle.work.effort.WorkEffortAssoc", { toWorkEffortId: id, workEffortAssocTypeEnumId: "WeatMilestone" }).map((row) => row.workEffortId),
            labelsAfter: all("mantle.work.effort.WorkEffortCategoryAppl", { workEffortId: id }).length,
            assignees: current("mantle.work.effort.WorkEffortParty", { workEffortId: id, roleTypeId: "Assignee" }).map((row) => row.partyId),
            followers: all("mantle.record.RecordFollower", { recordEntityName: "mantle.work.effort.WorkEffort", recordId: id }).length }
    },
    then({ saved, badParent, label, labels, unlabel, mine, watched, shown, item, milestones, labelsAfter, assignees, followers }) {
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
        label.errors == ""
        labels == ["BOSS_DEMO_LBL_UI"]
        unlabel.errors == ""
        labelsAfter == 0
        mine.errors == ""
        assignees == ["EX_JOHN_DOE"]
        watched.errors == ""
        followers == 1
        shown.includes("Unwatch")
        shown.includes("IRON-6 Time")
    },
})

feature("the repeat rule: set in words under the facts, then stopped", {
    when() {
        const id = made.sub
        const repeat = post("WorkItems/WorkItemDetail/setRepeat", { workEffortId: id, frequency: "MONTHLY", interval: "1", byMonthDay: "4", fromCompletion: "N" })
        const rule = one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id })
        const shown = detail({ workEffortId: id }).output
        const stopped = post("WorkItems/WorkItemDetail/setRepeat", { workEffortId: id, frequency: "" })
        return { repeat, rule, shown, stopped, gone: one("mantle.work.effort.WorkEffortRecurrence", { workEffortId: id }) }
    },
    then({ repeat, rule, shown, stopped, gone }) {
        repeat.errors == ""
        rule.rrule == "FREQ=MONTHLY;BYMONTHDAY=4"
        shown.includes("Every month on the 4th; next made on completion")
        shown.includes("Stop repeating")
        stopped.errors == ""
        gone == null
    },
})
