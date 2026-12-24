// The field rules of a status flow (mr-mantle's WorkFieldRules.js, whose spec has the rules) as Projects and Commons have them: a move that lacks
// a field opens Edit at the new status, what is read only is text with the reason, one save may fill a field and move the item, and a bulk
// change names each item it left. The type Bug Fix of the demo's IRON has the flow. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemFieldRules
const { render, post, postTo, ask, one, as, sys, pageOf, itemOfNobody } = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const FLOW = "BOSS_TEST_RULES"
const WORK = "mantle.work.effort.WorkEffort"
const RULE = "mantle.work.effort.WorkFieldRule"
const NEEDED = "Estimate is required in status In Review"

function rule(fieldName, ruleEnumId, more, roles = []) {
    const { workFieldRuleId } = call("create#" + RULE, { statusFlowId: FLOW, fieldName, ruleEnumId, ...more })
    for (const [roleOfEnumId, roleTypeId] of roles) call(`create#${RULE}Role`, { workFieldRuleId, roleOfEnumId, roleTypeId })
}
spec({
    setupSpec() {
        login("john.doe")
        sys(() => {
            call("create#moqui.basic.StatusFlow", { statusFlowId: FLOW, statusTypeId: "WorkEffort", description: "BOSS_TEST rules" })
            call("create#mantle.work.effort.WorkFlow", { statusFlowId: FLOW })
            for (const [statusId, toStatusId] of [["WeInPlanning", "WeInProgress"], ["WeInProgress", "WeInReview"], ["WeInReview", "WeInProgress"]])
                call("create#moqui.basic.StatusFlowTransition", { statusFlowId: FLOW, statusId, toStatusId, transitionName: toStatusId })
            call("create#mantle.work.effort.WorkTypeFlow", { workEffortId: "IRON", purposeEnumId: "WepFix", statusFlowId: FLOW })
            rule("estimate", "WfrRequired", { statusId: "WeInReview" })
            // but not for John, whom the specs run as
            for (const field of ["due", "labels", "assignees"]) rule(field, "WfrReadOnly", { statusId: "WeInReview" }, [["WrrProject", "ProjectManager"]])
        })
    },
    cleanupSpec() {
        sys(() => {
            const ids = Array.from(ec.entity.find(RULE).condition("statusFlowId", FLOW).list()).map((row) => row.workFieldRuleId)
            ec.entity.find(RULE + "Role").condition("workFieldRuleId", "in", ids).deleteAll()
            ec.entity.find("mantle.work.effort.WorkTypeFlow").condition("statusFlowId", FLOW).deleteAll()
            for (const entity of [RULE, "mantle.work.effort.WorkFlowMoveRole", "mantle.work.effort.WorkFlow", "moqui.basic.StatusFlowTransition", "moqui.basic.StatusFlow"])
                ec.entity.find(entity).condition("statusFlowId", FLOW).deleteAll()
        })
    },
})
const item = (name, statusId, more) => itemOfNobody("BOSS_TEST Rules " + name, { statusId, purposeEnumId: "WepFix", assignToPartyId: "ORG_ZIZI_JD", ...more })
const stored = (workEffortId) => one(WORK, { workEffortId })
const isEstimated = (id) => String(stored(id).estimatedWorkTime ?? "")

feature("a move that lacks a required field opens Edit at the new status with it marked, one save fills it, and a board, a bulk change and a copy say what is missing", {
    allowMessageErrors: true,
    when() {
        // a move that is another's to make too: that is said, and no form opened
        sys(() => {
            call("create#moqui.basic.StatusFlowTransition", { statusFlowId: FLOW, statusId: "WeInProgress", toStatusId: "WeInTesting", transitionName: "Test" })
            call("create#mantle.work.effort.WorkFlowMoveRole", { statusFlowId: FLOW, statusId: "WeInProgress", toStatusId: "WeInTesting", roleOfEnumId: "WrrProject", roleTypeId: "QualityLead" })
            rule("points", "WfrRequired", { statusId: "WeInTesting" })
        })
        const kept = item("kept", "WeInProgress")
        const others = as("joe.developer", () => post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: kept, toStatusId: "WeInTesting" }))
        const id = item("fill", "WeInProgress")
        const moved = post("WorkItems/WorkItemDetail/changeStatus", { workEffortId: id, toStatusId: "WeInReview" })
        const form = render("apps/Projects/WorkItems/WorkItemDetail/Edit", { workEffortId: id })
        const before = stored(id).statusId
        const save = (values, more) => ask("projects.WorkItemServices.update#WorkItem", { workEffortId: id, values, ...more })
        const filled = save({ estimate: "3", status: "WeInReview" })
        const after = [stored(id).statusId, isEstimated(id)]
        const emptied = save({ estimate: "" }).errors
        const [lacks, has] = [item("bulk", "WeInProgress"), item("bulk ready", "WeInProgress", { estimatedWorkTime: 1 })]
        const card = post("WorkItems/List/moveCard", { workEffortId: lacks, groupField: "statusId", statusId: "WeInReview" })
        const bulk = ask("projects.WorkItemServices.bulk#WorkItems", { workEffortIds: [lacks, has], values: { status: "WeInReview" } })
        // the Edit form gives back all its fields, one edited in its place itself alone
        const old = item("old", "WeInReview")
        const whole = ask("projects.WorkItemServices.update#WorkItem", { workEffortId: old, values: { title: "BOSS_TEST Rules old 2", estimate: "" }, readValues: { title: "BOSS_TEST Rules old", estimate: "" } }).errors
        const alone = ask("projects.WorkItemServices.update#WorkItem", { workEffortId: old, values: { priority: "6" } })
        // a new one, and a copy, which starts in planning
        sys(() => rule("budget", "WfrRequired", { statusId: "WeInPlanning" }))
        const create = (values) => ask("projects.WorkItemServices.create#WorkItem", { rootWorkEffortId: "IRON", values: { title: "BOSS_TEST Rules new", type: "WepFix", ...values } })
        const made = [create({}).errors, create({ budget: "8" })]
        const copies = [ask("projects.WorkItemServices.copy#WorkItem", { workEffortId: old }).errors, ask("projects.WorkItemServices.copy#WorkItem", { workEffortId: made[1].workEffortId }).errors]
        return { others, moved, form, before, filled, after, emptied, card: card.errors || card.output, lacks, bulk, whole, alone, made, copies }
    },
    then({ others, moved, form, before, filled, after, emptied, card, lacks, bulk, whole, alone, made, copies }) {
        others.errors.includes("it is moved by: Quality Lead on the project")
        !others.location.includes("_openDialog")
        moved.errors == ""
        moved.location.includes("_openDialog=WorkItemEditDialog")
        before == "WeInProgress"
        !form.broken
        form.output.includes("For status In Review it needs: Estimate")
        form.output.includes("Estimate (h) *")
        form.output.includes('focus-field="estimate"')
        [filled.errors, filled.saved] == ["", true]
        after == ["WeInReview", "3"]
        emptied.includes(NEEDED)
        card.includes(NEEDED)
        [bulk.doneCount, bulk.failedCount] == [1, 1]
        [bulk.failures[0].workEffortId, bulk.failures[0].reason] == [lacks, NEEDED]
        whole.includes(NEEDED)
        alone.saved
        made[0].includes("Hours budget is required in status In Planning")
        made[1].errors == ""
        copies[0].includes("Hours budget is required")
        copies[1] == ""
    },
})

feature("what is read only is text with the reason on the page and in Edit, and a change of it is refused in Projects and in Commons, but for the roles left out", {
    allowMessageErrors: true,
    when() {
        const id = item("locked", "WeInReview", { estimatedWorkTime: 1 })
        const due = (day, app) => ask("projects.WorkItemServices.update#WorkItem", { workEffortId: id, values: { due: day }, app }, app === "commons" ? "component://mr-boss/screen/Commons.xml" : undefined)
        const joe = as("joe.developer", () => {
            const page = pageOf(id)
            const facts = Object.fromEntries(page.factGroups.flatMap((group) => Array.from(group.facts)).map((fact) => [fact.field, fact]))
            return { due: facts.due, assignees: facts.assignees, priority: facts.priority, removes: page.people.find((group) => group.key === "Assignee").list[0].canRemove,
                form: render("apps/Projects/WorkItems/WorkItemDetail/Edit", { workEffortId: id, fields: "due,priority" }),
                errors: [due("2026-03-04").errors, due("2026-03-04", "commons").errors, ask("projects.WorkItemServices.update#WorkItemField", { workEffortId: id, field: "assignee", value: "" }).errors],
                // the whole form with the due date as it is
                same: ask("projects.WorkItemServices.update#WorkItem", { workEffortId: id, values: { due: "", priority: "7" } }).errors }
        })
        return { joe, john: due("2026-03-05").errors, priority: String(stored(id).priority), day: ec.l10n.format(stored(id).estimatedCompletionDate, "yyyy-MM-dd") }
    },
    then({ joe, john, priority, day }) {
        const reason = "Due cannot be changed in status In Review"
        joe.due.widget == null
        joe.due.readOnly == reason
        [joe.assignees.widget, joe.assignees.assignMe, joe.removes] == [null, false, false]
        joe.priority.widget == "select" && joe.priority.readOnly == null
        joe.form.output.includes(reason) && joe.form.output.includes("WorkItemEditForm_priority") && !joe.form.output.includes("WorkItemEditForm_due\"")
        joe.errors.slice(0, 2).every((error) => error.includes(reason))
        joe.errors[2].includes("Assignee cannot be changed in status In Review")
        joe.same == ""
        john == ""
        priority == "7"
        day == "2026-03-05"
    },
})
