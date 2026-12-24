/* A change of several work items at once (WorkItemServices.xml bulk#WorkItems): each in its own transaction by the service that
 * changes it alone, so one that is refused is named with its reason and the others go on; who is on them is told once for all. */
const {one, text} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const edit = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js")
const customs = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCustom.js")
const copying = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCopy.js")
const closing = ec.resource.script("component://mr-mantle/service/mantle/work/WorkClosing.js")
const WORK = "mantle.work.effort.WorkEffort"
const MOST = 200
// the ids and the reasons that the message names; the answer's failures has them all
const NAMED = 5
const KEY_LENGTH = 40
// two saves of a set of people or labels at once: the second reads what the first wrote and puts its own to it
const TRIES = 3
const NONE = "_none"
const L = (words, values) => ec.resource.expand(words, "", values || {})

// ===== what the form of the list posts =====

const PLAIN = "type,status,resolution,priority,milestone,release,sprint,component,parent,start,due,estimate,visibility".split(",")
// The parameters of bulk#WorkItems from those the forms of the list post (get(name)): a field left empty stays as it is on each
// item, None or its Clear box empties it, and the people are set, added or taken off as peopleMode says. parameters is the request, for its
// custom fields, of which clearCustom names those that are emptied.
function posted(get, parameters = {}) {
    const values = {}
    for (const field of PLAIN) {
        const value = text(get(field))
        if (value) values[field] = value === NONE ? "" : value
        else if (get(field + "Clear") === "Y") values[field] = ""
    }
    const people = text(get("people"))
    const mode = get("peopleMode") || "set"
    if (mode === "none") values.assignees = ""
    else if (people && mode === "set") values.assignees = people
    return {
        action: get("bulk"),
        workEffortIds: get("selectedIds"),
        values,
        custom: customs.postedOfMany(parameters, edit.listOf(get("clearCustom"))),
        addAssignees: mode === "add" ? people : null,
        removeAssignees: mode === "remove" ? people : null,
        addLabels: text(get("addLabels")) || null,
        removeLabels: text(get("removeLabels")) || null,
        note: get("note") || null,
        notePrivate: get("notePrivate") === "true",
        rootWorkEffortId: get("toProjectId") || null,
        parts: edit.listOf(get("copyParts")),
        operationKey: get("operationKey") || null
    }
}

// ===== the change =====

const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters).requireNewTransaction(true).call() || {}

// Saves the fields and the note of an item: true when something changed.
function save(workEffortId, {values, custom, sets, note, notePrivate}) {
    for (let tries = 1; ; tries++) {
        const read = {}
        const wanted = {...values}
        // in a transaction of its own: the request's keeps what it read before, on the next try too
        const now = sets.length
            ? ec.transaction.runRequireNew(null, "Error reading a work item", () => edit.values(workEffortId))
            : {}
        for (const {field, add, remove} of sets) {
            read[field] = now[field]
            wanted[field] = edit
                .listOf(now[field])
                .filter(id => !remove.includes(id))
                .concat(add)
                .join(",")
        }
        const out = call("ironstone.projects.WorkItemServices.update#WorkItem", {
            workEffortId,
            values: wanted,
            readValues: read,
            custom,
            note,
            notePrivate
        })
        if (ec.message.hasError()) return false
        if (out.saved) return !!(Array.from(out.changedFields || []).length || out.communicationEventId)
        if (tries === TRIES) {
            ec.message.addError(out.message)
            return false
        }
    }
}
// Moves an item with its sub-items; one that was elsewhere (a set of ids) and went along with its parent just now counts as moved.
// The project it leaves and the one it goes to are checked as Commons does: the user is on it, or manages Projects and sees it.
function move(workEffortId, {rootWorkEffortId, elsewhere}, item) {
    if (item.rootWorkEffortId === rootWorkEffortId) return elsewhere.has(workEffortId)
    for (const project of [rootWorkEffortId, item.rootWorkEffortId].filter(Boolean)) {
        call("ironstone.commons.TaskServices.check#Project", {rootWorkEffortId: project})
        if (ec.message.hasError()) return false
    }
    // an item keeps its organization (mr-mantle OrganizationScope.js), so it goes to a project of the same one only
    const {organizationPartyId} = item
    if (organizationPartyId && one(WORK, {workEffortId: rootWorkEffortId})?.organizationPartyId !== organizationPartyId) {
        ec.message.addError(L("the project is of another organization"))
        return false
    }
    call("mantle.work.TaskServices.update#Task", {workEffortId, rootWorkEffortId})
    return true
}
function remove(workEffortId) {
    call("ironstone.commons.TaskServices.delete#OwnTask", {workEffortId, app: "projects"})
    return true
}
// A key of its own for each item, of the 40 characters a key may have.
function keyOf(operationKey, workEffortId) {
    const key = operationKey + ":" + workEffortId
    return key.length <= KEY_LENGTH ? key : ec.resource.digestText(key).slice(0, KEY_LENGTH)
}
// Copies an item with the parts asked, under the copy of its parent when that was chosen too; one that went along with its parent just
// now is copied. copied has {copyId, isNew} by the id of the original, and told adds up what the message says of them all.
function copy(workEffortId, {rootWorkEffortId, title, parts, operationKey, isJob, copied, told}, item) {
    if (copied.has(workEffortId)) return copied.get(workEffortId).isNew
    const out = call("ironstone.projects.WorkItemServices.copy#WorkItem", {
        workEffortId,
        title,
        rootWorkEffortId,
        parentWorkEffortId: copied.get(item.parentWorkEffortId)?.copyId || null,
        parts,
        isJob,
        operationKey: operationKey && keyOf(operationKey, workEffortId)
    })
    if (ec.message.hasError()) return false
    const isNew = !out.alreadyMade
    for (const [id, copyId] of Object.entries(out.copies || {})) copied.set(id, {copyId, isNew})
    told.message = out.message
    if (!isNew) return false
    told.hiddenCount += out.hiddenCount || 0
    told.internalCount += out.internalCount || 0
    told.hiddenFieldCount += out.hiddenFieldCount || 0
    for (const list of ["offProjectPartyIds", "leftFields"])
        told[list] = Array.from(new Set([...told[list], ...Array.from(out[list] || [])]))
    return true
}
const ACTIONS = {edit: save, move, copy, delete: remove}

// Runs the action on one item: {changed, reason (why not, or null)}. Its errors are its own and mark no other item.
function runOne(workEffortId, action, asked) {
    ec.message.pushErrors()
    try {
        const access =
            ec.service
                .sync()
                .name("mantle.work.TaskServices.get#TaskAccess")
                .parameters({workEffortId, need: "check", app: "projects"})
                .call() || {}
        if (!access.visible) return {reason: L("not available")}
        if ((action !== "copy" && !access.canUpdate) || (action === "delete" && !access.canManage && !access.isOwner))
            return {reason: L("you may not change it")}
        const changed = ACTIONS[action](workEffortId, asked, access.workEffort)
        return {
            changed,
            reason: ec.message.hasError()
                ? ec.message
                      .getErrorsString()
                      .trim()
                      .replace(/\s*\n\s*/g, "; ")
                : null
        }
    } catch (error) {
        return {reason: String(error?.message || error)}
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// The failures in words, the items with the same reason together.
function reasonsOf(failures) {
    const by = new Map()
    for (const {workEffortId, reason} of failures) by.set(reason, (by.get(reason) || []).concat(workEffortId))
    const parts = Array.from(by, ([reason, ids]) => {
        const more = ids.length > NAMED ? L(" and ${count} more", {count: ids.length - NAMED}) : ""
        return ids.length === 1 && reason.startsWith(ids[0]) ? reason : ids.slice(0, NAMED).join(", ") + more + ": " + reason
    })
    return parts.slice(0, NAMED).join(". ") + (parts.length > NAMED ? L(", and other reasons") : "")
}
const SAME_TEXT = ["${count} was so already", "${count} were so already"]
const COPIED_TEXT = ["${count} was copied already", "${count} were copied already"]
const DONE_TEXT = {
    edit: ["${count} work item changed", "${count} work items changed"],
    move: ["${count} work item moved", "${count} work items moved"],
    copy: ["${count} work item copied", "${count} work items copied"],
    delete: ["${count} work item deleted", "${count} work items deleted"]
}
function messageOf(action, doneCount, sameCount, failures) {
    const parts = []
    if (doneCount || (!sameCount && !failures.length))
        parts.push(L(DONE_TEXT[action][doneCount === 1 ? 0 : 1], {count: doneCount}))
    if (sameCount) parts.push(L((action === "copy" ? COPIED_TEXT : SAME_TEXT)[sameCount === 1 ? 0 : 1], {count: sameCount}))
    if (failures.length) parts.push(L("${count} not: ${reasons}", {count: failures.length, reasons: reasonsOf(failures)}))
    return parts.join("; ")
}

// Whether what is asked is a change at all; an error when it is not.
function valid(action, ids, {values, custom, sets, note, rootWorkEffortId}) {
    const wrong = message => {
        ec.message.addError(message)
        return false
    }
    if (!Object.hasOwn(ACTIONS, action)) return wrong(L("${action} is not a bulk change", {action}))
    if (!ids.length) return wrong(L("Select one or more work items first"))
    if (ids.length > MOST)
        return wrong(L("${count} work items are selected: change ${most} at most at once", {count: ids.length, most: MOST}))
    const unknown = Object.keys(values).filter(field => !edit.isField(field))
    if (unknown.length) return wrong(L("${field} is not a field of a work item", {field: unknown.join(", ")}))
    if (action === "edit" && !Object.keys(values).length && !Object.keys(custom).length && !sets.length && !note) return wrong(L("Choose what to change"))
    if (action === "move" && !rootWorkEffortId) return wrong(L("Choose the project to move to"))
    return true
}

// What is asked, checked: {action, ids, asked}; null, with an error, when it is no change.
function askedOf(p) {
    const given = p.values == null ? {} : edit.mapOf("values", p.values)
    if (!given) return null
    const listed = Array.isArray(p.workEffortIds) ? p.workEffortIds : text(p.workEffortIds).split(",")
    const ids = Array.from(new Set(listed.map(text).filter(Boolean)))
    const asked = {
        values: given,
        custom: p.custom || {},
        // what is set whole is not added to besides
        sets: [
            {field: "assignees", add: edit.listOf(p.addAssignees), remove: edit.listOf(p.removeAssignees)},
            {field: "labels", add: edit.listOf(p.addLabels), remove: edit.listOf(p.removeLabels)}
        ].filter(({field, add, remove}) => !(field in given) && (add.length || remove.length)),
        note: text(p.note) ? p.note : null,
        notePrivate: !!p.notePrivate,
        rootWorkEffortId: p.rootWorkEffortId || null,
        title: p.title || null,
        parts: p.parts == null ? null : edit.listOf(p.parts),
        operationKey: p.operationKey || null
    }
    const action = p.action || "edit"
    return valid(action, ids, asked) ? {action, ids, asked} : null
}
// Those of the items that are not in the project.
const placedElsewhere = (ids, rootWorkEffortId) =>
    new Set(
        Array.from(
            ec.entity
                .find("mantle.work.effort.WorkEffort")
                .condition("workEffortId", "in", ids)
                .condition("rootWorkEffortId", "not-equals", rootWorkEffortId)
                .selectField("workEffortId")
                .disableAuthz()
                .list(),
            row => row.workEffortId
        )
    )
// The items in their order, but each after those of them that it is under.
function parentsFirst(ids) {
    const above = id => one(WORK, {workEffortId: id})?.parentWorkEffortId
    const depths = new Map()
    for (const id of ids) {
        const met = new Set()
        for (let at = above(id); at && !met.has(at); at = above(at)) met.add(at)
        depths.set(id, ids.filter(other => met.has(other)).length)
    }
    return ids.slice().sort((left, right) => depths.get(left) - depths.get(right))
}
// Makes the change of each item; progress(how many are done) is told after each.
function change({action, ids, asked}, progress = () => {}) {
    // sub-items and blockers first, so an item closes after those that hold it open, and goes after its sub-items
    let ordered = asked.values.status || action === "delete" ? closing.order(ids) : ids
    if (action === "move") {
        // parents first, which take their sub-items along: one moved by itself leaves its parent
        const read = () => [closing.order(ids).reverse(), placedElsewhere(ids, asked.rootWorkEffortId)]
        // in a transaction of its own: the request's would keep the project each had before
        const [order, elsewhere] = ec.transaction.runRequireNew(null, "Error reading the work items", read)
        ordered = order
        asked = {...asked, elsewhere}
    }
    if (action === "copy") {
        // parents first, which take their sub-items along
        ordered = parentsFirst(ids)
        const told = {hiddenCount: 0, internalCount: 0, offProjectPartyIds: [], leftFields: [], hiddenFieldCount: 0}
        asked = {...asked, copied: new Map(), told}
    }
    const failures = []
    let [doneCount, sameCount] = [0, 0]
    closing.together(() => {
        ordered.forEach((workEffortId, index) => {
            const {changed, reason} = runOne(workEffortId, action, asked)
            if (reason) failures.push({workEffortId, reason})
            else if (changed) doneCount++
            else sameCount++
            progress(asked.copied ? asked.copied.size + failures.length : index + 1)
        })
    })
    if (failures.length)
        ec.logger.info(`Work items bulk ${action}: ${doneCount} done, not ${failures.map(row => row.workEffortId).join(", ")}`)
    // one item says by itself what became of it
    const message =
        asked.told?.message && ids.length === 1
            ? asked.told.message
            : [messageOf(action, doneCount, sameCount, failures), ...(asked.told ? copying.notesOf(asked.told) : [])].join("; ")
    return {doneCount, sameCount, failedCount: failures.length, failures, message}
}
/* The change of p (bulk#WorkItems), now, or with background, when it has more items than a request should wait for, as a job of its
 * user's: running is then true, and state has how far it is by the runId. */
function run(p) {
    const wanted = askedOf(p)
    if (!wanted) return {}
    if (!p.background) return change(wanted)
    // a copy counts what goes along with the items
    wanted.total = wanted.action === "copy" ? copying.sizeOf(wanted.ids, wanted.asked.parts) : wanted.ids.length
    return wanted.ids.length > AT_ONCE || wanted.total > copying.AT_ONCE ? start(wanted) : change(wanted)
}

// ===== a change that runs on =====

const AT_ONCE = 25
const TOPIC = "workItemBulkProgress"
// The user's last change that ran on, as JSON: {runId, status (running, done, failed), at, done, total, message, notChanged}.
const PREFERENCE = "ironstone.projects.bulkChange"
// one that has not told of itself for so long went with its server
const SILENT = 5 * 60000
const now = () => Date.now()
function last() {
    const row = ec.entity
        .find("moqui.security.UserPreference")
        .condition({userId: ec.user.userId, preferenceKey: PREFERENCE})
        .useCache(false)
        .disableAuthz()
        .one()
    try {
        return JSON.parse(row?.preferenceValue || "null")
    } catch (error) {
        return null
    }
}
const isRunning = saved => saved?.status === "running" && now() - saved.at < SILENT
const keep = saved =>
    ec.transaction.runRequireNew(null, "How far a change of work items is was not kept", () =>
        ec.user.setPreference(PREFERENCE, JSON.stringify({...saved, at: now()}))
    )
// The user's change with the id: {finished, failed, done, total, message, notChanged (the ids refused)}; null for another's or an
// earlier one.
function state(runId) {
    const saved = runId ? last() : null
    if (!saved || saved.runId !== runId) return null
    const finished = !isRunning(saved)
    const stopped = saved.status === "running" && finished
    return {
        finished,
        failed: saved.status === "failed" || stopped,
        done: saved.done,
        total: saved.total,
        message: stopped ? L("The change stopped after ${done} of ${total} work items", saved) : saved.message || null,
        notChanged: saved.notChanged || []
    }
}
function start(wanted) {
    const runId = StringUtilities.getRandomString(20)
    const {total} = wanted
    const started = ec.transaction.runRequireNew(null, "The change of work items was not started", () => {
        // two starts at once: the second waits here and finds the first
        ec.entity.find("moqui.security.UserAccount").condition("userId", ec.user.userId).forUpdate(true).disableAuthz().one()
        if (isRunning(last())) return false
        ec.user.setPreference(PREFERENCE, JSON.stringify({runId, status: "running", at: now(), done: 0, total}))
        return true
    })
    if (!started) {
        ec.message.addError(L("Your last change of work items is still running: wait until it is done"))
        return {}
    }
    ec.service.async().name("ironstone.projects.WorkItemServices.run#BulkChange").parameters({runId, wanted}).call()
    const message = L(
        wanted.action === "copy"
            ? "${total} work items are being copied; you may go on meanwhile"
            : "${total} work items are being changed; you may go on meanwhile",
        {total}
    )
    return {running: true, runId, message}
}
// Runs the change that start left, telling its user how far it is.
function runOn(runId, wanted) {
    const {total} = wanted
    const told = saved => {
        keep({runId, total, ...saved})
        const {done, status} = saved
        const message = {progressKey: runId, done, total, finished: status !== "running", failed: status === "failed"}
        try {
            ec.transaction.runRequireNew(null, "How far a change of work items is was not told", () =>
                ec.makeNotificationMessage().topic(TOPIC).userId(ec.user.userId).message(message).send()
            )
        } catch (error) {
            ec.logger.warn(`Progress of a change of work items not told to ${ec.user.userId}: ${error}`)
        }
    }
    let [reached, toldAt] = [0, 0]
    try {
        const out = change({...wanted, asked: {...wanted.asked, isJob: true}}, done => {
            reached = done
            if (done - toldAt < 10 || done >= total) return
            toldAt = done
            told({status: "running", done})
        })
        told({status: "done", done: total, message: out.message, notChanged: out.failures.map(row => row.workEffortId)})
    } catch (error) {
        ec.logger.error(`A change of ${total} work items stopped after ${reached}: ${error}`)
        told({
            status: "failed",
            done: reached,
            message: L("The change stopped after ${done} of ${total} work items", {done: reached, total})
        })
    }
}

;({posted, run, runOn, state})
