// Projects WorkItemDetail between items, projects and people (screen/Shared/WorkItemDetail.xml; design-projects.md §5
// WorkItemDetail): the links with a dependency's lag, who may see, change and link an item (Joe Developer on IRON's team, not
// on HIRE; impl-projects.md F1), a clone, a move to another project with the subtree, and a delete. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemLinks
const {detail, post, sys, as, one, all, current, keep} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const made = {}

spec({
    setupSpec() {
        login("john.doe")
        post("WorkItems/List/quickAdd", {workEffortName: "BOSS_TEST Linked item", projectId: "IRON", keep: keep()})
        made.sub = one("mantle.work.effort.WorkEffort", {workEffortName: "BOSS_TEST Linked item"}).workEffortId
    },
})

feature("the links tab: IRON-4 is blocked by IRON-3 a day after it; a link added and removed", {
    allowMessageErrors: true,
    when() {
        const four = detail({ workEffortId: "IRON-4", tab: "links" })
        const three = detail({ workEffortId: "IRON-3", tab: "links" })
        const added = post("WorkItems/WorkItemDetail/addLink", { workEffortId: made.sub, kind: "relatesTo", otherWorkEffortId: "IRON-9" })
        const self = post("WorkItems/WorkItemDetail/addLink", { workEffortId: made.sub, kind: "relatesTo", otherWorkEffortId: made.sub })
        const links = current("mantle.work.effort.WorkEffortAssoc", { workEffortId: made.sub, workEffortAssocTypeEnumId: "WeatRelatesTo" })
        const linked = links.map(row => row.toWorkEffortId)
        const remove = workEffortAssocId => post("WorkItems/WorkItemDetail/removeLink", {workEffortAssocId, workEffortId: made.sub,
            fromWorkEffortId: made.sub, toWorkEffortId: "IRON-9", workEffortAssocTypeEnumId: "WeatRelatesTo"})
        const stale = remove("BOSS_30_ASSOC_1")
        const removed = remove(links[0].workEffortAssocId)
        // an inward link (Blocks) posts this item with the link's own two ends
        const inwardForm = (three.output.match(/<m-form action="[^"]*removeLink"[^]*?<\/m-form>/) || [""])[0]
        const inward = Object.fromEntries(Array.from(inwardForm.matchAll(/name="(\w+)" value="([^"]*)"/g)).map(match => [match[1], match[2]]))
        return { four, three, added, self, linked, stale, removed, inward,
            left: current("mantle.work.effort.WorkEffortAssoc", { workEffortId: made.sub, workEffortAssocTypeEnumId: "WeatRelatesTo" }).length }
    },
    then({ four, three, added, self, linked, stale, removed, inward, left }) {
        inward.workEffortId == "IRON-3"
        inward.fromWorkEffortId == "IRON-4"
        inward.toWorkEffortId == "IRON-3"
        stale.errors.includes("Reload the work item link")
        four.status == 200
        four.output.includes("Blocked by")
        four.output.includes("IRON-3 Expand and collapse rows")
        three.output.includes("Blocks")
        three.output.includes("IRON-4 Drag to re-parent")
        added.errors == ""
        linked == ["IRON-9"]
        self.errors.includes("not linked to itself")
        removed.errors == ""
        left == 0
    },
})

feature("Joe Developer, on IRON's team, sees and changes IRON-10; HIRE-1 of the Work group project is not available to him", {
    allowMessageErrors: true,
    when() {
        const out = as("joe.developer", () => ({
            iron: detail({ workEffortId: "IRON-10" }), hire: detail({ workEffortId: "HIRE-1" }),
            edit: post("WorkItems/WorkItemDetail/saveWorkItem", { workEffortId: "IRON-10", priority: "4" }),
        }))
        out.priority = one("mantle.work.effort.WorkEffort", { workEffortId: "IRON-10" }).priority
        // an event of no project, by the id a person types: named to those on it, not to Joe
        const event = (more) => sys(() => call("mantle.work.EventServices.create#Event", { workEffortName: "BOSS_TEST Closed meeting",
            visibilityEnumId: "WevRestricted", ownerPartyId: "EX_JOHN_DOE", ...more })).workEffortId
        const events = [event(), event({ assignToPartyId: "ORG_ZIZI_JD" })]
        const named = () => events.map((id) => ec.resource.script("component://mr-boss/service/ironstone/projects/HiddenItems.js").mayName(id))
        out.named = { john: named(), joe: as("joe.developer", named) }
        sys(() => call("update#mantle.work.effort.WorkEffort", { workEffortId: "IRON-10", priority: 5 }))
        return out
    },
    then({ iron, hire, edit, priority, named }) {
        named == { john: [true, true], joe: [false, true] }
        iron.status == 200
        iron.output.includes("Write the getting started guide")
        iron.output.includes("WorkItemEditDialog")
        hire.output.includes("is not available")
        !hire.output.includes("List the roles for next year")
        edit.errors == ""
        priority == 4
    },
})

// "blocks" changes the other item's schedule (it waits), so Mantle's add#TaskDependency asks the right to change it: Joe, on IRON's
// team, sees a General project of his organization he is not on, and is refused by name (mr-marble plan/impl-projects.md)
feature("Joe links IRON-10 as blocking an item he sees but may not change: refused, the other item's schedule named; blocked by it is his", {
    allowMessageErrors: true,
    when() {
        sys(() => {
            call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_VIEW", workEffortTypeEnumId: "WetProject", workEffortName: "BOSS_TEST View only",
                statusId: "WeInProgress", visibilityEnumId: "WevGeneral", ownerPartyId: "ORG_ZIZI_SERVICES" })
            call("create#mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_VIEW-1", workEffortTypeEnumId: "WetTask", workEffortName: "BOSS_TEST View item",
                rootWorkEffortId: "BOSS_TEST_VIEW", statusId: "WeInPlanning", ownerPartyId: "ORG_ZIZI_SERVICES" })
        })
        const out = as("joe.developer", () => ({
            blocks: post("WorkItems/WorkItemDetail/addLink", { workEffortId: "IRON-10", kind: "blocks", otherWorkEffortId: "BOSS_TEST_VIEW-1" }),
            blockedBy: post("WorkItems/WorkItemDetail/addLink", { workEffortId: "IRON-10", kind: "blockedBy", otherWorkEffortId: "BOSS_TEST_VIEW-1" }),
            clone: post("WorkItems/WorkItemDetail/cloneTask", { workEffortId: "BOSS_TEST_VIEW-1" }),
        }))
        out.projectItems = all("mantle.work.effort.WorkEffort", { rootWorkEffortId: "BOSS_TEST_VIEW" }).length
        out.waits = current("mantle.work.effort.WorkEffortAssoc", { workEffortId: "BOSS_TEST_VIEW-1", workEffortAssocTypeEnumId: "WeatDependsOn" }).length
        out.mine = current("mantle.work.effort.WorkEffortAssoc", { workEffortId: "IRON-10", toWorkEffortId: "BOSS_TEST_VIEW-1" }).length
        const reverse = sys(() => call("create#mantle.work.effort.WorkEffortAssoc", {workEffortId: "BOSS_TEST_VIEW-1",
            toWorkEffortId: "IRON-9", workEffortAssocTypeEnumId: "WeatDependsOn"}))
        out.remove = as("joe.developer", () => post("WorkItems/WorkItemDetail/removeLink", {workEffortId: "IRON-9",
            workEffortAssocId: reverse.workEffortAssocId, fromWorkEffortId: "BOSS_TEST_VIEW-1", toWorkEffortId: "IRON-9",
            workEffortAssocTypeEnumId: "WeatDependsOn"}))
        out.unchanged = current("mantle.work.effort.WorkEffortAssoc", {workEffortAssocId: reverse.workEffortAssocId}).length
        sys(() => {
            ec.entity.find("mantle.work.effort.WorkEffortAssoc").condition("workEffortAssocId", reverse.workEffortAssocId).deleteAll()
            ec.entity.find("mantle.work.effort.WorkEffortAssoc").condition("toWorkEffortId", "BOSS_TEST_VIEW-1").deleteAll()
            ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "BOSS_TEST_VIEW-1").deleteAll()
            ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", "BOSS_TEST_VIEW").deleteAll()
        })
        return out
    },
    then({ blocks, blockedBy, waits, mine, remove, unchanged, clone, projectItems }) {
        clone.errors.includes("You may not add tasks to or take them out of project BOSS_TEST View only")
        projectItems == 1
        remove.errors != ""
        unchanged == 1
        blocks.errors.includes("IRON-10 blocks BOSS_TEST_VIEW-1 changes the schedule of BOSS_TEST_VIEW-1, which you may not change")
        waits == 0
        blockedBy.errors == ""
        mine == 1
    },
})

feature("Clone numbers the copy in the project; Move to project takes the item with its sub-items to a project the user is on; Delete for the owner of an item with no time", {
    allowMessageErrors: true,
    when() {
        const parent = post("WorkItems/List/quickAdd", { workEffortName: "BOSS_TEST Mover", projectId: "IRON", keep: "{}" })
        const mover = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover" })[0]
        post("WorkItems/WorkItemDetail/addSubItem", { workEffortId: mover.workEffortId, workEffortName: "BOSS_TEST Mover child" })
        const child = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover child" })[0]
        const cloned = post("WorkItems/WorkItemDetail/cloneTask", { workEffortId: child.workEffortId })
        const copyId = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover child (copy)" })[0]?.workEffortId
        post("WorkItems/WorkItemDetail/deleteTask", { workEffortId: copyId })
        const moved = post("WorkItems/WorkItemDetail/moveToProject", { workEffortId: mover.workEffortId, rootWorkEffortId: "ACME" })
        const withChild = post("WorkItems/WorkItemDetail/deleteTask", { workEffortId: mover.workEffortId })
        const childDeleted = post("WorkItems/WorkItemDetail/deleteTask", { workEffortId: child.workEffortId })
        return { parent, cloned, copyId, moved, withChild, childDeleted, moverRow: one("mantle.work.effort.WorkEffort", { workEffortId: mover.workEffortId }),
            childRow: one("mantle.work.effort.WorkEffort", { workEffortId: child.workEffortId }) }
    },
    then({ parent, cloned, copyId, moved, withChild, childDeleted, moverRow, childRow }) {
        parent.errors == ""
        cloned.errors == ""
        /^IRON-\d+$/.test(copyId)
        moved.errors == ""
        moverRow.rootWorkEffortId == "ACME"
        withChild.errors.includes("sub-tasks")
        childDeleted.errors == ""
        childRow == null
    },
})
