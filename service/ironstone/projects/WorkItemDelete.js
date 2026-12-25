/* What a work item is deleted with (commons/TaskServices.xml delete#OwnTask): what keeps it from being deleted, the links that go
 * with it, and its time, which goes to another item. The caller checks the user's right to delete the item. CC0 plus patent
 * grant. */
const {find, one} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const {DONE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const {past} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkRows.js")
const ENTRY = "mantle.work.time.TimeEntry"
const WORK = "mantle.work.effort.WorkEffort"
const L = text => ec.l10n.localize(text)
const RECORD = {recordEntityName: WORK}
// What is lost with the item, so keeps it: the word for it and where it is, each entity with the field that names the item.
const HOLD = [
    ["sub-items", [WORK, "parentWorkEffortId"], [WORK, "rootWorkEffortId"]],
    ["comments", [WORK + "CommEvent"]],
    ["files", [WORK + "Content"]],
    ["requests", ["mantle.request.RequestWorkEffort"], ["mantle.request.RequestRecord", "recordId", RECORD]],
    ["branches", [WORK + "GitRef"]],
    ["commits", [WORK + "GitCommit"]],
    ["merge requests", [WORK + "GitMergeRequest"]]
]
// What goes with it: its links and labels, its repeat rule and its place in a series, who follows it, and that users had it open.
const LINKS = [
    [WORK + "Assoc", "workEffortId"],
    [WORK + "Assoc", "toWorkEffortId"],
    [WORK + "CategoryAppl", "workEffortId"],
    [WORK + "Record", "workEffortId"],
    [WORK + "Record", "recordId", RECORD],
    [WORK + "RecurrenceInstance", "workEffortId"],
    [WORK + "Recurrence", "workEffortId"],
    [WORK + "Reminder", "workEffortId"],
    ["mantle.work.effort.WikiPageWorkEffort", "workEffortId"],
    ["mantle.record.RecordFollower", "recordId", RECORD],
    ["moqui.screen.UserRecentRecord", "recordId", RECORD]
]
// Read past the filters: the caller checked the user's right to delete the item, and a request, a time entry or a follower of it
// may be one the user does not find.
const rows = ([entity, field = "workEffortId", more = {}], workEffortId) =>
    find(entity, {[field]: workEffortId, ...more}).disableAuthz()
const hasTime = workEffortId => rows([ENTRY], workEffortId).count() > 0
// Whether the user sees a row that keeps the item: a sub-item or a request may be one that its page leaves out
const SEES = {
    "sub-items": row => ec.resource.script("component://mr-mantle/service/mantle/work/WorkAccess.js").seenByUser([row.workEffortId]).size > 0,
    requests: ({requestId}) =>
        ec.resource
            .script("component://mr-mantle/service/mantle/request/RequestScope.js")
            .visible(find("mantle.request.Request", {requestId}).disableAuthz().one())
}
/* Why the item is not deleted, in a few words each; empty when it may be. What the user does not see is not said to be of a kind.
 * Its time is no reason in a project: it goes to another item. */
function hindrances(workEffortId) {
    const found = []
    let unseen = false
    for (const [word, ...places] of HOLD) {
        const held = places.flatMap(place => (SEES[word] ? Array.from(rows(place, workEffortId).list()) : rows(place, workEffortId).count() ? [true] : []))
        const seen = SEES[word] ? held.filter(SEES[word]) : held
        if (seen.length) found.push(L(word))
        if (seen.length < held.length) unseen = true
    }
    if (unseen) found.push(L("a record that you may not see"))
    if (!one(WORK, {workEffortId})?.rootWorkEffortId && hasTime(workEffortId)) found.push(L("time logged"))
    // private notes go with it, unsaid (Mantle's delete#WorkEffort)
    const known = [WORK, WORK + "Party", ENTRY, "mantle.party.communication.CommunicationEvent"]
    const settled = [...known, ...LINKS.map(([entity]) => entity), ...HOLD.flatMap(([, ...places]) => places.map(([entity]) => entity))]
    if (found.length) return found
    const others = past(() => one(WORK, {workEffortId})?.findRelatedFk(settled).length)
    return others ? [L("other records")] : found
}
/* The links and labels that go with the item, in words: "2 links and 1 label"; empty for none. */
function goesWith(workEffortId) {
    const count = entity =>
        LINKS.filter(([name]) => name === entity).reduce((sum, place) => sum + rows(place, workEffortId).count(), 0)
    const [links, labels] = [count(WORK + "Assoc") + rows(LINKS[3], workEffortId).count(), count(WORK + "CategoryAppl")]
    return [
        links && ec.resource.expand(links === 1 ? "${count} link" : "${count} links", "", {count: links}),
        labels && ec.resource.expand(labels === 1 ? "${count} label" : "${count} labels", "", {count: labels})
    ]
        .filter(Boolean)
        .join(L(" and "))
}
/* The item's time, null for none: text, what becomes of it, and running, whether a timer on it keeps the item for now. */
function timeOf(workEffortId) {
    const entries = Array.from(rows([ENTRY], workEffortId).selectField("partyId,fromDate,thruDate").list())
    if (!entries.length) return null
    const timers = entries.filter(({fromDate, thruDate}) => fromDate != null && thruDate == null)
    const count = entries.length
    return {
        running: timers.length > 0,
        text: !timers.length
            ? ec.resource.expand(
                  count === 1
                      ? "Its time entry goes to another open item of the same project"
                      : "Its ${count} time entries go to another open item of the same project",
                  "",
                  {count}
              )
            : timers.some(({partyId}) => partyId === ec.user.userAccount?.partyId)
              ? L("Your timer runs on it: stop it first, then delete the item")
              : L("A timer runs on it: the item can be deleted once the timer is stopped")
    }
}
/* Removes the links of the item; false with an error. */
function unlink(workEffortId) {
    return LINKS.every(place => {
        for (const row of rows(place, workEffortId).list())
            ec.service.sync().name("delete#" + place[0]).parameters(row.getPrimaryKeys()).disableAuthz().call()
        return !ec.message.hasError()
    })
}
/* The condition for the work items that may take the time of an item: open, and in the item's own project, as the rates and the
 * billing of time are the project's. The time of an item of no project goes nowhere. */
function takers(item) {
    const cf = ec.entity.conditionFactory
    return cf.makeCondition(
        [
            cf.makeCondition("workEffortTypeEnumId", "equals", "WetTask"),
            cf.makeCondition("rootWorkEffortId", "equals", item.rootWorkEffortId || "_NONE_"),
            cf.makeCondition("workEffortId", "not-equals", item.workEffortId),
            cf.makeCondition("statusId", "not-in", DONE)
        ],
        "and"
    )
}
/* Why the user may not move a time entry, null when they may; row is find#TimeEntryRows', undefined for one they do not see. */
function refusal(row, isPaid) {
    if (row?.invoiced) return "${count} invoiced"
    if (row?.running) return "${count} with the timer running"
    if (row?.locked) return "${count} in a submitted week"
    if (row && isPaid) return "${count} paid by payroll"
    return row?.canEdit ? null : "${count} not yours to change"
}
/* Moves every time entry of the item to another item that the user may change, or none of them: false, with an error that
 * counts the entries by why the user may not move them. */
function moveAll(item, toWorkEffortId, app) {
    const {workEffortId} = item
    const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters).call() || {}
    call("mantle.work.TaskServices.get#TaskAccess", {workEffortId: toWorkEffortId, need: "update", app})
    if (ec.message.hasError()) return false
    if (!find(WORK, {workEffortId: toWorkEffortId}).condition(takers(item)).count()) {
        ec.message.addError(
            ec.resource.expand("Choose another open item of the same project for the time of ${workEffortId}", "", {workEffortId})
        )
        return false
    }
    // locked, so that none is invoiced or paid between the check and the move
    const ids = Array.from(rows([ENTRY], workEffortId).orderBy("timeEntryId").forUpdate(true).list(), row => row.timeEntryId)
    if (!ids.length) return true
    const {rowList} = call("ironstone.projects.TimeServices.find#TimeEntryRows", {list: "all", timeEntryIds: ids, pageNoLimit: true})
    const seen = new Map(Array.from(rowList || [], row => [row.timeEntryId, row]))
    const paid = ec.service
        .sync()
        .name("mantle.humanres.PayrollInputServices.check#SourceUse")
        .parameters({recordEntityName: ENTRY, recordIdList: ids})
        .disableAuthz()
        .call()
    if (ec.message.hasError()) return false
    const paidIds = new Set(paid.finalizedIdList)
    const reasons = {}
    for (const id of ids) {
        const reason = refusal(seen.get(id), paidIds.has(id))
        if (reason) reasons[reason] = (reasons[reason] || 0) + 1
    }
    if (Object.keys(reasons).length) {
        const why = Object.entries(reasons)
            .map(([reason, count]) => ec.resource.expand(reason, "", {count}))
            .join(", ")
        ec.message.addError(
            ec.resource.expand(
                ids.length === 1
                    ? "${workEffortId} is not deleted, as its time entry may not be moved: ${why}"
                    : "${workEffortId} is not deleted, as not all of its ${total} time entries may be moved: ${why}",
                "",
                {workEffortId, total: ids.length, why}
            )
        )
        return false
    }
    return ids.every(timeEntryId => {
        call("mantle.work.TimeServices.store#TimeEntry", {timeEntryId, workEffortId: toWorkEffortId})
        return !ec.message.hasError()
    })
}
;({hindrances, hasTime, goesWith, timeOf, unlink, takers, moveAll})
