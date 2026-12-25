// Projects WorkItemDetail between items, projects and people (screen/Shared/WorkItemDetail.xml; design-projects.md §5
// WorkItemDetail): the links with a dependency's lag, who may see, change and link an item (Joe Developer on IRON's team, not
// on HIRE; impl-projects.md F1), what the searches for a parent, a sub-item, a link or a taker of time name, its people, a copy,
// a move to another project with the subtree, and a delete, with the time it moves. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemLinks
const {render, detail, post, sys, as, asNobody, one, all, current, keep, itemOfNobody, postTo, ask, pageOf} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const made = {}

spec({
    setupSpec() {
        login("john.doe")
        post("WorkItems/List/quickAdd", {workEffortName: "BOSS_TEST Linked item", projectId: "IRON", keep: keep()})
        made.sub = one("mantle.work.effort.WorkEffort", {workEffortName: "BOSS_TEST Linked item"}).workEffortId
    },
})

feature("the links: IRON-4 is blocked by IRON-3 a day after it, and the lag is edited there; a link added and removed", {
    allowMessageErrors: true,
    when() {
        const [four, three] = ["IRON-4", "IRON-3"].map((id) => pageOf(id).links.map(({kindText, text, lagText}) => [kindText, text, lagText].join("|")))
        const lagOf = (value) => { const saved = post("WorkItems/WorkItemDetail/saveLag", {workEffortId: "IRON-4", kind: "blockedBy", otherWorkEffortId: "IRON-3", value})
            return [saved.json.valueText, pageOf("IRON-4").links[0].lagText] }
        const lags = [lagOf("3"), lagOf("1")]
        const added = post("WorkItems/WorkItemDetail/addLink", { workEffortId: made.sub, kind: "relatesTo", otherWorkEffortId: "IRON-9" })
        const self = post("WorkItems/WorkItemDetail/addLink", { workEffortId: made.sub, kind: "relatesTo", otherWorkEffortId: made.sub })
        const links = current("mantle.work.effort.WorkEffortAssoc", { workEffortId: made.sub, workEffortAssocTypeEnumId: "WeatRelatesTo" })
        const linked = links.map(row => row.toWorkEffortId)
        const remove = workEffortAssocId => post("WorkItems/WorkItemDetail/removeLink", {workEffortAssocId, workEffortId: made.sub,
            fromWorkEffortId: made.sub, toWorkEffortId: "IRON-9", workEffortAssocTypeEnumId: "WeatRelatesTo"})
        const stale = remove("BOSS_30_ASSOC_1")
        const removed = remove(links[0].workEffortAssocId)
        // an inward link (Blocks) has the link's own two ends
        const inward = pageOf("IRON-3").links[0]
        return { lags, four, three, added, self, linked, stale, removed, inward,
            left: current("mantle.work.effort.WorkEffortAssoc", { workEffortId: made.sub, workEffortAssocTypeEnumId: "WeatRelatesTo" }).length }
    },
    then({ lags, four, three, added, self, linked, stale, removed, inward, left }) {
        inward.fromWorkEffortId == "IRON-4"
        inward.toWorkEffortId == "IRON-3"
        stale.errors.includes("Reload the work item link")
        four == ["Blocked by|IRON-3 Expand and collapse rows|1 d"]
        three == ["Blocks|IRON-4 Drag to re-parent|1 d"]
        lags == [["3 d", "3 d"], ["1 d", "1 d"]]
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
            iron: pageOf("IRON-10"), hire: detail({ workEffortId: "HIRE-1" }),
            edit: post("WorkItems/WorkItemDetail/Edit/save", { workEffortId: "IRON-10", readValues: '{"priority":"5"}', priority: "4" }),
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
        iron.available && iron.may.edit && iron.item.name == "Write the getting started guide"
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
            copied: post("WorkItems/WorkItemDetail/Copy/copyItem", { workEffortId: "BOSS_TEST_VIEW-1" }),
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
    then({ blocks, blockedBy, waits, mine, remove, unchanged, copied, projectItems }) {
        copied.errors.includes("You may not add work items to project BOSS_TEST_VIEW")
        projectItems == 1
        remove.errors != ""
        unchanged == 1
        blocks.errors.includes("IRON-10 blocks BOSS_TEST_VIEW-1 changes the schedule of BOSS_TEST_VIEW-1, which you may not change")
        waits == 0
        blockedBy.errors == ""
        mine == 1
    },
})

feature("Copy numbers the copy in the project; Move to project takes the item with its sub-items to a project the user is on; Delete for the owner of an item with no time, its links and labels with it", {
    allowMessageErrors: true,
    when() {
        const parent = post("WorkItems/List/quickAdd", { workEffortName: "BOSS_TEST Mover", projectId: "IRON", keep: "{}" })
        const mover = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover" })[0]
        post("WorkItems/WorkItemDetail/addSubItem", { workEffortId: mover.workEffortId, workEffortName: "BOSS_TEST Mover child" })
        const child = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover child" })[0]
        const cloned = post("WorkItems/WorkItemDetail/Copy/copyItem", { workEffortId: child.workEffortId })
        const copyId = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover child (copy)" })[0]?.workEffortId
        const remove = (workEffortId) => post("WorkItems/WorkItemDetail/Delete/deleteItem", { workEffortId }).errors
        const copyLinks = () => [{ workEffortId: copyId }, { toWorkEffortId: copyId }].reduce((sum, ends) => sum + all("mantle.work.effort.WorkEffortAssoc", ends).length, 0)
        const deletion = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemDelete.js")
        post("WorkItems/WorkItemDetail/addLink", { workEffortId: copyId, kind: "relatesTo", otherWorkEffortId: "IRON-9" })
        post("WorkItems/WorkItemDetail/addLabel", { workEffortId: copyId, labelId: "BOSS_DEMO_LBL_UI" })
        // a request it serves would lose its work: it keeps the item
        sys(() => call("create#mantle.request.RequestWorkEffort", { requestId: "BOSS_DEMO_PREQ_IRON1", workEffortId: copyId }))
        const forRequest = remove(copyId)
        sys(() => call("delete#mantle.request.RequestWorkEffort", { requestId: "BOSS_DEMO_PREQ_IRON1", workEffortId: copyId }))
        const copy = { forRequest, goes: sys(() => deletion.goesWith(copyId)), links: copyLinks(), errors: remove(copyId), linksLeft: copyLinks(), row: one("mantle.work.effort.WorkEffort", { workEffortId: copyId }) }
        const moved = post("WorkItems/WorkItemDetail/moveToProject", { workEffortId: mover.workEffortId, rootWorkEffortId: "ACME" })
        const withChild = remove(mover.workEffortId)
        const childDeleted = remove(child.workEffortId)
        return { copy, parent, cloned, copyId, moved, withChild, childDeleted, moverRow: one("mantle.work.effort.WorkEffort", { workEffortId: mover.workEffortId }),
            childRow: one("mantle.work.effort.WorkEffort", { workEffortId: child.workEffortId }) }
    },
    then({ copy, parent, cloned, copyId, moved, withChild, childDeleted, moverRow, childRow }) {
        parent.errors == ""
        cloned.errors == ""
        /^IRON-\d+$/.test(copyId)
        moved.errors == ""
        moverRow.rootWorkEffortId == "ACME"
        copy == { forRequest: copy.forRequest, goes: "1 link and 1 label", links: 1, errors: "", linksLeft: 0, row: null }
        copy.forRequest.includes("has requests, so it is not deleted")
        withChild.includes("has sub-items, so it is not deleted")
        childDeleted == ""
        childRow == null
    },
})

feature("the searches of an item name only what the user sees: the parent, sub-item, link and time of each, a key typed first", {
    allowMessageErrors: true,
    when() {
        const item = (name, more) => itemOfNobody("BOSS_TEST Pick " + name, more)
        const top = item("top")
        const middle = item("middle", {parentWorkEffortId: top})
        const ids = {top, middle, low: item("low", {parentWorkEffortId: middle}), other: item("other"),
            hidden: item("hidden", {visibilityEnumId: "WevRestricted"}), cancelled: item("cancelled", {statusId: "WeCancelled"}), done: item("done", {statusId: "WeComplete"}),
            acme: item("acme", {rootWorkEffortId: "ACME"})}
        const names = Object.fromEntries(Object.entries(ids).map(([name, id]) => [id, name]))
        const search = (parameters) => ask("projects.WorkItemServices.search#WorkItemOptions", {term: "boss_test pick", ...parameters})
        const picks = (parameters) => search(parameters).optionList.map(({value}) => names[value]).sort().join()
        const uses = (workEffortId) => Object.fromEntries(["parent", "subItem", "link", "moveTime"].map((use) => [use, picks({workEffortId, use})]))
        return {
            john: uses(middle),
            joe: as("joe.developer", () => ({...uses(middle), hidden: uses(ids.hidden),
                screen: post("WorkItems/WorkItemDetail/itemSearch", {workEffortId: middle, use: "parent", term: "boss_test pick"}, "get").json,
                // from a request in Commons, where Projects' entity filters do not apply
                request: postTo("component://mr-boss/screen/Commons.xml")("Requests/RequestDetail/workItemSearch", {term: "boss_test pick"}, "get")
                    .json.map(({value}) => names[value]).sort().join(),
                hire: search({term: "HIRE-1"}).optionList, key: search({term: "iron-1", workEffortId: middle}).optionList[0].value})),
            bad: search({workEffortId: middle, use: "other"}).errors, top, other: ids.other, done: ids.done,
        }
    },
    then({john, joe, bad, top, other, done}) {
        john == {parent: "done,hidden,other,top", subItem: "done,hidden,other", link: "acme,cancelled,done,hidden,low,other,top", moveTime: "hidden,low,other,top"}
        joe.parent == "done,other,top"
        joe.subItem == "done,other"
        joe.link == "acme,cancelled,done,low,other,top"
        joe.moveTime == "low,other,top"
        joe.hidden == {parent: "", subItem: "", link: "", moveTime: ""}
        joe.screen.map(({value}) => value).sort() == [top, other, done].sort()
        joe.request == "acme,cancelled,done,low,middle,other,top"
        joe.hire == []
        joe.key == "IRON-1"
        bad.includes("is not a use of a work item")
    },
})

feature("a person put on an item in a role and taken off it, by one who may change it", {
    allowMessageErrors: true,
    when() {
        const workEffortId = itemOfNobody("BOSS_TEST People")
        const change = (parameters) => ask("projects.WorkItemServices.change#WorkItemPerson", {workEffortId, ...parameters})
        const people = () => current("mantle.work.effort.WorkEffortParty", {workEffortId}).filter((row) => row.statusId === "WeptAssigned")
            .map((row) => row.partyId + " " + row.roleTypeId).sort().join()
        sys(() => call("create#mantle.party.Party", {partyId: "BOSS_TEST_LINKS_PRIVATE", partyTypeEnumId: "PtyPerson", privateOwnerUserId: "ORG_ZIZI_JD"}))
        const joe = {partyId: "ORG_ZIZI_JD"}
        const out = {
            added: [change(joe), change({...joe, roleTypeId: "Manager"})].map(({message, errors}) => errors || message), both: people(),
            refused: [change({...joe, roleTypeId: "Customer"}), change({...joe, roleTypeId: "Watcher"}), change({...joe, roleTypeId: "Manager", remove: true, app: "commons"}),
                change({partyId: "BOSS_TEST_LINKS_PRIVATE"}), change({partyId: "NO_SUCH_PARTY"})].map(({errors}) => errors),
            taken: change({partyId: "ORG_ZIZI_BD", remove: true}).message, left: people(),
        }
        // one who declined is asked again
        const row = current("mantle.work.effort.WorkEffortParty", {workEffortId, roleTypeId: "Assignee"})[0]
        sys(() => call("update#mantle.work.effort.WorkEffortParty", {workEffortPartyId: row.workEffortPartyId, statusId: "WeptDeclined"}))
        out.declined = people()
        change(joe)
        out.again = people()
        out.hire = as("joe.developer", () => ["HIRE-1", "NO_SUCH-1"].map((id) => change({...joe, workEffortId: id}).errors.replace(id, "it")))
        // the time of one's own on an item or a project one does not see
        out.timer = as("joe.developer", () => ["HIRE-1", "NO_SUCH-1", "HIRE"].map((id) =>
            ask("projects.TimeServices.start#Timer", {workEffortId: id}).errors.replace(id, "it")))
        sys(() => ec.entity.find("mantle.party.Party").condition("partyId", "BOSS_TEST_LINKS_PRIVATE").deleteAll())
        return out
    },
    then({added, both, refused, taken, left, declined, again, hire, timer}) {
        added == ["Joe Developer added as Assignee", "Joe Developer added as Manager"]
        both == "ORG_ZIZI_BD Assignee,ORG_ZIZI_JD Assignee,ORG_ZIZI_JD Manager"
        refused.slice(0, 3).every((error) => error.includes("is not a role of a person on a work item"))
        refused.slice(3).every((error) => error.includes("is not someone a work item can be assigned to"))
        taken.includes("is not Assignee any more")
        left == "ORG_ZIZI_JD Assignee,ORG_ZIZI_JD Manager"
        declined == "ORG_ZIZI_JD Manager"
        again == left
        hire[0].includes("is not available")
        hire[0] == hire[1]
        timer.every((error) => error.endsWith(": Task it is not available"))
    },
})

feature("an item with time is deleted when its time goes to another item of the project: all of it or none", {
    allowMessageErrors: true,
    when() {
        const [from, to, acme] = [itemOfNobody("BOSS_TEST Time from"), itemOfNobody("BOSS_TEST Time to"), itemOfNobody("BOSS_TEST Time away", {rootWorkEffortId: "ACME"})]
        const at = (hour) => new Date(`2026-07-02T${hour}:00:00Z`)
        const log = (partyId, hour) => sys(() => call("mantle.work.TimeServices.store#TimeEntry", {partyId, workEffortId: from, fromDate: at(hour), hours: 1})).timeEntryId
        const invoiceId = all("mantle.account.invoice.Invoice", {}).map((row) => row.invoiceId).sort()[0]
        const mine = log("EX_JOHN_DOE", "08")
        const set = (timeEntryId, fields) => sys(() => call("update#mantle.work.time.TimeEntry", {timeEntryId, ...fields}))
        const remove = (moveTimeTo) => ask("commons.TaskServices.delete#OwnTask", {workEffortId: from, app: "projects", moveTimeTo})
        const said = () => { const { timeOf } = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemDelete.js"); return sys(() => timeOf(from)) }
        set(mine, {invoiceId})
        const single = [said().text, remove(to).errors]
        set(mine, {invoiceId: null})
        const [second, joes] = [log("EX_JOHN_DOE", "10"), log("ORG_ZIZI_JD", "08")]
        const where = () => [mine, second, joes].map((timeEntryId) => one("mantle.work.time.TimeEntry", {timeEntryId}).workEffortId)
        const out = {ids: {from, to}, single, time: [said()], errors: [remove(null), remove(acme), remove(from), remove("NO_SUCH-1")].map(({errors}) => errors)}
        set(mine, {invoiceId})
        set(second, {thruDate: null, hours: null})
        out.locked = remove(to).errors
        out.time.push(said(), as("joe.developer", said))
        set(mine, {invoiceId: null})
        set(second, {thruDate: at("11"), hours: 1})
        const {timesheetId} = one("mantle.work.time.TimeEntry", {timeEntryId: mine})
        const week = (statusId) => sys(() => ec.entity.find("mantle.work.time.Timesheet").condition({timesheetId}).updateAll({statusId}))
        const {statusId} = one("mantle.work.time.Timesheet", {timesheetId})
        week("TmshCompleted")
        out.submitted = remove(to).errors
        week(statusId)
        sys(() => {
            call("create#mantle.humanres.payroll.PayrollInput", {payrollInputId: "BOSS_TEST_PAID", statusId: "PinFinalized"})
            call("create#mantle.humanres.payroll.PayrollInputSource", {payrollInputId: "BOSS_TEST_PAID", recordEntityName: "mantle.work.time.TimeEntry",
                recordId: mine, activeSourceKey: "BOSS_TEST_PAID"})
        })
        out.paid = remove(to).errors
        sys(() => ["PayrollInputSource", "PayrollInput"].forEach((name) =>
            ec.entity.find("mantle.humanres.payroll." + name).condition("payrollInputId", "BOSS_TEST_PAID").deleteAll()))
        // Joe owns the item but not John's time
        sys(() => call("update#mantle.work.effort.WorkEffort", {workEffortId: from, ownerPartyId: "ORG_ZIZI_JD"}))
        out.byJoe = as("joe.developer", () => remove(to).errors)
        out.stayed = where()
        out.done = remove(to)
        return {...out, moved: where(), gone: one("mantle.work.effort.WorkEffort", {workEffortId: from}) == null,
            hours: one("mantle.work.effort.WorkEffort", {workEffortId: to}).actualWorkTime}
    },
    then({ids, single, time, errors, locked, submitted, paid, byJoe, stayed, done, moved, gone, hours}) {
        errors[0].includes("has time logged")
        errors[1].includes("Choose another open item of the same project")
        errors[2].includes("Choose another open item of the same project")
        errors[3].includes("Task NO_SUCH-1 is not available")
        single[0] == "Its time entry goes to another open item of the same project"
        single[1].includes("is not deleted, as its time entry may not be moved: 1 invoiced")
        // the dialog's words: what becomes of the time, or whose timer keeps the item
        time.map(({running}) => running) == [false, true, true]
        time[0].text == "Its 3 time entries go to another open item of the same project"
        time[1].text.startsWith("Your timer runs on it") && time[2].text.startsWith("A timer runs on it")
        locked.includes("not all of its 3 time entries may be moved: 1 invoiced, 1 with the timer running")
        submitted.includes("may be moved: 2 in a submitted week")
        paid.includes("may be moved: 1 paid by payroll")
        byJoe.includes("may be moved: 2 not yours to change")
        stayed == [ids.from, ids.from, ids.from]
        done.errors == ""
        moved == [ids.to, ids.to, ids.to]
        gone
        hours == 3
    },
})

// Joe copies Bob's item: of its three sub-items one is Restricted and one cancelled
// Dev A is on the item and not on its project; ACME shares its new items here
feature("a copy has the item's fields, open plan, labels and sub-items, its files, and its people who are on the project; what is internal stays so; never its notes, time or what the user may not see", {
    allowMessageErrors: true,
    when() {
        const WORK = "mantle.work.effort.WorkEffort"
        const item = (name, more) => itemOfNobody("BOSS_TEST Copied " + name, more)
        const fields = { purposeEnumId: "WepFix", priority: 2, description: "Say **why**", estimatedWorkTime: 6, remainingWorkTime: 1, estimatedPoints: 3 }
        const [top, moved] = [item("top", fields), item("elsewhere", { visibilityEnumId: "WevWorkGroup" })]
        const part = item("part", { parentWorkEffortId: top, sequenceNum: 2 })
        item("below", { parentWorkEffortId: part })
        item("open", { parentWorkEffortId: moved, visibilityEnumId: "WevGeneral" })
        item("first", { parentWorkEffortId: top, sequenceNum: 1, assignToPartyId: "ORG_ZIZI_JD" })
        item("hidden", { parentWorkEffortId: top, visibilityEnumId: "WevRestricted" })
        item("cancelled", { parentWorkEffortId: top, statusId: "WeCancelled" })
        const contracted = item("contracted")
        const { open, done, customFieldIds } = asNobody(() => {
            const plan = (name, statusId) => call("mantle.work.ProjectServices.create#" + name, { rootWorkEffortId: "IRON", workEffortName: "BOSS_TEST copy " + name, statusId }).workEffortId
            const [open, done] = [plan("Release", "WeInPlanning"), plan("Milestone", "WeInPlanning")]
            for (const [planWorkEffortId, assocTypeEnumId] of [[open, "WeatRelease"], [done, "WeatMilestone"]]) call("mantle.work.TaskServices.set#TaskPlanItem", { workEffortId: top, assocTypeEnumId, planWorkEffortId })
            call("update#" + WORK, { workEffortId: done, statusId: "WeComplete" })
            call("mantle.work.TaskServices.add#TaskLabel", { workEffortId: top, workEffortCategoryId: "BOSS_DEMO_LBL_UI" })
            call("mantle.work.WorkEffortServices.create#WorkEffortContent", { workEffortId: top, contentTypeEnumId: "WectDesign", description: "How", contentFile: uploadedFile("how.txt", "BOSS_TEST bytes") })
            call("create#" + WORK + "Party", { workEffortId: top, partyId: "ORG_ZIZI_DEVA", roleTypeId: "Assignee", statusId: "WeptAssigned", fromDate: ec.user.nowTimestamp })
            call("create#" + WORK + "Setting", { workEffortId: "ACME", settingTypeEnumId: "WstShareNewItems", settingValue: "Y" })
            const FIELD = "moqui.entity.CustomField"
            const defined = (fieldKey, more) => call("create#" + FIELD, { entityName: WORK, fieldKey, label: fieldKey, fieldTypeEnumId: "CftText", ...more }).customFieldId
            const customFieldIds = [defined("bossTestText"), defined("bossTestPick", { fieldTypeEnumId: "CftChoice" }), defined("bossTestLimited", { limitToGroups: "Y" }), defined("bossTestRead", { limitToGroups: "Y" })]
            call("create#" + FIELD + "UserGroup", { customFieldId: customFieldIds[3], userGroupId: "ALL_USERS", mayChange: "N" })
            for (const [optionValue, thruDate] of [["one", null], ["gone", "2026-01-01 00:00:00"]]) call("create#" + FIELD + "Option", { customFieldId: customFieldIds[1], optionValue, label: optionValue, thruDate })
            call("update#" + WORK, { workEffortId: top, customFields: { bossTestText: "Kept", bossTestPick: "gone", bossTestLimited: "Private", bossTestRead: "Set" } })
            call("update#" + WORK, { workEffortId: contracted, customFields: { bossTestLimited: "Private", bossTestRead: "Set" } })
            call("update#" + WORK, { workEffortId: part, customFields: { bossTestPick: "one" } })
            return { open, done, customFieldIds }
        })
        sys(() => call("mantle.work.TaskServices.add#TaskComment", { workEffortId: top, body: "BOSS_TEST stays" }))
        const copyOf = (workEffortId, more) => ask("projects.WorkItemServices.copy#WorkItem", { workEffortId, ...more })
        const tree = (id) => { const row = one(WORK, { workEffortId: id }); return [row.workEffortName, ...all(WORK, { parentWorkEffortId: id }).sort((left, right) => left.sequenceNum - right.sequenceNum).map((child) => tree(child.workEffortId))] }
        const peopleOf = (workEffortId) => current(WORK + "Party", { workEffortId }).map(({ partyId, roleTypeId }) => partyId + " " + roleTypeId).sort()
        const filesOf = (workEffortId) => all(WORK + "Content", { workEffortId })
        const out = as("joe.developer", () => {
            const form = render("apps/Projects/WorkItems/WorkItemDetail/Copy", { workEffortId: top })
            const usual = copyOf(top, { operationKey: "BOSS_TEST_COPY" })
            const again = copyOf(top, { operationKey: "BOSS_TEST_COPY" })
            const whole = copyOf(top, { title: "BOSS_TEST Copied whole", parts: ["people"] })
            const away = copyOf(moved, { rootWorkEffortId: "ACME", parts: ["subItems"] })
            const several = ask("projects.WorkItemServices.bulk#WorkItems", { action: "copy", workEffortIds: [top, contracted], parts: [] }).message
            return { form, usual, again, whole, away, several, hidden: copyOf(one(WORK, { workEffortName: "BOSS_TEST Copied hidden" }).workEffortId) }
        })
        // Bob, as one who works on the project and for none of our organizations
        const ofBob = (fields) => asNobody(() => bobs.forEach(({ partyRelationshipId }) => call("update#mantle.party.PartyRelationship", { partyRelationshipId, ...fields })))
        const bobs = current("mantle.party.PartyRelationship", { fromPartyId: "ORG_ZIZI_BD" })
        ofBob({ thruDate: ec.user.nowTimestamp })
        out.contractor = as("bob.developer", () => copyOf(contracted))
        ofBob({ thruDate: null })
        asNobody(() => {
            call("delete#" + WORK + "Setting", { workEffortId: "ACME", settingTypeEnumId: "WstShareNewItems" })
            customFieldIds.forEach((customFieldId) => ec.entity.find("moqui.entity.CustomField").condition({ customFieldId }).one().set("thruDate", new Date("2026-01-01")).update())
        })
        const partCopy = one(WORK, { parentWorkEffortId: out.usual.workEffortId, workEffortName: "BOSS_TEST Copied part" })
        const [row, file] = [one(WORK, { workEffortId: out.usual.workEffortId }), filesOf(out.usual.workEffortId)[0]]
        const original = filesOf(top)[0]
        return { ...out, top, open, row, custom: [row.customFields, partCopy.customFields].map((map) => ({ ...map })),
            awaySeen: [{ workEffortId: out.away.workEffortId }, { parentWorkEffortId: out.away.workEffortId }].map((ids) => one(WORK, ids).visibilityEnumId), tree: tree(out.usual.workEffortId), values: sys(() => ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js").values(out.usual.workEffortId)),
            people: [out.usual, out.whole].map(({ workEffortId }) => peopleOf(workEffortId)), wholeFiles: filesOf(out.whole.workEffortId).length,
            file: file && [file.contentTypeEnumId, file.description, file.contentLocation === original.contentLocation, sys(() => String(ec.resource.getLocationText(file.contentLocation, false)))],
            links: current(WORK + "Assoc", { workEffortId: out.usual.workEffortId }).map(({ toWorkEffortId, workEffortAssocTypeEnumId }) => [toWorkEffortId, workEffortAssocTypeEnumId]),
            notes: all("mantle.work.effort.WorkEffortCommEvent", { workEffortId: out.usual.workEffortId }).length }
    },
    then({ form, usual, again, whole, away, several, contractor, hidden, top, open, row, custom, awaySeen, tree, values, people, wholeFiles, file, links, notes }) {
        ["Sub-items (3)", "Files (1)", "People (3), who are each told", "Link to the original"].filter((text) => !form.output.includes(text)) == []
        usual.message == `Copied as ${usual.workEffortId} with 3 sub-items: BOSS_TEST Copied top (copy); 1 sub-item that you may not see was not copied; custom fields not copied in full: bossTestPick, bossTestRead; 1 value of a custom field that you may not see was not copied`
        several.endsWith("; custom fields not copied in full: bossTestPick, bossTestRead; 2 values of custom fields that you may not see were not copied") == true
        // only who works for the company is told of what they may not see
        contractor.message == `Copied as ${contractor.workEffortId}: BOSS_TEST Copied contracted (copy); custom fields not copied in full: bossTestRead`
        tree == ["BOSS_TEST Copied top (copy)", ["BOSS_TEST Copied first"], ["BOSS_TEST Copied part", ["BOSS_TEST Copied below"]]]
        [again.workEffortId, again.message.startsWith("Copied already as")] == [usual.workEffortId, true]
        [values.type, values.priority, values.description, values.estimate, values.remaining, values.points] == ["WepFix", "2", "Say **why**", "6", "6", "3"]
        [values.release, values.milestone, values.labels] == [open, "", "BOSS_DEMO_LBL_UI"]
        [row.statusId, row.ownerPartyId] == ["WeInPlanning", "ORG_ZIZI_JD"]
        people == [["ORG_ZIZI_JD Reporter"], ["ORG_ZIZI_BD Assignee", "ORG_ZIZI_JD Reporter"]]
        file == ["WectDesign", "How", false, "BOSS_TEST bytes"]
        links == [[top, "WeatClone"]]
        [notes, wholeFiles] == [0, 0]
        whole.message == `Copied as ${whole.workEffortId}: BOSS_TEST Copied whole; not put on it, as not on the project: ${whole.message.split("on the project: ").pop()}`
        whole.offProjectPartyIds == ["ORG_ZIZI_DEVA"]
        custom == [{ bossTestText: "Kept" }, { bossTestPick: "one" }]
        away.message == `Copied as ${away.workEffortId} with 1 sub-item: BOSS_TEST Copied elsewhere; 1 work item stays internal, though the project shares new items: share it by hand if its client is to see it`
        awaySeen == ["WevWorkGroup", "WevGeneral"]
        hidden == null || !hidden.workEffortId
    },
})

feature("a task linked to a request that its owner does not find is kept, and the answer says why", {
    allowMessageErrors: true,
    when() {
        const workEffortId = itemOfNobody("BOSS_TEST Linked to a request")
        const requestId = sys(() => {
            const made = call("create#mantle.request.Request", {requestName: "BOSS_TEST Request of the task", statusId: "ReqSubmitted"}).requestId
            call("create#mantle.request.RequestWorkEffort", {requestId: made, workEffortId})
            return made
        })
        const deleted = ask("commons.TaskServices.delete#OwnTask", {workEffortId, app: "projects"})
        return {deleted, kept: one("mantle.work.effort.WorkEffort", {workEffortId}) != null,
            links: sys(() => all("mantle.request.RequestWorkEffort", {requestId})).length}
    },
    then({deleted, kept, links}) {
        deleted.errors.includes("has a record that you may not see, so it is not deleted")
        kept
        links == 1
    },
})
