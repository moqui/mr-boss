/* A copy of a work item (WorkItemServices.xml copy#WorkItem) and what its dialog offers. Each copy is made as a new item is, by
 * create#WorkItem's code, so it has what the user may give a new item there; its people, files, labels and plan items only where
 * they may be. Notes, time, history, requests and code stay with the original. */
const {find, one, text, blank} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const edit = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js")
const creating = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCreate.js")
const {visibleOf} = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemPage.js")
const {DONE: ENDED, employed} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const access = ec.resource.script("component://mr-mantle/service/mantle/work/WorkAccess.js")
const labels = ec.resource.script("component://mr-mantle/service/mantle/work/WorkLabels.js")
const notices = ec.resource.script("component://mr-mantle/service/mantle/work/WorkNotices.js")
const WORK = "mantle.work.effort.WorkEffort"
const MOST = 200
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
const isProject = workEffortId => !!workEffortId && one(WORK, {workEffortId})?.workEffortTypeEnumId === "WetProject"
const mayUpdate = workEffortId =>
    !!call("mantle.work.TaskServices.get#TaskAccess", {workEffortId, need: "check", app: "projects"}).canUpdate

// ===== what there is to copy =====

const rankOf = ({sequenceNum}) => (blank(sequenceNum) ? Infinity : Number(String(sequenceNum)))
const numberOf = ({workEffortId}) => Number(/(\d+)$/.exec(workEffortId)?.[1] ?? Infinity)
const byRank = (one, other) => rankOf(one) - rankOf(other) || numberOf(one) - numberOf(other) || 0
/* The sub-items of the item that the user sees, at any depth, parents first and each level in its order, and how many the user does
 * not see. A cancelled one is left out with what is under it, as in the sums of the tree. */
function below(item) {
    const vis = call("mantle.work.ProjectServices.get#VisibleProjectInfo", {})
    const rows = []
    let hiddenCount = 0
    const met = new Set([item.workEffortId])
    for (let level = [item.workEffortId]; level.length;) {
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
                (row.rootWorkEffortId || null) === (item.rootWorkEffortId || null)
        )
        under.forEach(row => met.add(row.workEffortId))
        const seen = visibleOf(under, vis).sort(byRank)
        hiddenCount += under.length - seen.length
        rows.push(...seen)
        level = seen.map(row => row.workEffortId)
    }
    return {rows, hiddenCount}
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
// Whether the copy may be linked to the item: both are in projects, where links are.
const linkable = item =>
    isProject(item.rootWorkEffortId) &&
    !!call("mantle.work.TaskServices.get#TaskAccess", {workEffortId: item.workEffortId, need: "check", app: "projects"}).visible

const partText = {
    subItems: count => (count == null ? L("Sub-items") : L("Sub-items (${count})", {count})),
    files: count => (count == null ? L("Files") : L("Files (${count})", {count})),
    people: count => (count == null ? L("People, who are each told") : L("People (${count}), who are each told", {count})),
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
/* The values of a new item in the project (none: a task of no project) that is a copy of the row. */
function valuesOf(row, project, {people, app}) {
    const now = edit.values(row.workEffortId)
    const beside = (row.rootWorkEffortId || null) === project
    const values = Object.fromEntries(COLUMNS.map(field => [field, now[field]]))
    if (!edit.types().some(({key}) => key === values.type)) values.type = ""
    if (values.start && values.due && values.due < values.start) values.start = ""
    // who sees it in another project is as that project has it, unless few saw it here
    if (!beside && !GUARDED.includes(values.visibility)) values.visibility = ""
    if (!project) return values
    if (beside)
        for (const plan of PLANNED)
            if (now[plan] && !ENDED.includes(one(WORK, {workEffortId: now[plan]})?.statusId)) values[plan] = now[plan]
    values.labels = edit
        .listOf(now.labels)
        .filter(id => labels.usable(id, project))
        .join(",")
    values.assignees = people
        .filter(({roleTypeId}) => roleTypeId === "Assignee")
        .map(({partyId}) => partyId)
        .join(",")
    // in Commons and the apps like it a user's own copy is on their list
    if (!values.assignees && app === "commons") values.assignees = me()
    return values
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
/* Copies the item of p.workEffortId for a user who sees it in the app: {workEffortId, url, message, copiedIds (the items that were
 * copied), hiddenCount, alreadyMade}. Sub-items the user does not see are not copied, which only staff are told. */
function copy(p) {
    const app = p.app || "projects"
    const parts = new Set(p.parts == null ? USUAL : edit.listOf(p.parts))
    const unknown = Array.from(parts).filter(part => !PARTS.includes(part))
    if (unknown.length) return refuse("${part} is not a part of a copy", {part: unknown.join(", ")})
    const {workEffort: item} = call("mantle.work.TaskServices.get#TaskAccess", {workEffortId: p.workEffortId, need: "view", app})
    if (ec.message.hasError()) return null
    const own = isProject(item.rootWorkEffortId) ? item.rootWorkEffortId : null
    const project = p.rootWorkEffortId || own
    if (project && !creating.mayAdd(project)) return refuse("You may not add work items to project ${project}", {project})
    const {rows, hiddenCount} = parts.has("subItems") ? below(item) : {rows: [], hiddenCount: 0}
    if (rows.length >= MOST)
        return refuse("${workEffortId} has ${count} sub-items, and a copy has ${most} work items at most: copy it without them", {
            workEffortId: item.workEffortId,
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
    const allowed = list => (project ? access.copiedParties(list, item.workEffortId, project) : list)
    const people = grouped(parts.has("people") ? allowed(peopleOf(allIds)).filter(row => edit.choosable(row.partyId)) : [])
    const made = new Map()
    const lost = []
    const leadTexts = []
    // the item stays under its parent beside the original, where the user may add to that and it is open
    const parentOf = ({parentWorkEffortId: id}) => {
        if (!id || project !== own) return null
        return !ENDED.includes(one(WORK, {workEffortId: id})?.statusId) && mayUpdate(id) ? id : null
    }
    const makeOne = row => {
        const {workEffortId: id} = row
        const isTop = id === item.workEffortId
        const values = {
            ...valuesOf(row, project, {people: people.get(id), app}),
            title: isTop ? text(p.title) || titleOf(row, project === own) : row.workEffortName || id,
            parent: isTop ? parentOf(row) : made.get(row.parentWorkEffortId)
        }
        const times = {
            estimatedStartDate: values.start && row.estimatedStartDate,
            estimatedCompletionDate: values.due && row.estimatedCompletionDate
        }
        const out = creating.make({project, values, times, operationKey: isTop ? p.operationKey : null})
        if (ec.message.hasError() || out.alreadyMade) return out
        const {workEffortId} = out
        made.set(id, workEffortId)
        if (out.leadText) leadTexts.push(out.leadText)
        lost.push(...copyFiles(files.get(id), workEffortId))
        for (const {partyId, roleTypeId} of people.get(id))
            if (roleTypeId !== "Assignee" && !ec.message.hasError()) edit.assign(workEffortId, partyId, roleTypeId)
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
                refuse("Nothing was copied, as ${workEffortId} cannot be: ${reason}", {workEffortId: row.workEffortId, reason})
            }
        }
        return top
    }
    const {workEffortId, title, alreadyMade} = notices.together(make)
    if (ec.message.hasError()) return null
    const count = made.size - 1
    const words = alreadyMade
        ? "Copied already as ${workEffortId}: ${title}"
        : count > 0
          ? count === 1
              ? "Copied as ${workEffortId} with 1 sub-item: ${title}"
              : "Copied as ${workEffortId} with ${count} sub-items: ${title}"
          : "Copied as ${workEffortId}: ${title}"
    const told = employed() ? hiddenCount : 0
    return {
        workEffortId,
        url:
            (project ? "/qapps/Projects/WorkItems/WorkItemDetail" : "/qapps/Commons/Tasks/TaskDetail") +
            "?workEffortId=" +
            encodeURIComponent(workEffortId),
        copiedIds: alreadyMade ? allIds : Array.from(made.keys()),
        hiddenCount: told,
        alreadyMade: !!alreadyMade,
        message: [
            L(words, {workEffortId, title, count}),
            leadTexts.length === 1 && !count
                ? leadTexts[0]
                : leadTexts.length
                  ? L("${count} assigned to who leads their component", {count: leadTexts.length})
                  : "",
            told && !alreadyMade ? hiddenText(told) : "",
            lost.length ? L("not copied, as they are no longer stored: ${names}", {names: lost.join(", ")}) : ""
        ]
            .filter(Boolean)
            .join("; ")
    }
}
const hiddenText = count =>
    L(
        count === 1
            ? "1 sub-item that you may not see was not copied"
            : "${count} sub-items that you may not see were not copied",
        {count}
    )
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

;({copy, offer, parts, hiddenText})
