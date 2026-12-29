/* A copy of a work item (WorkItemServices.xml copy#WorkItem) and what its dialog offers. Each copy is made as a new item is, by
 * create#WorkItem's code, so it has what the user may give a new item there; its people, files, labels and plan items only where
 * they may be. Notes, time, history, requests and code stay with the original. A large copy runs on as a job (WorkItemBulk.js). */
const {find, one, text, blank} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const edit = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js")
const creating = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCreate.js")
const {visibleOf, pageUrl} = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemPage.js")
const {DONE: ENDED, employed} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const {settled, CUSTOM} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkFieldRules.js")
const labels = ec.resource.script("component://mr-mantle/service/mantle/work/WorkLabels.js")
const notices = ec.resource.script("component://mr-mantle/service/mantle/work/WorkNotices.js")
const WORK = "mantle.work.effort.WorkEffort"
// the most items of a copy, which is made in one transaction, and the most that a request waits for
const MOST = 200
const AT_ONCE = 100
const NAMED = 5
// what goes along with the item when it is asked for, and what does when nothing is said: people are told of an assignment
const PARTS = ["subItems", "files", "people", "link"]
const USUAL = ["subItems", "files", "link"]
const L = (words, values) => ec.resource.expand(words, "", values || {})
const refuse = (words, values) => {
    ec.message.addError(L(words, values))
    return null
}
const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters).call() || {}
const me = () => ec.user.userAccount?.partyId || null
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const {refOf} = ec.resource.script("component://mr-mantle/service/mantle/work/StatusWords.js")
const homeTasks = ec.resource.script("component://mr-mantle/service/mantle/work/HouseholdTasks.js")
const isHome = () => !!households.mode()
const isProject = workEffortId => !!workEffortId && one(WORK, {workEffortId})?.workEffortTypeEnumId === "WetProject"
const mayUpdate = workEffortId =>
    !!call("mantle.work.TaskServices.get#TaskAccess", {workEffortId, need: "check", app: "projects"}).canUpdate

// ===== what there is to copy =====

const rankOf = ({sequenceNum}) => (blank(sequenceNum) ? Infinity : Number(String(sequenceNum)))
const numberOf = ({workEffortId}) => Number(/(\d+)$/.exec(workEffortId)?.[1] ?? Infinity)
const byRank = (one, other) => rankOf(one) - rankOf(other) || numberOf(one) - numberOf(other) || 0
/* The sub-items of the items that the user sees, at any depth, parents first and each level in its order, and how many the user does
 * not see. A cancelled one is left out with what is under it, as in the sums of the tree. */
function below(...items) {
    const vis = call("mantle.work.ProjectServices.get#VisibleProjectInfo", {})
    const rows = []
    let hiddenCount = 0
    const met = new Set(items.map(item => item.workEffortId))
    const roots = new Map(items.map(item => [item.workEffortId, item.rootWorkEffortId || null]))
    for (let level = Array.from(met); level.length;) {
        const found = []
        for (let at = 0; at < level.length; at += 500)
            found.push(
                ...find(WORK, {workEffortTypeEnumId: "WetTask"})
                    .condition("parentWorkEffortId", "in", level.slice(at, at + 500))
                    .list()
            )
        const under = found.filter(
            row =>
                !met.has(row.workEffortId) &&
                row.statusId !== "WeCancelled" &&
                (row.rootWorkEffortId || null) === roots.get(row.parentWorkEffortId)
        )
        for (const row of under) {
            met.add(row.workEffortId)
            roots.set(row.workEffortId, row.rootWorkEffortId || null)
        }
        const seen = visibleOf(under, vis).sort(byRank)
        hiddenCount += under.length - seen.length
        rows.push(...seen)
        level = seen.map(row => row.workEffortId)
    }
    return {rows, hiddenCount}
}
/* How many items a copy of the items with these parts has, of those the user sees. */
function sizeOf(workEffortIds, parts) {
    const rows = find(WORK).condition("workEffortId", "in", workEffortIds).list()
    const items = visibleOf(rows, call("mantle.work.ProjectServices.get#VisibleProjectInfo", {}))
    if (!(parts || USUAL).includes("subItems") || !items.length) return items.length
    return items.length + below(...items).rows.length
}
// files that prove what was done on a work order, and stay with it
const PROOFS = ["WectCompletedChecklist", "WectCheckEvidence", "WectInterventionReport", "WectAcknowledgment"]
const filesOf = workEffortIds =>
    Array.from(
        find(WORK + "Content")
            .condition("workEffortId", "in", workEffortIds)
            .condition("contentLocation", "is-not-null", null)
            .orderBy("workEffortContentId")
            .list()
    ).filter(row => !PROOFS.includes(row.contentTypeEnumId))
// who is on the items now, but the reporter, whom a copy has anew, and the watchers, who follow
const peopleOf = workEffortIds =>
    Array.from(
        find(WORK + "Party")
            .condition("workEffortId", "in", workEffortIds)
            .condition("roleTypeId", "not-in", ["Reporter", "Watcher"])
            .conditionDate("fromDate", "thruDate", null)
            .orderBy("fromDate")
            .list()
    ).filter(row => !["WeptDeclined", "WeptUnassigned"].includes(row.statusId))
// The people of the project now, by their ids: only they are put on an item that is copied into it.
const onProject = projectId => new Set(peopleOf([projectId]).map(row => row.partyId))
// Whether the copy may be linked to the item: both are in projects, where links are.
const linkable = item =>
    isProject(item.rootWorkEffortId) &&
    !!call("mantle.work.TaskServices.get#TaskAccess", {workEffortId: item.workEffortId, need: "check", app: "projects"}).visible

const partText = {
    subItems: count => (count == null ? L("Sub-items") : L("Sub-items (${count})", {count})),
    files: count => (count == null ? L("Files") : L("Files (${count})", {count})),
    // a home's task tells nobody
    people: count => (isHome() ? L("People (${count})", {count}) : count == null ? L("People, who are each told") : L("People (${count}), who are each told", {count})),
    link: () => L("Link to the original")
}
/* What the dialog for several items has: the parts there may be, and those that are chosen first. */
const parts = () => ({partOptions: PARTS.map(key => ({key, text: partText[key]()})), parts: USUAL})
/* What the dialog has for an item: {title, rootWorkEffortId, projectOptions, projectNeeded, partOptions, parts}. */
function offer(workEffortId, app) {
    const {workEffort: item} = call("mantle.work.TaskServices.get#TaskAccess", {workEffortId, need: "view", app})
    if (ec.message.hasError()) return {}
    const {rows} = below(item)
    const ids = [workEffortId, ...rows.map(row => row.workEffortId)]
    const fileCount = filesOf(ids).length
    const people = new Set(peopleOf(ids).map(row => row.partyId)).size
    const there = {subItems: rows.length, files: fileCount, people, link: linkable(item)}
    const partOptions = PARTS.filter(key => there[key]).map(key => ({key, text: partText[key](there[key])}))
    const projectOptions = Array.from(
        call("ironstone.projects.WorkItemServices.get#ProjectOptions", {memberOnly: true}).projectList || []
    )
    return {
        title: titleOf(item, true),
        rootWorkEffortId: projectOptions.some(({key}) => key === item.rootWorkEffortId) ? item.rootWorkEffortId : "",
        projectOptions,
        projectNeeded: isProject(item.rootWorkEffortId),
        partOptions,
        parts: USUAL
    }
}
// The title of a copy: beside the original it says that it is one.
const titleOf = (item, beside) => {
    const name = item.workEffortName || item.workEffortId
    return beside ? L("${name} (copy)", {name}) : name
}

// ===== the copy =====

const COLUMNS = ["type", "description", "priority", "start", "due", "estimate", "points", "budget", "visibility"]
const PLANNED = ["milestone", "release", "sprint", "component"]
const GUARDED = ["WevRestricted", "WevConfidential"]
const SHARED = ["WevGeneral", "WevAllUsers"]
const isShared = row => SHARED.includes(row.visibilityEnumId)
/* The values of a new item in the project (none: a task of no project) that is a copy of the row, whose own are now. */
function valuesOf(row, project, {now, people, app, shared}) {
    const beside = (row.rootWorkEffortId || null) === project
    const values = Object.fromEntries(COLUMNS.map(field => [field, now[field]]))
    if (!creating.once(shared, "types", edit.types).some(({key}) => key === values.type)) values.type = ""
    if (values.start && values.due && values.due < values.start) values.start = ""
    // one that its client saw is seen in another project as that one has it; an internal one stays internal wherever it goes
    if (!beside && (isShared(row) || !project) && !GUARDED.includes(values.visibility)) values.visibility = ""
    else if (project && !values.visibility) values.visibility = "WevWorkGroup"
    if (!project) return values
    if (beside)
        for (const plan of PLANNED)
            if (now[plan] && creating.once(shared, "open|" + now[plan], () => isOpen(now[plan]))) values[plan] = now[plan]
    values.labels = edit
        .listOf(now.labels)
        .filter(id => creating.once(shared, "label|" + id, () => !!labels.usable(id, project)))
        .join(",")
    values.assignees = people
        .filter(({roleTypeId}) => roleTypeId === "Assignee")
        .map(({partyId}) => partyId)
        .join(",")
    // in Commons and the apps like it a user's own copy is on their list
    if (!values.assignees && app === "commons") values.assignees = me()
    return values
}
const isOpen = workEffortId => !ENDED.includes(one(WORK, {workEffortId})?.statusId)
/* The custom fields that the copy of a row, of the type given, is to have, {key: value}: those that the user sees and may change on both,
 * each as its definition has it. An option that is offered no more stays behind, and another value that its field takes no more refuses the
 * copy. left takes what stays behind of the fields there are now: the labels of those the user sees, and how many values they do not. */
function customOf(row, recordType, left) {
    const had = row.customFields || {}
    if (!Object.keys(had).length) return {}
    const fieldsOf = parameters =>
        Array.from(
            call("org.moqui.impl.CustomFieldServices.get#CustomFieldValues", {entityName: WORK, ...parameters}).fieldList || []
        )
    const there = new Set(
        fieldsOf({recordType})
            .filter(field => field.mayChange)
            .map(field => field.key)
    )
    const values = {}
    for (const {key, label, type, value, options, mayChange} of fieldsOf({primaryKey: {workEffortId: row.workEffortId}})) {
        if (blank(value) || value.length === 0) continue
        const offered = one => Array.from(options).some(option => option.value === one)
        const all = type === "CftChoices" ? Array.from(value) : [value]
        const kept = !mayChange || !there.has(key) ? [] : type.startsWith("CftChoice") ? all.filter(offered) : all
        if (kept.length) values[key] = type === "CftChoices" ? kept : value
        if (kept.length < all.length) left.fields.add(label)
    }
    left.hidden += Array.from(ec.entity.getCustomFields(WORK, true)).filter(
        ({maySee, ended, key, typeFieldName, recordTypes}) =>
            !maySee &&
            !ended &&
            !blank(had[key]) &&
            (!typeFieldName || !recordTypes.length || recordTypes.includes(row[typeFieldName]))
    ).length
    return values
}
function storeCustom(workEffortId, custom) {
    const values = Object.fromEntries(Object.entries(custom).map(([key, value]) => ["customFields." + key, value]))
    if (!Object.keys(values).length || ec.message.hasError()) return
    call("org.moqui.impl.CustomFieldServices.store#CustomFieldValues", {entityName: WORK, primaryKey: {workEffortId}, values})
}
// Copies the files of an item: the names of those that are no longer stored.
function copyFiles(rows, workEffortId) {
    const missing = []
    for (const {workEffortContentId, contentLocation} of rows) {
        if (ec.message.hasError()) break
        const {fileMissing} = call("mantle.work.WorkEffortServices.copy#WorkEffortContent", {workEffortContentId, workEffortId})
        if (fileMissing) missing.push(contentLocation.split("/").pop())
    }
    return missing
}
/* Copies the item of p.workEffortId for a user who sees it in the app: {workEffortId, url, message, copies (the id of each copy by
 * that of its original), hiddenCount, internalCount, offProjectPartyIds, leftFields, hiddenFieldCount, alreadyMade}, or with running
 * and runId how a large one goes on. Sub-items and custom fields the user does not see are not copied, which only staff are told. */
function copy(p) {
    const app = p.app || "projects"
    const parts = new Set(p.parts == null ? USUAL : edit.listOf(p.parts))
    const unknown = Array.from(parts).filter(part => !PARTS.includes(part))
    if (unknown.length) return refuse("${part} is not a part of a copy", {part: unknown.join(", ")})
    const {workEffort: item, householdPartyId} = call("mantle.work.TaskServices.get#TaskAccess", {workEffortId: p.workEffortId, need: "view", app})
    if (ec.message.hasError()) return null
    // the copy of a household's task is the household's too, with the people of the original only when they are asked for
    const home = householdPartyId && households.inside(households.mode()) ? householdPartyId : null
    const own = isProject(item.rootWorkEffortId) ? item.rootWorkEffortId : null
    const project = p.rootWorkEffortId || own
    if (project && !creating.mayAdd(project)) return refuse("You may not add work items to project ${project}", {project})
    const {rows, hiddenCount} = parts.has("subItems") ? below(item) : {rows: [], hiddenCount: 0}
    if (rows.length >= AT_ONCE && rows.length < MOST && !p.isJob) {
        // Projects' list shows how far a job is
        if (p.background && app === "projects")
            return ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemBulk.js").run({
                action: "copy",
                workEffortIds: [item.workEffortId],
                title: p.title,
                rootWorkEffortId: p.rootWorkEffortId,
                parts: Array.from(parts),
                operationKey: p.operationKey,
                background: true
            })
        return refuse("${workEffortId} has ${count} sub-items, too many to copy at once: copy it without them", {
            workEffortId: refOf(item),
            count: rows.length
        })
    }
    if (rows.length >= MOST)
        return refuse("${workEffortId} has ${count} sub-items, and a copy has ${most} work items at most: copy it without them", {
            workEffortId: refOf(item),
            count: rows.length,
            most: MOST
        })

    const all = [item, ...rows]
    const allIds = all.map(row => row.workEffortId)
    const grouped = list => {
        const by = new Map(allIds.map(id => [id, []]))
        list.forEach(row => by.get(row.workEffortId).push(row))
        return by
    }
    const files = grouped(parts.has("files") ? filesOf(allIds) : [])
    // of the people, those who may be on the new items
    const onItems = parts.has("people") ? peopleOf(allIds) : []
    const there = project && onItems.length ? onProject(project) : null
    const offProjectPartyIds = Array.from(new Set(onItems.map(row => row.partyId))).filter(id => there && !there.has(id))
    const shared = new Map()
    const mayBeOn = ({partyId}) =>
        !offProjectPartyIds.includes(partyId) && !(home && homeTasks.isOutside(item, partyId)) && creating.once(shared, "party|" + partyId, () => edit.choosable(partyId))
    const people = grouped(onItems.filter(mayBeOn))
    const now = edit.valuesOf(all, [...COLUMNS, ...PLANNED, "labels"])
    const internalCount = project && creating.sharesNew(project) ? all.filter(row => !isShared(row)).length : 0
    const made = new Map()
    const lost = []
    const left = {fields: new Set(), hidden: 0}
    const leadTexts = []
    // the item stays under its parent beside the original, where the user may add to that and it is open
    const parentOf = ({parentWorkEffortId: id}) => {
        if (!id || project !== own) return null
        return isOpen(id) && mayUpdate(id) ? id : null
    }
    const {parentWorkEffortId: givenParent} = p
    if (
        givenParent &&
        (one(WORK, {workEffortId: givenParent})?.rootWorkEffortId !== project || !project || !mayUpdate(givenParent))
    )
        return refuse("${parent} cannot be the parent of the copy", {parent: givenParent})
    const makeOne = row => {
        const {workEffortId: id} = row
        const isTop = id === item.workEffortId
        const values = {
            ...valuesOf(row, project, {now: now.get(id), people: people.get(id), app, shared}),
            title: isTop ? text(p.title) || titleOf(row, project === own && !givenParent) : row.workEffortName || id,
            parent: isTop ? givenParent || parentOf(row) : made.get(row.parentWorkEffortId)
        }
        const times = {
            estimatedStartDate: values.start && row.estimatedStartDate,
            estimatedCompletionDate: values.due && row.estimatedCompletionDate
        }
        const custom = customOf(row, values.type || "WepTask", left)
        const out = creating.make({
            project,
            household: project ? null : home,
            values,
            times,
            operationKey: isTop ? p.operationKey : null,
            shared,
            customDefaults: false,
            // stored below, and there for the rules of the first status
            copied: Object.fromEntries(Object.entries(custom).map(([key, value]) => [CUSTOM + key, value]))
        })
        if (ec.message.hasError() || out.alreadyMade) return out
        const {workEffortId} = out
        made.set(id, workEffortId)
        if (out.leadText) leadTexts.push(out.leadText)
        settled(workEffortId, () => storeCustom(workEffortId, custom))
        lost.push(...copyFiles(files.get(id), workEffortId))
        for (const {partyId, roleTypeId} of people.get(id))
            if ((home || roleTypeId !== "Assignee") && !ec.message.hasError()) edit.assign(workEffortId, partyId, roleTypeId)
        return out
    }
    const make = () => {
        const top = makeOne(item)
        if (top.alreadyMade || ec.message.hasError()) return top
        // out of Projects an item is reached by the records it is on
        if (app !== "projects") copyRecords(item.workEffortId, top.workEffortId)
        if (parts.has("link") && project && !ec.message.hasError() && linkable(item))
            call("ironstone.projects.WorkItemServices.add#WorkItemLink", {
                workEffortId: top.workEffortId,
                kind: "clones",
                otherWorkEffortId: item.workEffortId
            })
        for (const row of rows) {
            if (ec.message.hasError()) return top
            makeOne(row)
            if (ec.message.hasError()) {
                const reason = ec.message.getErrorsString().trim()
                ec.message.clearErrors()
                refuse("Nothing was copied, as ${workEffortId} cannot be: ${reason}", {workEffortId: refOf(row), reason})
            }
        }
        return top
    }
    const {workEffortId, title, alreadyMade} = notices.together(make)
    if (ec.message.hasError()) return null
    const count = made.size - 1
    const inHome = count > 0 ? (count === 1 ? "Copied with 1 sub-item: ${title}" : "Copied with ${count} sub-items: ${title}") : "Copied: ${title}"
    const words = isHome()
        ? inHome
        : alreadyMade
        ? "Copied already as ${workEffortId}: ${title}"
        : count > 0
          ? count === 1
              ? "Copied as ${workEffortId} with 1 sub-item: ${title}"
              : "Copied as ${workEffortId} with ${count} sub-items: ${title}"
          : "Copied as ${workEffortId}: ${title}"
    const isStaff = employed()
    const told = {
        hiddenCount: isStaff ? hiddenCount : 0,
        internalCount,
        offProjectPartyIds,
        leftFields: Array.from(left.fields),
        hiddenFieldCount: isStaff ? left.hidden : 0
    }
    return {
        workEffortId,
        url: pageUrl(project ? "projects" : "commons", workEffortId),
        copies: alreadyMade
            ? {...Object.fromEntries(allIds.map(id => [id, ""])), [item.workEffortId]: workEffortId}
            : Object.fromEntries(made),
        ...told,
        alreadyMade: !!alreadyMade,
        message: [
            L(words, {workEffortId, title, count}),
            leadTexts.length === 1 && !count
                ? leadTexts[0]
                : leadTexts.length
                  ? L("${count} assigned to who leads their component", {count: leadTexts.length})
                  : "",
            ...(alreadyMade ? [] : notesOf(told)),
            lost.length ? L("not copied, as they are no longer stored: ${names}", {names: lost.join(", ")}) : ""
        ]
            .filter(Boolean)
            .join("; ")
    }
}
/* What a user is told of a copy beside its number: what was left behind, and what stays internal where new items are shared. */
function notesOf({hiddenCount, internalCount, offProjectPartyIds, leftFields, hiddenFieldCount}) {
    const counted = (count, single, several) => (count ? L(count === 1 ? single : several, {count}) : "")
    const names = offProjectPartyIds.slice(0, NAMED).map(edit.partyName).join(", ")
    const more = offProjectPartyIds.length - NAMED
    const labels = leftFields.slice(0, NAMED).join(", ")
    const moreFields = leftFields.length - NAMED
    return [
        counted(
            hiddenCount,
            "1 sub-item that you may not see was not copied",
            "${count} sub-items that you may not see were not copied"
        ),
        counted(
            internalCount,
            "1 work item stays internal, though the project shares new items: share it by hand if its client is to see it",
            "${count} work items stay internal, though the project shares new items: share by hand those its client is to see"
        ),
        !names
            ? ""
            : more > 0
              ? L("not put on it, as they are not on the project: ${names} and ${more} more", {names, more})
              : L("not put on it, as not on the project: ${names}", {names}),
        !labels
            ? ""
            : moreFields > 0
              ? L("custom fields not copied in full: ${names} and ${more} more", {names: labels, more: moreFields})
              : L("custom fields not copied in full: ${names}", {names: labels}),
        counted(
            hiddenFieldCount,
            "1 value of a custom field that you may not see was not copied",
            "${count} values of custom fields that you may not see were not copied"
        )
    ].filter(Boolean)
}
// The records an item is on, but one that the user may not see.
function copyRecords(fromId, workEffortId) {
    const REQUEST = "mantle.request.Request"
    const records = [
        ...Array.from(find("mantle.request.RequestWorkEffort", {workEffortId: fromId}).list(), ({requestId}) => [
            REQUEST,
            requestId
        ]),
        ...Array.from(find(WORK + "Record", {workEffortId: fromId}).list(), row => [row.recordEntityName, row.recordId])
    ]
    for (const [recordEntityName, recordId] of records) {
        const {recordVisible} = call("mantle.party.CommunicationServices.get#RecordLinkInfo", {
            recordEntityName,
            recordId,
            checkOnly: true
        })
        if (recordVisible)
            call("mantle.work.WorkEffortServices.link#WorkEffortRecord", {workEffortId, recordEntityName, recordId})
        if (ec.message.hasError()) return
    }
}

;({copy, offer, parts, sizeOf, notesOf, AT_ONCE})
