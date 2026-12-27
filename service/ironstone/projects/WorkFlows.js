// The status flows of work items that Projects' settings make and change (Settings › Workflows; ProjectServices.xml), and those that a
// project may take. mr-mantle's WorkRules.js holds the items to them. What is changed here are the projects' own flows, those of WorkFlow
// (Development, which mr-mantle ships, too), and Default, which other work follows too, by an administrator of Projects. No other flow is,
// whoever keeps it: a component (StatusFlow.managedBy: a production run's, a work order's), or the instance, whose own are changed in the
// Tools app's Status Flows. Statuses and flows have no owner: every organization's projects use them, so only those who change what all
// share change them (sharedRefusal). CC0 plus patent grant.
const {find, one, blank} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const access = ec.resource.script("component://mr-mantle/service/mantle/Access.js")
const rules = ec.resource.script("component://mr-mantle/service/mantle/work/WorkRules.js")
const fields = ec.resource.script("component://mr-mantle/service/mantle/work/WorkFieldRules.js")
const {OUTSIDE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkComponents.js")
const {DONE} = ec.resource.script("component://mr-mantle/service/mantle/work/WorkItems.js")
const FLOW = "moqui.basic.StatusFlow"
const MOVE = "moqui.basic.StatusFlowTransition"
const FIRST = "moqui.basic.StatusFlowItem"
const STATUS = "moqui.basic.StatusItem"
const WORK_FLOW = "mantle.work.effort.WorkFlow"
const MOVE_ROLE = "mantle.work.effort.WorkFlowMoveRole"
const FIELD_RULE = "mantle.work.effort.WorkFieldRule"
const EFFORT = "mantle.work.effort.WorkEffort"
// the colors of a status, by the words the forms have for them
const COLORS = {"grey-7": "Grey", primary: "Blue", warning: "Amber", positive: "Green", negative: "Red", info: "Teal"}
const NAME_LENGTH = 60
const L = (text, parameters) => ec.resource.expand(ec.l10n.localize(text), "", parameters || {})
// Read past the cache: statuses and flows are cached entities, and what is asked here decides a change of them.
const storedRows = (entity, fields) => Array.from(find(entity, fields).useCache(false).list())
const refuse = (text, parameters) => {
    ec.message.addError(L(text, parameters))
    return {}
}
// A localized field as it was typed: a script's read gives the text in the user's language, which is not to be written back.
const typed = (row, field) => row?.getOriginalDbValue(field) || null
// Past the grants of the user, whom the callers here have answered for: these are the server's configuration.
const write = (name, parameters) => ec.service.sync().name(name).parameters(parameters).disableAuthz().call() || {}

// ---- which flows ----
const flowName = ({statusFlowId, description}) => L(statusFlowId === "Default" ? "Default" : description || statusFlowId)
/* the flows that a project may take, {key, text}, with those of current that it has now */
const flowOptions = (...current) => rules.choices(...current).map(flow => ({key: flow.statusFlowId, text: flowName(flow)}))

// ---- who changes them ----
/* why the user may not change the work statuses, and so no flow, or null: mr-mantle's ProjectScope.js changesShared */
const sharedRefusal = () =>
    ec.resource.script("component://mr-mantle/service/mantle/work/ProjectScope.js").changesShared()
        ? null
        : L("All organizations share the work statuses and flows: a Projects administrator not limited to one changes them")
/* why Projects' settings may not change the flow, or null */
function flowRefusal(statusFlowId) {
    const shared = sharedRefusal()
    if (shared) return shared
    if (statusFlowId === "Default")
        return access.areaAdmin("PROJECTS") ? null : L("Other work follows the Default flow too, so an administrator changes it")
    if (one(WORK_FLOW, {statusFlowId}) && !storedRows(MOVE, {statusFlowId}).some(move => move.userPermissionId)) return null
    const component = one(FLOW, {statusFlowId})?.managedBy
    return component
        ? L("Flow ${statusFlowId} is not one of the projects' own; the component ${component} keeps it", {statusFlowId, component})
        : L("Flow ${statusFlowId} is not one of the projects' own; an administrator changes it in Tools", {statusFlowId})
}
/* why the flow may not gain the move, or null: Default's moves are every work's, so one kept for a permission is not opened there */
function moveRefusal(statusFlowId, statusId, toStatusId) {
    if (statusFlowId !== "Default") return null
    const kept = storedRows(MOVE, {statusId, toStatusId}).map(move => move.userPermissionId)
    if (!kept.length || kept.some(userPermissionId => !userPermissionId)) return null
    return L("This move is kept for a permission in the flow of other work, so it is not added here")
}
/* Runs change for one who manages Projects' settings, unless refusal() gives a reason not to. */
function changing(refusal, change) {
    ec.service.sync().name("ironstone.projects.ProjectServices.check#SettingsManager").call()
    if (ec.message.hasError()) return {}
    const reason = refusal()
    if (!reason) return change()
    ec.message.addError(reason)
    return {}
}

// ---- what the page shows ----
const statusName = statusId => L(one(STATUS, {statusId})?.description || statusId)
const roleKey = ({roleOfEnumId, roleTypeId}) => roleOfEnumId + "|" + roleTypeId
const roleName = roleTypeId => L(one("mantle.party.RoleType", {roleTypeId})?.description || roleTypeId)
const roleText = ({roleOfEnumId, roleTypeId}) =>
    L(roleOfEnumId === "WrrProject" ? "${role} on the project" : "${role} of the item", {role: roleName(roleTypeId)})
/* the roles a move may be kept for, {key, text}: those of people who work on a project, and the owner, assignee and reporter of the
 * item */
function roleOptions() {
    const onProject = storedRows("mantle.party.RoleGroupMember", {roleGroupEnumId: "RgpProject"})
        .map(row => row.roleTypeId)
        .filter(id => !OUTSIDE.includes(id) && !["Assignee", "DefaultAssignee"].includes(id))
    const options = [
        ...["Owner", "Assignee", "Reporter"].map(roleTypeId => ({roleOfEnumId: "WrrItem", roleTypeId})),
        ...onProject.map(roleTypeId => ({roleOfEnumId: "WrrProject", roleTypeId}))
    ].map(role => ({key: roleKey(role), text: roleText(role)}))
    return options.sort((left, right) => left.text.localeCompare(right.text))
}
const rolesOf = move => storedRows(MOVE_ROLE, {statusFlowId: move.statusFlowId, statusId: move.statusId, toStatusId: move.toStatusId})
const whoText = roles => (roles.length ? roles.map(roleText).sort().join(", ") : L("Anyone who may change the item"))
// ---- the rules of fields ----
const itemTypes = () => ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemEdit.js").types()
/* the fields a rule may be of, {key, text}: those the project's forms show, and the custom ones on Projects' screens that the user sees */
function fieldOptions() {
    const onProjects = ({screens}) => !screens.length || screens.some(path => path === "Projects" || path.startsWith("Projects/"))
    const own = fields.RULED.map(key => ({key, text: L(fields.FIELDS[key][0])}))
    const custom = Array.from(ec.entity.getCustomFields(EFFORT))
        .filter(field => field.maySee && !field.ended && onProjects(field))
        .map(({key, label}) => ({key: fields.CUSTOM + key, text: L(label)}))
    return own.concat(custom).sort((left, right) => left.text.localeCompare(right.text))
}
const meets = (left, right) => !left || !right || left === right
/* what a rule says, in a sentence: "In Review (Bug Fix), Estimate is required, but not for Owner of the item" */
function ruleText(rule) {
    const status = rule.statusId ? statusName(rule.statusId) : L("In every status")
    const type = rule.purposeEnumId ? " (" + L(one("moqui.basic.Enumeration", {enumId: rule.purposeEnumId})?.description || rule.purposeEnumId) + ")" : ""
    const roles = Array.from(fields.rolesLeftOut(rule), roleText).sort().join(", ")
    const words = {where: status + type, field: fields.labelOf(rule.fieldName), roles}
    if (rule.ruleEnumId === fields.REQUIRED)
        return L(roles ? "${where}, ${field} is required, but not for ${roles}" : "${where}, ${field} is required", words)
    return L(roles ? "${where}, ${field} is read only, but not for ${roles}" : "${where}, ${field} is read only", words)
}
/* what keeps a rule of a flow from holding, or null */
function ruleNote(rule, others) {
    const custom = fields.FIELDS[rule.fieldName] ? null : fields.customField(rule.fieldName)
    if (!fields.FIELDS[rule.fieldName] && (!custom || custom.ended)) return L("The field has ended, so this rule does nothing")
    if (rule.ruleEnumId !== fields.REQUIRED) return null
    const over = others.filter(
        ({ruleEnumId, fieldName, purposeEnumId}) => ruleEnumId === fields.READ_ONLY && fieldName === rule.fieldName && meets(purposeEnumId, rule.purposeEnumId)
    )
    if (over.some(({statusId}) => meets(statusId, rule.statusId)))
        return L("Another rule has this field read only: where both hold, it is read only and not required")
    // the people that both leave out fill it beforehand
    const rolesOut = one => Array.from(fields.rolesLeftOut(one), roleKey).sort().join()
    const moves = storedRows(MOVE, {statusFlowId: rule.statusFlowId})
    const before = over.filter(other => !rolesOut(rule) || rolesOut(other) !== rolesOut(rule)).map(({statusId}) => statusId)
    const from = Array.from(new Set(moves.filter(move => before.includes(move.statusId) && move.toStatusId === rule.statusId).map(move => statusName(move.statusId))))
    return from.length ? L("The field is read only in ${statuses}: an item that comes from there without it is given it in the move alone", {statuses: from.join(", ")}) : null
}
function ruleList(statusFlowId) {
    const all = storedRows(FIELD_RULE, {statusFlowId})
    const place = ({statusId}) => (statusId ? Number(one(STATUS, {statusId})?.sequenceNum ?? 99) : -1)
    return all
        .map(rule => ({workFieldRuleId: rule.workFieldRuleId, place: place(rule), text: ruleText(rule), note: ruleNote(rule, all)}))
        .sort((left, right) => left.place - right.place || left.text.localeCompare(right.text))
}
/* what the form of a new rule shows (get#FieldRuleOptions) */
const ruleOptions = statusFlowId => ({
    lockedText: ruleRefusal(statusFlowId),
    fieldOptions: fieldOptions(),
    statusOptions: rules.statusesOf(statusFlowId).map(key => ({key, text: statusName(key)})),
    typeOptions: itemTypes(),
    roleOptions: roleOptions()
})
/* why the flow's field rules may not be changed, or null */
const ruleRefusal = statusFlowId =>
    flowRefusal(statusFlowId) || (one(WORK_FLOW, {statusFlowId}) ? null : L("Other work follows the Default flow too, so it has no rules of fields: make a flow for projects"))
const isEnded = flow => !!flow.thruDate && ec.user.timestampMillis(flow.thruDate) <= Number(ec.user.nowTimestamp)
/* how many projects have each flow, for their items or a type of them: (statusFlowId) => text, the number of those the user sees,
 * "and others" when there are more */
function projectCounts() {
    const info = ec.service.sync().name("mantle.work.ProjectServices.get#VisibleProjectInfo").disableAuthz().call() || {}
    const visible = new Set(Array.from(info.visibleProjectIds || []))
    const using = new Map()
    const add = (statusFlowId, projectId) => using.set(statusFlowId, (using.get(statusFlowId) || new Set()).add(projectId))
    for (const row of find(EFFORT, {workEffortTypeEnumId: "WetProject"}).selectField("workEffortId,statusFlowId").list())
        add(row.statusFlowId || "Default", row.workEffortId)
    for (const row of storedRows("mantle.work.effort.WorkTypeFlow", {})) add(row.statusFlowId, row.workEffortId)
    return statusFlowId => {
        const all = Array.from(using.get(statusFlowId) || [])
        const seen = info.allProjects ? all : all.filter(id => visible.has(id))
        return seen.length === all.length ? String(all.length) : L("${count} and others", {count: seen.length})
    }
}
/* the flows that projects take or took */
function flowList() {
    const own = storedRows(WORK_FLOW, {})
    const countOf = projectCounts()
    return rules.choices(...own.map(flow => flow.statusFlowId)).map(flow => ({
        statusFlowId: flow.statusFlowId,
        description: flowName(flow),
        projectCount: countOf(flow.statusFlowId),
        isOwn: flow.statusFlowId !== "Default",
        ended: own.some(row => row.statusFlowId === flow.statusFlowId && isEnded(row))
    }))
}
/* how many open items of a flow are in a status */
function openCount(statusFlowId, statusId) {
    const flows = new Map()
    const flowOf = row => {
        const key = [row.statusFlowId, row.rootWorkEffortId, row.purposeEnumId].join("|")
        if (!flows.has(key)) flows.set(key, rules.flowOf(row))
        return flows.get(key)
    }
    return Array.from(
        find(EFFORT, {workEffortTypeEnumId: "WetTask", statusId}).selectField("statusFlowId,rootWorkEffortId,purposeEnumId").list()
    ).filter(row => flowOf(row) === statusFlowId).length
}
/* what taking a move out leaves behind, when it is the last one out of an open status that items are in; "" else. moves are the
 * flow's, with it */
function leftBehind({statusFlowId, statusId}, moves) {
    if (DONE.includes(statusId) || moves.filter(move => move.statusId === statusId).length > 1) return ""
    const count = openCount(statusFlowId, statusId)
    const words = {status: statusName(statusId), count}
    return count ? L("Open items in ${status}: ${count}. With no move out of it each can go to any open status of the flow", words) : ""
}
/* the page of a flow (get#Workflows) */
function page(statusFlowId) {
    const flows = flowList()
    const shown = flows.find(flow => flow.statusFlowId === statusFlowId) || flows.find(flow => flow.isOwn) || flows[0]
    const flowId = shown.statusFlowId
    const statuses = Array.from(find(STATUS, {statusTypeId: "WorkEffort"}).orderBy("sequenceNum").list())
    const place = new Map(statuses.map((status, index) => [status.statusId, index]))
    const moves = storedRows(MOVE, {statusFlowId: flowId})
        .filter(move => place.has(move.statusId) && place.has(move.toStatusId))
        .sort((a, b) => place.get(a.statusId) - place.get(b.statusId) || place.get(a.toStatusId) - place.get(b.toStatusId))
    const inFlow = rules.statusesOf(flowId)
    const first = rules.firstStatuses(flowId)
    const colors =
        ec.service
            .sync()
            .name("org.moqui.ui.StatusServices.get#StatusColors")
            .parameters({statusIdList: statuses.map(status => status.statusId)})
            .call()?.colors || {}
    const stops = inFlow.filter(id => !DONE.includes(id) && !moves.some(move => move.statusId === id))
    const lockedText = flowRefusal(flowId)
    return {
        statusFlowId: flowId,
        // the names are as they were typed for who changes them here
        flowName: (shown.isOwn && !lockedText && typed(one(FLOW, {statusFlowId: flowId}), "description")) || shown.description,
        flowIsOwn: shown.isOwn,
        flowEnded: shown.ended,
        flowList: flows,
        transitionList: moves.map(move => ({
            statusFlowId: flowId,
            statusId: move.statusId,
            toStatusId: move.toStatusId,
            fromText: statusName(move.statusId),
            toText: statusName(move.toStatusId),
            transitionName: (lockedText ? move.transitionName : typed(move, "transitionName")) || "",
            whoText: whoText(rolesOf(move)),
            leftText: leftBehind(move, moves)
        })),
        statusList: statuses.map(status => ({
            statusId: status.statusId,
            description: status.description || status.statusId,
            sequenceNum: status.sequenceNum,
            colorText: status.statusColor ? L(COLORS[status.statusColor] || status.statusColor) : L("(by its name)"),
            colorShown: colors[status.statusId] || "grey-7",
            inFlow: inFlow.includes(status.statusId),
            isFirst: first.includes(status.statusId),
            isOpen: !DONE.includes(status.statusId),
            isUsed: isUsed(status.statusId)
        })),
        fieldRuleList: shown.isOwn ? ruleList(flowId) : [],
        stopText: stops.length ? L("No move leads out of: ${statuses}", {statuses: stops.map(statusName).join(", ")}) : null,
        canChangeStatuses: !sharedRefusal(),
        lockedText
    }
}
/* what the form of a move shows (get#FlowMove); openText names the flow's other moves to the same status that anyone may make */
function move(key) {
    const open = key.toStatusId
        ? storedRows(MOVE, {statusFlowId: key.statusFlowId, toStatusId: key.toStatusId}).filter(
              other => other.statusId !== key.statusId && one(STATUS, {statusId: other.statusId})?.statusTypeId === "WorkEffort" && !rolesOf(other).length
          )
        : []
    const words = {to: key.toStatusId && statusName(key.toStatusId), statuses: open.map(other => statusName(other.statusId)).join(", ")}
    return {
        openText: open.length ? L("Anyone who may change the item can also move it to ${to} from: ${statuses}", words) : null,
        lockedText: flowRefusal(key.statusFlowId),
        flowIsOwn: !!one(WORK_FLOW, {statusFlowId: key.statusFlowId}),
        transitionName: (key.statusId && typed(one(MOVE, key), "transitionName")) || "",
        roles: key.statusId ? rolesOf(key).map(roleKey) : [],
        roleOptions: roleOptions(),
        statusOptions: Array.from(find(STATUS, {statusTypeId: "WorkEffort"}).orderBy("sequenceNum").list(), ({statusId}) => ({
            key: statusId,
            text: statusName(statusId)
        }))
    }
}
/* whether a flow, work or the history of work has a status, which would show its id once it is gone */
const isUsed = statusId =>
    storedRows(MOVE, {statusId}).length > 0 ||
    storedRows(MOVE, {toStatusId: statusId}).length > 0 ||
    Number(find(EFFORT, {statusId}).limit(1).count()) > 0 ||
    ["oldValueText", "newValueText"].some(
        field => Number(find("moqui.entity.EntityAuditLog", {changedEntityName: EFFORT, changedFieldName: "statusId", [field]: statusId}).limit(1).count()) > 0
    )

// ---- changes ----
// A name typed for a flow or a status: null, with an error, for one that is empty, too long, no plain text or another's.
function named(value, others) {
    const name = String(value ?? "").trim()
    const problem = !name
        ? "Give it a name"
        : name.length > NAME_LENGTH
          ? "A name has at most ${length} characters"
          : /[<>$]/.test(name)
            ? "A name has no <, > or $"
            : others.some(other => String(other ?? "").toLowerCase() === name.toLowerCase())
              ? "${name} is there already"
              : null
    if (!problem) return name
    refuse(problem, {name, length: NAME_LENGTH})
    return null
}
const otherFlows = statusFlowId =>
    ["Default"].concat(
        storedRows(WORK_FLOW, {})
            .filter(flow => flow.statusFlowId !== statusFlowId)
            .map(flow => one(FLOW, {statusFlowId: flow.statusFlowId})?.description)
    )
/* Makes a flow of the projects' own with the moves, roles, rules of fields and first statuses of another (Default or one of theirs); no project takes
 * it until one chooses it. */
const createFlow = ({description, fromFlowId}) =>
    changing(sharedRefusal, () => {
        const from = fromFlowId || "Default"
        if (!rules.isChoice(from) || (from !== "Default" && isEnded(one(WORK_FLOW, {statusFlowId: from})))) return refuse("${statusFlowId} is not a status flow that projects take", {statusFlowId: from})
        const name = named(description, otherFlows())
        if (!name) return {}
        const {statusFlowId} = write("create#" + FLOW, {statusTypeId: "WorkEffort", description: name, managedBy: "mr-boss"})
        write("create#" + WORK_FLOW, {statusFlowId})
        const isWork = statusId => one(STATUS, {statusId})?.statusTypeId === "WorkEffort"
        const moves = storedRows(MOVE, {statusFlowId: from}).filter(
            move => !move.userPermissionId && isWork(move.statusId) && isWork(move.toStatusId)
        )
        for (const move of moves) {
            const {statusId, toStatusId, transitionSequence} = move
            write("create#" + MOVE, {statusFlowId, statusId, toStatusId, transitionName: typed(move, "transitionName"), transitionSequence})
        }
        for (const {statusId, toStatusId, roleOfEnumId, roleTypeId} of storedRows(MOVE_ROLE, {statusFlowId: from}))
            write("create#" + MOVE_ROLE, {statusFlowId, statusId, toStatusId, roleOfEnumId, roleTypeId})
        for (const {workFieldRuleId: ofRule, statusId, purposeEnumId, fieldName, ruleEnumId} of storedRows(FIELD_RULE, {statusFlowId: from})) {
            const {workFieldRuleId} = write("create#" + FIELD_RULE, {statusFlowId, statusId, purposeEnumId, fieldName, ruleEnumId})
            for (const {roleOfEnumId, roleTypeId} of storedRows(FIELD_RULE + "Role", {workFieldRuleId: ofRule}))
                write("create#" + FIELD_RULE + "Role", {workFieldRuleId, roleOfEnumId, roleTypeId})
        }
        for (const {statusId, isInitial} of storedRows(FIRST, {statusFlowId: from}).filter(row => isWork(row.statusId)))
            write("create#" + FIRST, {statusFlowId, statusId, isInitial})
        return {statusFlowId, message: L("Flow ${name} made, with the moves of ${from}", {name, from: flowName({statusFlowId: from, ...flowRow(from)})})}
    })
const flowRow = statusFlowId => ({description: one(FLOW, {statusFlowId})?.description})
/* Renames a flow, or with ended (Y or true, N or false) ends it (projects that have it keep it, no other takes it) or offers it again. */
const updateFlow = ({statusFlowId, description, ended}) =>
    changing(
        () => flowRefusal(statusFlowId),
        () => {
            if (statusFlowId === "Default") return refuse("The Default flow keeps its name and is always offered")
            // three states: neither given (or empty) is a rename, so it is not a Boolean parameter, which reads empty as false
            const given = String(ended ?? "").trim().toLowerCase()
            if (given) {
                const ends = ["y", "true"].includes(given)
                write("update#" + WORK_FLOW, {statusFlowId, thruDate: ends ? ec.user.nowTimestamp : null})
                const name = flowName({statusFlowId, ...flowRow(statusFlowId)})
                return {message: L(ends ? "${name} is offered no more; projects that have it keep it" : "${name} is offered again", {name})}
            }
            const name = named(description, otherFlows(statusFlowId))
            if (!name) return {}
            write("update#" + FLOW, {statusFlowId, description: name})
            return {message: L("${name} saved", {name})}
        }
    )
// The roles chosen in a form, a list or comma text of keys of roleOptions: null, with an error of the words, when one is none of them.
function chosenRoles(roles, words) {
    const wanted = Array.from(new Set(Array.isArray(roles) ? roles : String(roles || "").split(","))).filter(role => role)
    const known = roleOptions().map(option => option.key)
    const unknown = wanted.filter(role => !known.includes(role))
    return unknown.length ? refuse(words, {roles: unknown.join(", ")}) && null : wanted
}
/* Adds or changes a move, with its name and who makes it (roles, keys of roleOptions; empty: anyone; not given: as they are), or
 * with remove takes it out. */
const storeMove = ({statusFlowId, statusId, toStatusId, transitionName, roles, remove}) => {
    const key = {statusFlowId, statusId, toStatusId}
    return changing(
        () => flowRefusal(statusFlowId) || (remove || one(MOVE, key) ? null : moveRefusal(statusFlowId, statusId, toStatusId)),
        () => {
            const [from, to] = [statusId, toStatusId].map(id => one(STATUS, {statusId: id}))
            if (from?.statusTypeId !== "WorkEffort" || to?.statusTypeId !== "WorkEffort")
                return refuse("A work flow moves between work statuses")
            if (statusId === toStatusId) return refuse("A move goes to another status")
            const words = {from: statusName(statusId), to: statusName(toStatusId)}
            const had = rolesOf(key)
            const clear = () => {
                for (const {roleOfEnumId, roleTypeId} of had) write("delete#" + MOVE_ROLE, {...key, roleOfEnumId, roleTypeId})
            }
            if (remove) {
                const left = one(MOVE, key) ? leftBehind(key, storedRows(MOVE, {statusFlowId})) : ""
                clear()
                if (one(MOVE, key)) write("delete#" + MOVE, key)
                return {message: L("${from} to ${to} taken out", words) + (left && ". " + left)}
            }
            const wanted = roles == null ? null : chosenRoles(roles, "${roles} is not a role that a move is kept for")
            if (roles != null && !wanted) return {}
            if (wanted?.length && !one(WORK_FLOW, {statusFlowId}))
                return refuse("Other work follows the Default flow too, so its moves are kept for no role: make a flow for projects")
            const name = String(transitionName ?? "").trim() || typed(one(MOVE, key), "transitionName") || typed(to, "description")
            if (name.length > NAME_LENGTH || /[<>$]/.test(name)) return refuse("A name has no <, > or $, and at most ${length} characters", {length: NAME_LENGTH})
            write("store#" + MOVE, {...key, transitionName: name})
            if (wanted) {
                clear()
                for (const [roleOfEnumId, roleTypeId] of wanted.map(role => role.split("|"))) write("create#" + MOVE_ROLE, {...key, roleOfEnumId, roleTypeId})
            }
            return {message: L("${from} to ${to}: ${name}", {...words, name}) + (wanted ? " · " + whoText(rolesOf(key)) : "")}
        }
    )
}
/* Adds a rule of a field to a flow of the projects' own: required or read only (ruleEnumId) in a status and for a type, empty for all,
 * but for the holders of roles (keys of roleOptions). */
const createRule = ({statusFlowId, statusId, purposeEnumId, fieldName, ruleEnumId, roles}) =>
    changing(
        () => ruleRefusal(statusFlowId),
        () => {
            const rule = {statusFlowId, statusId: statusId || null, purposeEnumId: purposeEnumId || null, fieldName, ruleEnumId}
            if (!fieldOptions().some(({key}) => key === fieldName)) return refuse("${field} is not a field that a rule is made for", {field: fieldName})
            if (![fields.REQUIRED, fields.READ_ONLY].includes(ruleEnumId)) return refuse("Choose whether the field is required or read only")
            if (ruleEnumId === fields.REQUIRED && ["priority", "visibility"].includes(fieldName)) return refuse("${field} always has a value", {field: fields.labelOf(fieldName)})
            if (ruleEnumId === fields.REQUIRED && fieldName === "resolution" && statusId && !DONE.includes(statusId))
                return refuse("An item that is ${status} has no resolution, so it is not required there", {status: statusName(statusId)})
            if (statusId && !rules.statusesOf(statusFlowId).includes(statusId)) return refuse("${status} is not a status of the flow", {status: statusName(statusId)})
            if (purposeEnumId && !itemTypes().some(({key}) => key === purposeEnumId)) return refuse("${type} is not a type of work item", {type: purposeEnumId})
            const wanted = chosenRoles(roles, "${roles} is not a role that a rule leaves out")
            if (!wanted) return {}
            const isSame = other => ["statusId", "purposeEnumId", "fieldName", "ruleEnumId"].every(name => (other[name] || null) === rule[name])
            if (storedRows(FIELD_RULE, {statusFlowId}).some(isSame)) return refuse("There is such a rule: delete it first, to leave out other roles")
            const {workFieldRuleId} = write("create#" + FIELD_RULE, rule)
            for (const [roleOfEnumId, roleTypeId] of wanted.map(role => role.split("|")))
                write("create#" + FIELD_RULE + "Role", {workFieldRuleId, roleOfEnumId, roleTypeId})
            const made = ruleList(statusFlowId).find(row => row.workFieldRuleId === workFieldRuleId)
            return {workFieldRuleId, message: [made.text, made.note].filter(Boolean).join(". ")}
        }
    )
const removeRule = workFieldRuleId => {
    for (const {roleOfEnumId, roleTypeId} of storedRows(FIELD_RULE + "Role", {workFieldRuleId})) write("delete#" + FIELD_RULE + "Role", {workFieldRuleId, roleOfEnumId, roleTypeId})
    write("delete#" + FIELD_RULE, {workFieldRuleId})
}
const deleteRule = ({workFieldRuleId}) => {
    const rule = one(FIELD_RULE, {workFieldRuleId})
    return changing(
        () => (rule ? ruleRefusal(rule.statusFlowId) : sharedRefusal()),
        () => {
            if (!rule) return refuse("There is no such rule")
            const text = ruleText(rule)
            removeRule(workFieldRuleId)
            return {message: L("Deleted: ${rule}", {rule: text})}
        }
    )
}
/* Whether new items start in a status of a flow of the projects' own. With none marked they start in any open one. */
const setFirst = ({statusFlowId, statusId, isFirst}) =>
    changing(
        () => flowRefusal(statusFlowId),
        () => {
            if (!one(WORK_FLOW, {statusFlowId})) return refuse("Other work follows the Default flow too, so it has no first statuses of its own")
            if (!rules.statusesOf(statusFlowId).includes(statusId) || DONE.includes(statusId))
                return refuse("${status} is not an open status of the flow", {status: statusName(statusId)})
            // every open one is a first status until one is marked: taking one off marks the others
            const first = rules.firstStatuses(statusFlowId).filter(id => id !== statusId)
            if (isFirst !== "Y" && !first.length) return refuse("A flow needs a status that new items start in")
            const wanted = isFirst === "Y" ? first.concat(statusId) : first
            for (const id of rules.statusesOf(statusFlowId))
                write("store#" + FIRST, {statusFlowId, statusId: id, isInitial: wanted.includes(id) ? "Y" : "N"})
            return {message: L(isFirst === "Y" ? "New items may start in ${status}" : "New items do not start in ${status}", {status: statusName(statusId)})}
        }
    )
// The fields of a status as they are typed; null, with an error, for what is not one.
function statusFields({statusId, description, sequenceNum, statusColor}) {
    if (statusColor && !Object.hasOwn(COLORS, statusColor)) return refuse("${statusColor} is not a status color", {statusColor}) && null
    const fields = {statusColor: statusColor || null}
    if (!blank(description) || !statusId) {
        const others = storedRows(STATUS, {statusTypeId: "WorkEffort"}).filter(status => status.statusId !== statusId)
        fields.description = named(
            description,
            others.map(status => status.description)
        )
        if (!fields.description) return null
    }
    if (!blank(sequenceNum)) {
        if (!/^\d{1,4}$/.test(String(sequenceNum).trim())) return refuse("The sequence is a whole number") && null
        fields.sequenceNum = Number(String(sequenceNum).trim())
    }
    return fields
}
/* Makes a work status, or changes the name, sequence and color of one (statusId). A new one is open: done work is told by Complete,
 * Closed and Cancelled everywhere. */
const storeStatus = p =>
    changing(sharedRefusal, () => {
        const {statusId} = p
        if (statusId && one(STATUS, {statusId})?.statusTypeId !== "WorkEffort") return refuse("${statusId} is not a work status", {statusId})
        const fields = statusFields(p)
        if (!fields) return {}
        if (statusId) write("update#" + STATUS, {statusId, ...fields})
        else write("create#" + STATUS, {statusTypeId: "WorkEffort", sequenceNum: 4, ...fields})
        return {message: L("${name} saved", {name: fields.description || statusName(statusId)})}
    })
/* Deletes a work status that no flow, no work and no history of work has. */
const deleteStatus = ({statusId}) =>
    changing(sharedRefusal, () => {
        const status = one(STATUS, {statusId})
        if (status?.statusTypeId !== "WorkEffort") return refuse("${statusId} is not a work status", {statusId})
        const words = {name: statusName(statusId)}
        if (isUsed(statusId)) return refuse("${name} is a status of a flow, of work or of its history: it stays", words)
        for (const row of storedRows(FIELD_RULE, {statusId})) removeRule(row.workFieldRuleId)
        for (const row of storedRows(FIRST, {statusId})) write("delete#" + FIRST, {statusFlowId: row.statusFlowId, statusId})
        write("delete#" + STATUS, {statusId})
        return {message: L("${name} deleted", words)}
    })

;({flowOptions, sharedRefusal, flowRefusal, page, move, createFlow, updateFlow, storeMove, ruleOptions, createRule, deleteRule, setFirst, storeStatus, deleteStatus})
