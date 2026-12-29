/* A new work item (WorkItemServices.xml create#WorkItem) and what the New form offers for one. */
const {find, one, text} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const edit = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js")
const {leadFor} = ec.resource.script("component://mr-boss/service/ironstone/projects/ProjectComponents.js")
const rules = ec.resource.script("component://mr-mantle/service/mantle/work/WorkRules.js")
const customs = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemCustom.js")
const {settled, rulesAt, labelOf, REQUIRED} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkFieldRules.js")
// the fields that the rules of a flow require of an item, custom ones as custom:key
const requiredAt = item =>
    Object.entries(rulesAt(item))
        .filter(([, rule]) => rule === REQUIRED)
        .map(([field]) => field)
const notices = ec.resource.script("component://mr-mantle/service/mantle/work/WorkNotices.js")
const WORK = "mantle.work.effort.WorkEffort"
const L = (words, values) => ec.resource.expand(words, "", values || {})
const refuse = (words, values) => {
    ec.message.addError(L(words, values))
    return {}
}
const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters).call() || {}

// Whether the user may add to the project: on it, or a Projects manager who sees it.
function mayAdd(projectId) {
    if (!projectId) return false
    const seen = call("mantle.work.ProjectServices.get#VisibleProjectInfo", {})
    return (
        !!seen.allProjects ||
        Array.from(seen.memberProjectIds || []).includes(projectId) ||
        (Array.from(seen.visibleProjectIds || []).includes(projectId) && ec.resource.script("component://mr-mantle/service/mantle/Access.js").holds("PROJECT_MANAGE"))
    )
}
// Whether a new item of the project is shared with its client.
const sharesNew = projectId =>
    call("mantle.work.ProjectServices.get#ProjectSettings", {workEffortId: projectId}).settings?.WstShareNewItems === "Y"
// The task, or a refusal when its key made another one, as from a form that was changed after it was saved. make has asked the field rules
// for all that it is given, now and next.
function created(fields) {
    const made = settled(null, () => call("mantle.work.TaskServices.create#Task", fields))
    if (!ec.message.getErrorsString()?.includes("OPERATION_KEY_CONFLICT")) return made
    ec.message.clearErrors()
    return refuse("This form already made a work item: open it again to make another")
}
// The rank after the last sibling; null when siblings have none, which the key then orders.
function rankOf(rootWorkEffortId, parentWorkEffortId) {
    const siblings = () =>
        find(WORK, {rootWorkEffortId, workEffortTypeEnumId: "WetTask"})
            .condition("parentWorkEffortId", parentWorkEffortId ? "equals" : "is-null", parentWorkEffortId)
            .selectField("workEffortId,sequenceNum")
            .limit(1)
    const [last] = Array.from(siblings().condition("sequenceNum", "is-not-null", null).orderBy("-sequenceNum").list())
    if (last) return Number(String(last.sequenceNum)) + 1000
    return siblings().list().length ? null : 1000
}
// The same after a rank that make gave there: shared has the last of each parent.
function nextRank(rootWorkEffortId, parentWorkEffortId, shared) {
    const key = "rank|" + (parentWorkEffortId || "")
    const last = shared.get(key)
    const rank = last === undefined ? rankOf(rootWorkEffortId, parentWorkEffortId) : last && last + 1000
    shared.set(key, rank)
    return rank
}
// What read gives, read once for all the items that are made with the map.
function once(shared, key, read) {
    if (!shared.has(key)) shared.set(key, read())
    return shared.get(key)
}
/* Makes an item in a project the user may add to, or with none a task of the user's own (with household, of that household's and given to nobody), of values {field: text} with the parent
 * checked: {workEffortId, title, alreadyMade, leadText}. times has columns of dates that are to keep their time of the day. With a
 * component and no assignee it goes to the component's lead, as leadText says. Several of one project, made one after the other in
 * a transaction, are given one map as shared. custom is what a form posts of its custom fields; with none they get their defaults, but
 * for a caller that gives them itself after it (customDefaults false): copied has those for the rules, by custom:key. */
function make({
    project,
    household = null,
    values: given,
    times = {},
    operationKey,
    shared = new Map(),
    custom = null,
    customDefaults = !custom,
    copied = {}
}) {
    const values = Object.fromEntries(Object.entries(given).filter(([, value]) => text(value)))
    const {parent} = values
    const lead =
        project && !values.assignees ? once(shared, "lead|" + (values.component || ""), () => leadFor(values.component)) : null
    if (lead) values.assignees = lead.partyId
    const first = {type: "WepTask", priority: "5"}
    if (project) {
        first.status = rules.firstStatus({rootWorkEffortId: project, purposeEnumId: values.type || first.type})
        first.visibility = once(shared, "sharesNew", () => sharesNew(project)) ? "WevGeneral" : "WevWorkGroup"
    }
    const changes = {...first, ...values}
    const me = ec.user.userAccount?.partyId || null
    const item = {rootWorkEffortId: project || null, ownerPartyId: me}
    const ofRules = custom || customDefaults ? customs.ofNew(custom, changes.type) : copied
    if (!edit.allowed(item, changes, "projects", {custom: {changes: ofRules, saved: []}}) || !edit.complete(null, {status: first.status || "WeInPlanning", ...changes}, {}, {})) return {}

    // the columns are written with the item, the rest each by its own service
    const columns = Object.keys(changes).filter(
        field => ["text", "number", "day"].includes(edit.FIELDS[field][1]) || ["type", "visibility"].includes(field)
    )
    const fields = Object.fromEntries(columns.map(field => [edit.FIELDS[field][2], edit.parsed(field, changes[field])]))
    if (ec.message.hasError()) return {}
    for (const [name, time] of Object.entries(times)) if (time) fields[name] = time
    const others = Object.keys(changes).filter(
        field => !columns.includes(field) && field !== "parent" && changes[field] !== first[field]
    )
    // two presses at once: the second waits here, then finds the item of the first by its key
    if (operationKey)
        find("moqui.security.UserAccount", {userId: ec.user.userId}).selectField("userId").forUpdate(true).disableAuthz().one()
    const {workEffortId, alreadyApplied} = created({
        ...fields,
        rootWorkEffortId: project || null,
        parentWorkEffortId: parent || null,
        sequenceNum: project ? nextRank(project, parent || null, shared) : null,
        ownerPartyId: household || me,
        assignToPartyId: project || household ? null : me,
        operationKey: operationKey || null,
        customDefaults
    })
    const made = {workEffortId, title: text(values.title), alreadyMade: !!alreadyApplied, leadText: lead?.text || null}
    if (ec.message.hasError() || alreadyApplied) return made
    if (custom) settled(workEffortId, () => customs.storeNew(workEffortId, custom, changes.type))
    if (ec.message.hasError()) return {}
    if (!project) return made
    if (me)
        call("mantle.work.WorkEffortServices.add#WorkEffortParty", {
            workEffortId,
            partyId: me,
            roleTypeId: "Reporter",
            statusId: "WeptAssigned"
        })
    if (!ec.message.hasError()) settled(workEffortId, () => others.every(edit.saver(workEffortId, changes, {}, "projects").save))
    return ec.message.hasError() ? {} : made
}
function create(p) {
    const given = edit.mapOf("values", p.values)
    if (!given) return {}
    const unknown = Object.keys(given).filter(field => !edit.isField(field))
    if (unknown.length) return refuse("${field} is not a field of a work item", {field: unknown.join(", ")})
    // what has no value is left to the item's first ones
    const values = Object.fromEntries(
        Object.entries(given)
            .map(([field, value]) => [field, ["assignees", "labels"].includes(field) ? edit.listOf(value).join(",") : value])
            .filter(([, value]) => text(value))
    )
    if (!values.title) return refuse("A work item needs a title")
    const {parent} = values
    let project = p.rootWorkEffortId || null
    if (parent) {
        const {workEffort} = call("mantle.work.TaskServices.get#TaskAccess", {
            workEffortId: parent,
            need: "update",
            app: "projects"
        })
        if (ec.message.hasError()) return {}
        if (project && workEffort.rootWorkEffortId !== project) return refuse("${parent} is in another project", {parent})
        project = workEffort.rootWorkEffortId
    }
    if (!project) return refuse("Choose the project of the work item")
    if (one(WORK, {workEffortId: project})?.workEffortTypeEnumId !== "WetProject" || !mayAdd(project))
        return refuse("You may not add work items to project ${project}", {project})
    const notes = []
    const {workEffortId} = notices.together(() => {
        const made = make({project, values, operationKey: p.operationKey, custom: p.custom || null})
        if (ec.message.hasError() || made.alreadyMade) return made
        const {workEffortId} = made
        if (made.leadText) notes.push(made.leadText)
        const steps = [
            () =>
                edit
                    .listOf(p.followers)
                    .every(
                        partyId =>
                            call("ironstone.projects.WorkItemServices.add#WorkItemFollower", {workEffortId, partyId}) &&
                            !ec.message.hasError()
                    ),
            () =>
                !(p.recordEntity && p.recordId) ||
                call("mantle.work.WorkEffortServices.link#WorkEffortRecord", {
                    workEffortId,
                    recordEntityName: p.recordEntity,
                    recordId: p.recordId
                }),
            () => {
                const files = (Array.isArray(p.files) ? p.files : [p.files]).filter(file => file && typeof file === "object")
                if (!files.length) return
                const added = call("ironstone.shared.RecordFilesServices.upload#RecordFile", {
                    recordEntityName: WORK,
                    recordId: workEffortId,
                    contentFile: files
                })
                if (added.failedList?.length) notes.push(added.message)
            }
        ]
        for (const step of steps) {
            step()
            if (ec.message.hasError()) return {}
        }
        return made
    })
    if (ec.message.hasError() || !workEffortId) return {}
    const added = L("Work item ${workEffortId} added: ${name}", {workEffortId, name: text(values.title)})
    return {
        workEffortId,
        url: "/qapps/Projects/WorkItems/WorkItemDetail?workEffortId=" + encodeURIComponent(workEffortId),
        message: [added, ...notes].join("; ")
    }
}

// ===== the New form =====

const FORM =
    "title,type,priority,assignees,milestone,release,sprint,component,parent,labels,start,due,points,estimate,budget,visibility,description".split(
        ","
    )
// what the next of several items keeps of the one before it
const KEPT = ["type", "milestone", "release", "sprint", "component", "parent", "labels"]
const joined = value => (Array.isArray(value) ? value.join(",") : value)
// What the form posts, by the names of create#WorkItem; get(name) is a parameter of the request.
const posted = get => ({
    rootWorkEffortId: get("rootWorkEffortId") || null,
    values: Object.fromEntries(FORM.map(field => [field, joined(get(field)) || ""])),
    followers: joined(get("followers")) || null,
    files: get("files") || null,
    recordEntity: get("recordEntity") || null,
    recordId: get("recordId") || null,
    operationKey: get("operationKey") || null
})
const DRAFT = "newWorkItem"
// The form's next opening, in this session, has these values: {rootWorkEffortId, values, recordEntity, recordId}.
const keep = draft => {
    ec.web.sessionAttributes[DRAFT] = JSON.stringify(draft)
}
const kept = () => JSON.parse(ec.web?.sessionAttributes?.remove(DRAFT) || "null")
// The fields that every new item has a value of.
const FIRST = ["title", "type", "priority", "visibility"]
/* Where a quick way to add an item goes on in the New form, as the item needs a field that was not asked for there, by itself or by a rule
 * of its flow: the words for its user, the form's next opening having what was asked; null when the item can be made as it is. */
function goesOn(asked) {
    const {rootWorkEffortId, values} = asked
    const item = {rootWorkEffortId, purposeEnumId: text(values.type) || "WepTask", ownerPartyId: ec.user.userAccount?.partyId}
    const ruled = rootWorkEffortId ? requiredAt({...item, statusId: rules.firstStatus(item)}) : []
    const labels = [
        ...customs.askedOfNew(item.purposeEnumId, ruled),
        ...ruled.filter(field => FORM.includes(field) && !FIRST.includes(field) && !text(joined(values[field]))).map(labelOf)
    ]
    if (!labels.length) return null
    keep(asked)
    return L("Not added yet, as a work item needs: ${fields}", {fields: labels.join(", ")})
}
const next = ({rootWorkEffortId, values}) =>
    keep({rootWorkEffortId, values: Object.fromEntries(KEPT.map(field => [field, values[field]]))})
// The page the form was opened from: Projects' list with its find, an item, a release or a milestone.
const PAGES = {
    item: "//Projects/WorkItems/WorkItemDetail",
    release: "//Projects/Projects/ReleaseDetail",
    milestone: "//Projects/Projects/MilestoneDetail"
}
function backTo({from, fromId, listFind, listProjectId}) {
    if (Object.hasOwn(PAGES, from || "") && fromId) return {url: PAGES[from], parameters: {workEffortId: fromId}}
    return ec.resource
        .script("component://mr-boss/service/ironstone/projects/WorkItemFind.js")
        .backTo(listFind || "{}", listProjectId || null)
}
function options(projectId, field, term) {
    if (!mayAdd(projectId)) return []
    const words = text(term).toLowerCase()
    const all = (name, parameters) => Array.from(call(name, parameters).optionList || [])
    if (field === "parent")
        return all("ironstone.projects.WorkItemServices.search#WorkItemOptions", {
            term,
            use: "bulkParent",
            rootWorkEffortId: projectId
        }).filter(({value}) => value !== "_none")
    const listed = () =>
        field === "type"
            ? Array.from(
                  call("ironstone.projects.ProjectServices.get#WorkItemTypes", {rootWorkEffortId: projectId}).offeredList || [],
                  ({enumId, label}) => ({value: enumId, label})
              )
            : edit
                  .optionsOf(field === "followers" ? "assignees" : field, {rootWorkEffortId: projectId}, "projects", "")
                  .map(({key, text: label}) => ({value: key, label}))
    const found = listed().filter(({label}) => !words || label.toLowerCase().includes(words))
    if (!["assignees", "followers"].includes(field)) return found
    const more = all("ironstone.commons.TaskServices.search#Assignees", {term})
    return [...found, ...more.filter(({value}) => !found.some(option => option.value === value))]
}

;({create, make, mayAdd, once, sharesNew, options, posted, keep, kept, next, goesOn, backTo})
