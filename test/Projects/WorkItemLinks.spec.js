// Projects WorkItemDetail between items, projects and people (screen/Shared/WorkItemDetail.xml; design-projects.md §5
// WorkItemDetail): the links with a dependency's lag, who may see, change and link an item (Joe Developer on IRON's team, not
// on HIRE; impl-projects.md F1), what the searches for a parent, a sub-item, a link or a taker of time name, its people, a clone,
// a move to another project with the subtree, and a delete, with the time it moves. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemLinks
const {detail, post, sys, as, one, all, current, keep, itemOfNobody, postTo, ask, pageOf} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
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

feature("Clone numbers the copy in the project; Move to project takes the item with its sub-items to a project the user is on; Delete for the owner of an item with no time, its links and labels with it", {
    allowMessageErrors: true,
    when() {
        const parent = post("WorkItems/List/quickAdd", { workEffortName: "BOSS_TEST Mover", projectId: "IRON", keep: "{}" })
        const mover = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover" })[0]
        post("WorkItems/WorkItemDetail/addSubItem", { workEffortId: mover.workEffortId, workEffortName: "BOSS_TEST Mover child" })
        const child = all("mantle.work.effort.WorkEffort", { workEffortName: "BOSS_TEST Mover child" })[0]
        const cloned = post("WorkItems/WorkItemDetail/cloneTask", { workEffortId: child.workEffortId })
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
        deleted.errors.includes("has requests, so it is not deleted")
        kept
        links == 1
    },
})
