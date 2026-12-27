/* The components of a project as its Settings show them, for those who manage it: each with its lead, whom a new item of the
 * component is assigned to when no one is chosen (Mantle's WorkComponents.js), and how many open items it has. A closed one is
 * offered no more and stays on its items. */
const {find, one, text, blank} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const edit = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js")
const components = ec.resource.script("component://mr-mantle/service/mantle/work/WorkComponents.js")
const WORK = "mantle.work.effort.WorkEffort"
const [OPEN, CLOSED] = ["WeInProgress", "WeComplete"]
const L = (words, values) => ec.resource.expand(words, "", values || {})
const refuse = (words, values) => {
    ec.message.addError(L(words, values))
    return null
}
const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters).call() || {}
function mayManage(projectId, need = "manage") {
    call("mantle.work.ProjectServices.get#ProjectAccess", {workEffortId: projectId, need})
    return !ec.message.hasError()
}
const isClosed = row => edit.DONE.includes(row.statusId)

/* {componentList, leadOptions}: the open ones first, by name. */
function list(projectId) {
    if (!mayManage(projectId)) return {}
    const rows = Array.from(
        find(WORK, {rootWorkEffortId: projectId, workEffortTypeEnumId: "WetComponent"}).orderBy("workEffortName").limit(500).list()
    )
    const leads = components.leads(rows.map(row => row.workEffortId))
    const {groupList} = call("ironstone.projects.WorkItemServices.find#WorkItems", {
        list: "open",
        rootWorkEffortId: projectId,
        groupBy: "componentId",
        pageSize: 1,
        withCounts: false
    })
    const openItems = new Map(Array.from(groupList || [], group => [group.value, group.count]))
    const componentList = rows.map(row => {
        const lead = leads.get(row.workEffortId)
        const away = lead && !components.worksOn(projectId, lead)
        return {
            componentId: row.workEffortId,
            name: row.workEffortName || row.workEffortId,
            description: row.description || "",
            leadText: !lead ? "" : away ? L("${name} (not on the project)", {name: edit.partyName(lead)}) : edit.partyName(lead),
            openCount: openItems.get(row.workEffortId) || 0,
            closed: isClosed(row)
        }
    })
    componentList.sort((left, right) => left.closed - right.closed)
    return {componentList, leadOptions: leadOptions(projectId)}
}
// those who work on the project
const leadOptions = projectId =>
    edit
        .optionsOf("assignees", {rootWorkEffortId: projectId}, "projects", "")
        .filter(({key}) => key !== ec.user.userAccount?.partyId || components.worksOn(projectId, key))

const LABELS = {name: "Name", lead: "Lead##Team", description: "Description"}
// The component, for one who manages its open project; null, with an error, for anything else.
function managed(componentId, forUpdate) {
    const row = find(WORK, {workEffortId: componentId}).forUpdate(!!forUpdate).one()
    if (row?.workEffortTypeEnumId !== "WetComponent") return refuse("${componentId} is not a component", {componentId})
    return mayManage(row.rootWorkEffortId, "change") ? row : null
}
const valueOf = (row, field) =>
    ({name: row.workEffortName, description: row.description, lead: components.leads([row.workEffortId]).get(row.workEffortId)})[field] || ""
/* What the editor of a field starts from: {value}, or for the lead {options, selected}. */
function fieldValue(componentId, field) {
    const row = LABELS[field] ? managed(componentId) : null
    if (!row) return {}
    const value = valueOf(row, field)
    if (field !== "lead") return {value, allowEmpty: field !== "name"}
    const options = leadOptions(row.rootWorkEffortId)
    if (value && !options.some(({key}) => key === value)) options.unshift({key: value, text: edit.partyName(value)})
    return {options: [{value: "", label: L("No lead")}, ...options.map(({key, text: label}) => ({value: key, label}))], selected: value}
}
/* Saves a field (name, lead, description), or with closed true or false closes the component or opens it again: {valueText,
 * message}. readValue, the value the editor started from, is checked: what someone else changed meanwhile is not written over. */
function save({componentId, field, value, readValue, closed}) {
    const row = managed(componentId, true)
    if (!row) return {}
    const update = fields => {
        call("mantle.work.ProjectServices.update#Milestone", {workEffortId: componentId, ...fields})
        return !ec.message.hasError()
    }
    const name = row.workEffortName || componentId
    if (closed != null) {
        if (isClosed(row) !== closed && !update({statusId: closed ? CLOSED : OPEN})) return {}
        return {message: closed ? L("${name} is closed: it is offered no more", {name}) : L("${name} is open again", {name})}
    }
    if (!LABELS[field]) return refuse("${field} is not a field of a component", {field}) || {}
    const label = L(LABELS[field])
    const plain = given => String(given ?? "").replace(/\r\n?/g, "\n").trim()
    const [now, wanted] = [plain(valueOf(row, field)), plain(value)]
    const textOf = given => (field === "lead" && given ? edit.partyName(given) : given)
    if (readValue != null && plain(readValue) !== now && wanted !== now)
        return refuse("${label} was changed meanwhile to ${value}: nothing is saved", {label, value: textOf(now) || "–"}) || {}
    if (wanted !== now) {
        const parameter = {name: "workEffortName", lead: "leadPartyId", description: "description"}[field]
        if (!update(wanted || field === "name" ? {[parameter]: wanted} : {clearFields: parameter})) return {}
    }
    return {valueText: textOf(wanted) || "–", message: L("${label} of ${name} saved", {label, name: field === "name" ? wanted : name})}
}
function add({projectId, name, leadPartyId, description}) {
    if (!mayManage(projectId, "change")) return {}
    const named = text(name)
    if (!named) return refuse("A component needs a name") || {}
    // two presses, or two managers, at once: the second waits here and finds the first one's
    find(WORK, {workEffortId: projectId}).forUpdate(true).one()
    const same = Array.from(find(WORK, {rootWorkEffortId: projectId, workEffortTypeEnumId: "WetComponent"}).list()).some(
        row => text(row.workEffortName).toLowerCase() === named.toLowerCase()
    )
    if (same) return refuse("The project has a component ${name} already", {name: named}) || {}
    const {workEffortId: componentId} = call("mantle.work.ProjectServices.create#Component", {
        rootWorkEffortId: projectId,
        workEffortName: named,
        description: blank(description) ? null : description,
        leadPartyId: leadPartyId || null
    })
    return ec.message.hasError() ? {} : {componentId, message: L("Component ${name} added", {name: named})}
}
/* Who a new item of the component goes to when no one is chosen: {partyId, text}, or null. */
function leadFor(componentId) {
    const partyId = componentId && components.leadOf(componentId)
    if (!partyId || !edit.choosable(partyId)) return null
    const name = edit.partyName(partyId)
    const component = one(WORK, {workEffortId: componentId})?.workEffortName || componentId
    return {partyId, text: L("assigned to ${name}, who leads ${component}", {name, component})}
}

;({list, fieldValue, save, add, leadFor})
