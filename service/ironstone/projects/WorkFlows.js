// The status flows of work items that Projects' settings make and change (Settings › Workflows; ProjectServices.xml), and those that a
// project may take. mr-mantle's WorkRules.js holds the items to them. The projects' own flows are those of WorkFlow; another app's (a
// production run's, a work order's) is changed in the Tools app's Status Flows alone, and Default, which other work follows too,
// by an administrator of Projects. Statuses and flows have no owner: every organization's projects use them, so only those who
// change what all share change them (sharedRefusal). CC0 plus patent grant.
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
const COLORS = ["grey-7", "primary", "warning", "positive", "negative", "info"]
const NAME_LENGTH = 60
const L = (text, parameters) => ec.resource.expand(ec.l10n.localize(text), "", parameters || {})
const rows = (entity, fields) => Array.from(find(entity, fields).useCache(false).list())
const refuse = (text, parameters) => {
    ec.message.addError(L(text, parameters))
    return {}
}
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
    if (one(WORK_FLOW, {statusFlowId}) && !rows(MOVE, {statusFlowId}).some(move => move.userPermissionId)) return null
    return L("Flow ${statusFlowId} is not one of the projects' own; an administrator changes it in Tools", {statusFlowId})
}
/* why the flow may not gain the move, or null: Default's moves are every work's, so one kept for a permission is not opened there */
function moveRefusal(statusFlowId, statusId, toStatusId) {
    if (statusFlowId !== "Default") return null
    const kept = rows(MOVE, {statusId, toStatusId}).map(move => move.userPermissionId)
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
    const onProject = rows("mantle.party.RoleGroupMember", {roleGroupEnumId: "RgpProject"})
        .map(row => row.roleTypeId)
        .filter(id => !OUTSIDE.includes(id) && !["Assignee", "DefaultAssignee"].includes(id))
    const options = [
        ...["Owner", "Assignee", "Reporter"].map(roleTypeId => ({roleOfEnumId: "WrrItem", roleTypeId})),
        ...onProject.map(roleTypeId => ({roleOfEnumId: "WrrProject", roleTypeId}))
    ].map(role => ({key: roleKey(role), text: roleText(role)}))
    return options.sort((left, right) => left.text.localeCompare(right.text))
}
const rolesOf = move => rows(MOVE_ROLE, {statusFlowId: move.statusFlowId, statusId: move.statusId, toStatusId: move.toStatusId})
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
function fieldText(fieldName) {
    if (fields.FIELDS[fieldName]) return L(fields.FIELDS[fieldName][0])
    const custom = fields.customField(fieldName)
    return custom && !custom.maySee ? L("A field that you may not see") : L(custom?.label || fieldName)
}
const meets = (left, right) => !left || !right || left === right
/* what a rule says, in a sentence: "In Review (Bug Fix), Estimate is required, but not for Owner of the item" */
function ruleText(rule) {
    const status = rule.statusId ? statusName(rule.statusId) : L("In every status")
    const type = rule.purposeEnumId ? " (" + L(one("moqui.basic.Enumeration", {enumId: rule.purposeEnumId})?.description || rule.purposeEnumId) + ")" : ""
    const roles = Array.from(fields.rolesLeftOut(rule), roleText).sort().join(", ")
    const words = {where: status + type, field: fieldText(rule.fieldName), roles}
    if (rule.ruleEnumId === fields.REQUIRED)
        return L(roles ? "${where}, ${field} is required, but not for ${roles}" : "${where}, ${field} is required", words)
    return L(roles ? "${where}, ${field} is read only, but not for ${roles}" : "${where}, ${field} is read only", words)
}
/* what keeps a rule of a flow from holding, or null */
function ruleNote(rule, others) {
    const custom = fields.FIELDS[rule.fieldName] ? null : fields.customField(rule.fieldName)
    if (!fields.FIELDS[rule.fieldName] && (!custom || custom.ended)) return L("The field has ended, so this rule does nothing")
    if (rule.statusId && !rules.statusesOf(rule.statusFlowId).includes(rule.statusId)) return L("The flow does not have this status, so this rule does nothing")
    if (rule.ruleEnumId !== fields.REQUIRED) return null
    if (rule.fieldName === "resolution" && rule.statusId && !DONE.includes(rule.statusId)) return L("An item that is open has no resolution, so this rule does nothing")
    const over = others.some(
        ({ruleEnumId, fieldName, statusId, purposeEnumId}) =>
            ruleEnumId === fields.READ_ONLY && fieldName === rule.fieldName && meets(statusId, rule.statusId) && meets(purposeEnumId, rule.purposeEnumId)
    )
    return over ? L("Another rule has this field read only: where both hold, it is read only and not required") : null
}
function ruleList(statusFlowId) {
    const all = rows(FIELD_RULE, {statusFlowId})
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
const isEnded = flow => !!flow.thruDate && Number(new Date(flow.thruDate)) <= Number(ec.user.nowTimestamp)
/* the flows that projects take or took, with how many projects and types of them have each */
function flowList() {
    const own = rows(WORK_FLOW, {})
    const count = (entity, fields) => Number(find(entity, fields).count())
    const projects = statusFlowId => count(EFFORT, {workEffortTypeEnumId: "WetProject", statusFlowId})
    return rules.choices(...own.map(flow => flow.statusFlowId)).map(flow => ({
        statusFlowId: flow.statusFlowId,
        description: flowName(flow),
        projectCount:
            projects(flow.statusFlowId) +
            (flow.statusFlowId === "Default" ? projects(null) : 0) +
            count("mantle.work.effort.WorkTypeFlow", {statusFlowId: flow.statusFlowId}),
        isOwn: flow.statusFlowId !== "Default",
        ended: own.some(row => row.statusFlowId === flow.statusFlowId && isEnded(row))
    }))
}
/* the page of a flow (get#Workflows) */
function page(statusFlowId) {
    const flows = flowList()
    const shown = flows.find(flow => flow.statusFlowId === statusFlowId) || flows.find(flow => flow.isOwn) || flows[0]
    const flowId = shown.statusFlowId
    const statuses = Array.from(find(STATUS, {statusTypeId: "WorkEffort"}).orderBy("sequenceNum").list())
    const place = new Map(statuses.map((status, index) => [status.statusId, index]))
    const moves = rows(MOVE, {statusFlowId: flowId})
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
    return {
        statusFlowId: flowId,
        flowName: shown.description,
        flowIsOwn: shown.isOwn,
        flowEnded: shown.ended,
        flowList: flows,
        transitionList: moves.map(move => ({
            statusFlowId: flowId,
            statusId: move.statusId,
            toStatusId: move.toStatusId,
            fromText: statusName(move.statusId),
            toText: statusName(move.toStatusId),
            transitionName: move.transitionName || "",
            whoText: whoText(rolesOf(move))
        })),
        statusList: statuses.map(status => ({
            statusId: status.statusId,
            description: status.description || status.statusId,
            sequenceNum: status.sequenceNum,
            statusColor: status.statusColor || "",
            colorShown: colors[status.statusId] || "grey-7",
            inFlow: inFlow.includes(status.statusId),
            isFirst: first.includes(status.statusId),
            isOpen: !DONE.includes(status.statusId),
            isUsed: isUsed(status.statusId)
        })),
        fieldRuleList: shown.isOwn ? ruleList(flowId) : [],
        stopText: stops.length ? L("No move leads out of: ${statuses}", {statuses: stops.map(statusName).join(", ")}) : null,
        canChangeStatuses: !sharedRefusal(),
        lockedText: flowRefusal(flowId)
    }
}
/* what the form of a move shows (get#FlowMove) */
function move(key) {
    return {
        lockedText: flowRefusal(key.statusFlowId),
        flowIsOwn: !!one(WORK_FLOW, {statusFlowId: key.statusFlowId}),
        transitionName: (key.statusId && one(MOVE, key)?.transitionName) || "",
        roles: key.statusId ? rolesOf(key).map(roleKey) : [],
        roleOptions: roleOptions(),
        statusOptions: Array.from(find(STATUS, {statusTypeId: "WorkEffort"}).orderBy("sequenceNum").list(), ({statusId}) => ({
            key: statusId,
            text: statusName(statusId)
        }))
    }
}
const isUsed = statusId =>
    rows(MOVE, {statusId}).length > 0 ||
    rows(MOVE, {toStatusId: statusId}).length > 0 ||
    Number(find(EFFORT, {statusId}).limit(1).count()) > 0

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
        rows(WORK_FLOW, {})
            .filter(flow => flow.statusFlowId !== statusFlowId)
            .map(flow => one(FLOW, {statusFlowId: flow.statusFlowId})?.description)
    )
/* Makes a flow of the projects' own with the moves, roles, rules of fields and first statuses of another (Default or one of theirs); no project takes
 * it until one chooses it. */
const createFlow = ({description, fromFlowId}) =>
    changing(sharedRefusal, () => {
        const from = fromFlowId || "Default"
        if (!rules.isChoice(from)) return refuse("${statusFlowId} is not a status flow that projects take", {statusFlowId: from})
        const name = named(description, otherFlows())
        if (!name) return {}
        const {statusFlowId} = write("create#" + FLOW, {statusTypeId: "WorkEffort", description: name})
        write("create#" + WORK_FLOW, {statusFlowId})
        const isWork = statusId => one(STATUS, {statusId})?.statusTypeId === "WorkEffort"
        const moves = rows(MOVE, {statusFlowId: from}).filter(
            move => !move.userPermissionId && isWork(move.statusId) && isWork(move.toStatusId)
        )
        for (const {statusId, toStatusId, transitionName, transitionSequence} of moves)
            write("create#" + MOVE, {statusFlowId, statusId, toStatusId, transitionName, transitionSequence})
        for (const {statusId, toStatusId, roleOfEnumId, roleTypeId} of rows(MOVE_ROLE, {statusFlowId: from}))
            write("create#" + MOVE_ROLE, {statusFlowId, statusId, toStatusId, roleOfEnumId, roleTypeId})
        for (const {workFieldRuleId: ofRule, statusId, purposeEnumId, fieldName, ruleEnumId} of rows(FIELD_RULE, {statusFlowId: from})) {
            const {workFieldRuleId} = write("create#" + FIELD_RULE, {statusFlowId, statusId, purposeEnumId, fieldName, ruleEnumId})
            for (const {roleOfEnumId, roleTypeId} of rows(FIELD_RULE + "Role", {workFieldRuleId: ofRule}))
                write("create#" + FIELD_RULE + "Role", {workFieldRuleId, roleOfEnumId, roleTypeId})
        }
        for (const {statusId, isInitial} of rows(FIRST, {statusFlowId: from}).filter(row => isWork(row.statusId)))
            write("create#" + FIRST, {statusFlowId, statusId, isInitial})
        return {statusFlowId, message: L("Flow ${name} made, with the moves of ${from}", {name, from: flowName({statusFlowId: from, ...flowRow(from)})})}
    })
const flowRow = statusFlowId => ({description: one(FLOW, {statusFlowId})?.description})
/* Renames a flow, or with ended Y or N ends it (projects that have it keep it, no other takes it) or offers it again. */
const updateFlow = ({statusFlowId, description, ended}) =>
    changing(
        () => flowRefusal(statusFlowId),
        () => {
            if (statusFlowId === "Default") return refuse("The Default flow keeps its name and is always offered")
            if (ended) {
                write("update#" + WORK_FLOW, {statusFlowId, thruDate: ended === "Y" ? ec.user.nowTimestamp : null})
                const name = flowName({statusFlowId, ...flowRow(statusFlowId)})
                return {message: L(ended === "Y" ? "${name} is offered no more; projects that have it keep it" : "${name} is offered again", {name})}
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
                clear()
                if (one(MOVE, key)) write("delete#" + MOVE, key)
                return {message: L("${from} to ${to} taken out", words)}
            }
            const wanted = roles == null ? null : chosenRoles(roles, "${roles} is not a role that a move is kept for")
            if (roles != null && !wanted) return {}
            if (wanted?.length && !one(WORK_FLOW, {statusFlowId}))
                return refuse("Other work follows the Default flow too, so its moves are kept for no role: make a flow for projects")
            const name = String(transitionName ?? "").trim() || one(MOVE, key)?.transitionName || to.description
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
            if (ruleEnumId === fields.REQUIRED && ["priority", "visibility"].includes(fieldName)) return refuse("${field} always has a value", {field: fieldText(fieldName)})
            if (statusId && !rules.statusesOf(statusFlowId).includes(statusId)) return refuse("${status} is not a status of the flow", {status: statusName(statusId)})
            if (purposeEnumId && !itemTypes().some(({key}) => key === purposeEnumId)) return refuse("${type} is not a type of work item", {type: purposeEnumId})
            const wanted = chosenRoles(roles, "${roles} is not a role that a rule leaves out")
            if (!wanted) return {}
            const isSame = other => ["statusId", "purposeEnumId", "fieldName", "ruleEnumId"].every(name => (other[name] || null) === rule[name])
            if (rows(FIELD_RULE, {statusFlowId}).some(isSame)) return refuse("There is such a rule: delete it first, to leave out other roles")
            const {workFieldRuleId} = write("create#" + FIELD_RULE, rule)
            for (const [roleOfEnumId, roleTypeId] of wanted.map(role => role.split("|")))
                write("create#" + FIELD_RULE + "Role", {workFieldRuleId, roleOfEnumId, roleTypeId})
            const made = ruleList(statusFlowId).find(row => row.workFieldRuleId === workFieldRuleId)
            return {workFieldRuleId, message: [made.text, made.note].filter(Boolean).join(". ")}
        }
    )
const removeRule = workFieldRuleId => {
    for (const {roleOfEnumId, roleTypeId} of rows(FIELD_RULE + "Role", {workFieldRuleId})) write("delete#" + FIELD_RULE + "Role", {workFieldRuleId, roleOfEnumId, roleTypeId})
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
    if (statusColor && !COLORS.includes(statusColor)) return refuse("${statusColor} is not a status color", {statusColor}) && null
    const fields = {statusColor: statusColor || null}
    if (!blank(description) || !statusId) {
        const others = rows(STATUS, {statusTypeId: "WorkEffort"}).filter(status => status.statusId !== statusId)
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
/* Deletes a work status that no flow and no work has. */
const deleteStatus = ({statusId}) =>
    changing(sharedRefusal, () => {
        const status = one(STATUS, {statusId})
        if (status?.statusTypeId !== "WorkEffort") return refuse("${statusId} is not a work status", {statusId})
        const words = {name: statusName(statusId)}
        if (isUsed(statusId)) return refuse("${name} is a status of a flow or of work: it stays", words)
        for (const row of rows(FIELD_RULE, {statusId})) removeRule(row.workFieldRuleId)
        for (const row of rows(FIRST, {statusId})) write("delete#" + FIRST, {statusFlowId: row.statusFlowId, statusId})
        write("delete#" + STATUS, {statusId})
        return {message: L("${name} deleted", words)}
    })

;({flowOptions, sharedRefusal, flowRefusal, page, move, createFlow, updateFlow, storeMove, ruleOptions, createRule, deleteRule, setFirst, storeStatus, deleteStatus})
