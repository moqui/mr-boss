// The lifecycle coordinator's participants, ironstone.admin.LifecycleServices (impl-admin P6; design-admin §4.1 Offboarding, §4
// UserDetail LifecycleActions and LifecycleDetail, §14 Lifecycle participant). Mantle's mantle.party.IdentityServices keeps an
// account's lifecycle operation and runs its steps (Lifecycle.js there); BOSS holds the registry of the owners whose resources a
// leaving user hands on (ironstone.admin.LifecycleParticipant, each row seeded by its owner) and reads it here:
// - findOwnedResources: what the user owns, from each participant's lookup, called as the caller so the owner's permission
//   applies, and the steps start#Lifecycle takes (a pause per participant that has one, a transfer per resource);
// - findLeaverResources: the same lookups for a separation in People, asked by the system (Mantle's read#LeaverResources, through
//   mantle@leaver-resources-service): each owner in the login of an identity operator of the employer who may hand its things on;
// - transferOwnedResource: a waiting step handed to a new owner, once its service is what the participant registered, through
//   Mantle's retry#LifecycleStep and so the owner's transfer service;
// - startOperation: a screen's request (UserDetail's LifecycleActions, Users' bulk disable) with the participants' steps;
// - findAssignments and transferAssignments: Projects' participant, over Projects' and Commons' own reassign services, which
//   decide who may reassign (an administrator without Projects' authority is refused there, and the step stays to be retried).
// Registrations are trusted component definitions: a row naming a missing service or permission, or a service without the
// owned-resource contract, is logged by name and left out, and the others still answer. Every call runs with authorization on,
// as the caller: Mantle's identity scope is the organization filters of the caller's grant (nothing with none, but for ADMIN).
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const identityLib = ec.resource.script("component://mr-mantle/service/mantle/party/Identity.js")
const notChanged = ec.resource.script("component://mr-boss/service/ironstone/shared/NotChanged.js")
const {find, one, rows, denied} = lib
const access = lib.access
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const S = "mantle.party.IdentityServices."
const contracts = {
    lookup: [["userId"], ["resourceList"]],
    transfer: [["fromUserId", "toUserId"], ["transferred"]],
    pause: [["userId"], ["pausedCount"]]
}
const {text, refusal: refused} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
// the area an identity operator does a lifecycle's work in, whose grant opens the owners' services, and the app's root above it, where
// ADMIN's grant is
const USERS_AREA = "component://mr-boss/screen/Admin/Users.xml"
const ADMIN_ROOT = "component://mr-boss/screen/Admin.xml"
const FINDS_ASSIGNMENTS = "ironstone.admin.LifecycleServices.find#Assignments"
// the access each permission this file asks for gives, in words: a refusal never names the permission's id
const permissionWords = {
    ADMIN_IDENTITY_VIEW: "Needs access to view identities, which an administrator can grant.",
    ADMIN_IDENTITY_MANAGE: "Needs identity management access, which an administrator can grant."
}
function requirePermission(permission) {
    if (!ec.user.userId) denied("SIGN_IN", ec.l10n.localize("Sign in to administer identities"))
    if (!access.has(permission))
        denied(
            "PERMISSION_DENIED",
            ec.l10n.localize(permissionWords[permission] || "Needs administration access, which an administrator can grant.")
        )
}
function carriesContract(service, kind) {
    const definition = service ? ec.service.getServiceDefinition(service) : null
    if (!definition) return false
    const [ins, outs] = contracts[kind]
    const inNames = Array.from(definition.inParameterNames || [])
    return (
        ins.every(name => inNames.includes(name)) && outs.every(name => Object.hasOwn(definition.outParameterInfoMap || {}, name))
    )
}
// The enabled registrations whose services exist and carry the contract, each invalid one logged by name and left out.
function participants() {
    const valid = []
    for (const row of rows("ironstone.admin.LifecycleParticipant", {})) {
        if (row.disabled === "Y") continue
        try {
            const problem = !carriesContract(row.lookupService, "lookup")
                ? "a lookup service without the owned-resource contract " + row.lookupService
                : row.transferService && !carriesContract(row.transferService, "transfer")
                  ? "a transfer service without the owned-resource contract " + row.transferService
                  : row.transferService && !row.resourceParameter
                    ? "no resource parameter"
                    : row.pauseService && !carriesContract(row.pauseService, "pause")
                      ? "a pause service without the owned-resource contract " + row.pauseService
                      : row.requiredPermission &&
                          !one("moqui.security.UserPermission", {userPermissionId: row.requiredPermission})
                        ? "a missing permission " + row.requiredPermission
                        : null
            if (problem) {
                ec.logger.error("Lifecycle participant " + row.participantKey + " names " + problem)
                continue
            }
            // as the services answer it: the row's ownerAppCode and resourceKindCode (Data-Model-Review #31) by their former names
            valid.push(Object.assign({}, lib.map(row), {ownerApp: row.ownerAppCode ?? null, resourceKind: row.resourceKindCode ?? null}))
        } catch (error) {
            ec.logger.error("Lifecycle participant " + row.participantKey + " was not read: " + error.message)
        }
    }
    return valid.sort(
        (a, b) => (a.sequenceNum ?? 999) - (b.sequenceNum ?? 999) || String(a.participantKey).localeCompare(b.participantKey)
    )
}
// An owner's service as the caller, in its own transaction and error frame: its own checks apply, and its failure is an error
// the caller names, not a rollback of the page.
function ownerCall(serviceName, parameters) {
    ec.message.pushErrors()
    try {
        const result = ec.service.sync().name(serviceName).parameters(parameters).requireNewTransaction(true).call() || {}
        if (ec.message.hasError()) throw Object.assign(new Error(ec.message.getErrorsString()), ec.message.errorMark())
        return result
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// What the owner answers of userId's, as the caller; an error of the lookup is thrown.
const lookedUp = (row, userId) =>
    Array.from(ownerCall(row.lookupService, {userId}).resourceList || [])
        .filter(resource => resource && text(resource.resourceId))
        .map(resource => ({
            resourceId: text(resource.resourceId),
            resourceName: text(resource.resourceName) || text(resource.resourceId),
            resourceKind: text(resource.resourceKind) || row.resourceKind || "",
            transferable: resource.transferable !== false && !!row.transferService,
            // not by this caller: whoever of the owner's own staff may moves it
            movedByStaff: resource.movedByStaff === true && !!row.transferService,
            // of the person, not of the account
            ofPerson: resource.ofPerson === true,
            organizationPartyId: text(resource.organizationPartyId) || null,
            note: text(resource.note)
        }))
// The steps start#Lifecycle and read#LeaverResources take for an owner: its pause, and a transfer for each thing that may move, by the
// caller, or for a separation, which nobody reviews, by the owner's staff too.
const pauseStep = row => ({
    providerKey: row.participantKey,
    ownerApp: row.ownerApp,
    title: (row.title || row.participantKey) + " paused",
    action: "pause",
    actionService: row.pauseService,
    requiredPermission: row.requiredPermission || null
})
const transferSteps = (row, resourceList, byStaffToo = false) =>
    resourceList
        .filter(resource => resource.transferable || (byStaffToo && resource.movedByStaff))
        .map(resource => ({
            providerKey: row.participantKey,
            ownerApp: row.ownerApp,
            title: row.title || row.participantKey,
            action: "transfer",
            actionService: row.transferService,
            resourceParameter: row.resourceParameter,
            resourceKind: resource.resourceKind,
            resourceId: resource.resourceId,
            resourceName: resource.resourceName,
            organizationPartyId: resource.organizationPartyId,
            ofPerson: resource.ofPerson,
            requiredPermission: row.requiredPermission || null
        }))

// ===== find#OwnedResources =====
// kind disable: of a person who has another account that is open, what is the person's stays with them and is only counted (keptCount)
function findOwnedResources(p) {
    requirePermission("ADMIN_IDENTITY_VIEW")
    // the identity as the caller may administer it (refused alike when out of scope)
    const found = identityLib.identity(p.userId)
    const userId = found.account.userId
    const keeps =
        text(p.kind) === "disable" &&
        ec.resource.script("component://mr-mantle/service/mantle/party/Lifecycle.js").worksOnWithAnother(found.account)
    let keptCount = 0
    const participantList = []
    const participantSteps = []
    for (const row of participants()) {
        const entry = {
            participantKey: row.participantKey,
            ownerApp: row.ownerApp || "",
            title: row.title || row.participantKey,
            resourceKind: row.resourceKind || "",
            pauses: !!row.pauseService,
            resourceList: [],
            state: "ready",
            reason: ""
        }
        participantList.push(entry)
        if (row.requiredPermission && !access.has(row.requiredPermission)) {
            Object.assign(entry, {state: "unavailable", reason: row.requiredPermission + " is needed to read and move these"})
            continue
        }
        try {
            const owned = lookedUp(row, userId)
            entry.resourceList = owned.filter(resource => !(keeps && resource.ofPerson))
            keptCount += owned.length - entry.resourceList.length
        } catch (error) {
            ec.logger.error("Lifecycle participant " + row.participantKey + " lookup of " + userId + " failed: " + error.message)
            Object.assign(entry, {state: "failed", reason: ec.l10n.localize("Its owner could not answer")})
            continue
        }
        if (row.pauseService) participantSteps.push(pauseStep(row))
        participantSteps.push(...transferSteps(row, entry.resourceList))
    }
    const resourceCount = participantList.reduce((count, entry) => count + entry.resourceList.length, 0)
    const unansweredList = participantList
        .filter(entry => entry.state !== "ready")
        .map(({participantKey, title}) => ({participantKey, title}))
    return {participantList, participantSteps, unansweredList, resourceCount, keptCount}
}

// ===== find#LeaverResources =====
// What userId owns, for the steps of a separation, a fixed term's end or a hand-over. The owners answer the user or a holder of their
// permission, never nobody, so the system asks in the login of one of askUserIds (the organization's identity operators, then ADMIN's
// members): each owner the first of them who holds its permission, and the next when that one gets no answer, as an operator who does
// not administer whom the leaver works for gets none of the assignments. They answer for every organization of theirs, whichever they
// have chosen to work in. Only the lookups run there: nothing is written or told, and the log says it was the system that asked.
// Refused for a user.
function findLeaverResources(p) {
    if (ec.user.userId || !ec.artifactExecution.authzDisabled())
        denied("SYSTEM_ONLY", ec.l10n.localize("What a leaver owns is looked up by the system"))
    const userId = text(p.userId)
    const answers = new Map()
    let open = participants()
    for (const askUserId of Array.from(p.askUserIds || [])
        .map(text)
        .filter(Boolean)) {
        const theirs = open.filter(
            row => !row.requiredPermission || access.heldBy([askUserId], [row.requiredPermission]).length > 0
        )
        if (!theirs.length) continue
        try {
            lib.inLogin(
                askUserId,
                () => {
                    // of every organization of theirs: the one they have chosen to work in would leave out things without a word
                    ec.user.context.queuedActiveOrgId = ""
                    inUsersArea(() => theirs.forEach(row => answer(row, askUserId)))
                },
                () => null
            )
        } catch (error) {
            ec.logger.info("User " + askUserId + " was not asked what " + userId + " owns: " + error.message)
            ec.message.clearErrors()
        }
        const asked = theirs.filter(row => answers.has(row.participantKey)).map(row => row.participantKey)
        if (asked.length)
            ec.logger.info(
                "What " +
                    userId +
                    " owns was looked up by the system in the login of " +
                    askUserId +
                    ", for a leaver: " +
                    asked.join(", ")
            )
        open = open.filter(row => !answers.has(row.participantKey))
        if (!open.length) break
    }
    const answered = Array.from(answers.values()).filter(({resourceList}) => resourceList.length)
    return {
        participantSteps: answered.flatMap(({row, resourceList}) =>
            (row.pauseService ? [pauseStep(row)] : []).concat(transferSteps(row, resourceList, true))
        ),
        answeredList: Array.from(answers.values()).map(({row, resourceList}) => ({
            participantKey: row.participantKey,
            resourceIdList: resourceList.map(resource => resource.resourceId)
        })),
        unansweredList: open.map(row => ({participantKey: row.participantKey, title: row.title || row.participantKey})),
        // whose operators hand on what the one asked may not
        otherOrganizationIdList: Array.from(
            new Set(
                answered.flatMap(({resourceList}) =>
                    resourceList
                        .filter(resource => !resource.transferable && !resource.movedByStaff)
                        .map(resource => resource.organizationPartyId)
                        .filter(Boolean)
                )
            )
        )
    }
    function answer(row, askUserId) {
        try {
            // an operator who does not administer whom the leaver works for reads no assignments: one line, not a service's failure
            const refusal = row.lookupService === FINDS_ASSIGNMENTS ? assignmentsRefusal(userId) : null
            if (refusal) {
                ec.logger.info(row.participantKey + " of " + userId + " not asked as " + askUserId + ": " + refusal)
                return
            }
            answers.set(row.participantKey, {row, resourceList: lookedUp(row, userId)})
        } catch (error) {
            ec.logger.warn(
                "Lifecycle participant " +
                    row.participantKey +
                    " lookup of " +
                    userId +
                    " as " +
                    askUserId +
                    " failed: " +
                    error.message
            )
        }
    }
}

// As on a page of Admin › Users, which the grant of the area opens or that of the app's root above it
function inUsersArea(body) {
    const inArea = () => ec.artifactExecution.runAsUser(USERS_AREA, body)
    return ec.artifactExecution.isPermittedOwn(ADMIN_ROOT, "AT_XML_SCREEN", "AUTHZA_ALL")
        ? ec.artifactExecution.runAsUser(ADMIN_ROOT, inArea)
        : inArea()
}

// ===== transfer#OwnedResource =====
function transferOwnedResource(p) {
    requirePermission("ADMIN_IDENTITY_MANAGE")
    // the operation as the caller may read it (Mantle's scope), then its stored step
    const read = ec.service
        .sync()
        .name(S + "get#Lifecycle")
        .parameters({operationId: text(p.operationId)})
        .call()
    if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
    const step = one("mantle.party.UserLifecycleOperationStep", {userLifecycleOperationId: text(p.operationId), stepSeqId: text(p.stepSeqId)})
    if (!read?.operation || !step) denied("RECORD_UNAVAILABLE", ec.l10n.localize("The step is not available"))
    if (step.stepKind !== "transfer") return refused("NOT_A_TRANSFER", ec.l10n.localize("This step does not move a resource"))
    const registered = participants().find(row => row.participantKey === step.providerKey)
    if (
        !registered ||
        registered.transferService !== step.actionService ||
        registered.resourceParameter !== step.resourceParameter
    )
        return refused("NOT_REGISTERED", ec.l10n.localize("This step's owner is no longer registered to move it; ask its owner"))
    if (registered.requiredPermission && !access.has(registered.requiredPermission))
        // in words: the owning app's access to what the step moves, never the permission's id
        return refused(
            "PERMISSION_DENIED",
            ec.resource.expand(
                ec.l10n.localize("Moving this needs ${app} access to ${what}, which an administrator can grant."),
                "",
                {
                    app: registered.ownerApp || ec.l10n.localize("its app's"),
                    what: String(registered.title || ec.l10n.localize("these records")).toLowerCase()
                }
            )
        )
    // the new owner: a staff identity in the caller's scope (Mantle's retry checks it again) that can sign in
    const toUserId = text(p.toUserId)
    const candidate = identityLib.identity(toUserId)
    const account = candidate.account
    const closed =
        (account.disabled === "Y" && !account.disabledDateTime) ||
        (account.terminateDate != null && Number(String(account.terminateDate)) <= Number(String(ec.user.nowTimestamp)))
    if (closed)
        return refused("OWNER_INELIGIBLE", ec.resource.expand("${name} cannot sign in: choose another owner", "", {name: account.userFullName || account.username}))
    const out = ec.service
        .sync()
        .name(S + "retry#LifecycleStep")
        .parameters({operationId: step.userLifecycleOperationId, stepSeqId: step.stepSeqId, toUserId, reason: text(p.reason) || null})
        .call()
    if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
    return {applied: !!out.applied, reasonCode: out.reasonCode || null, reason: out.reason || null, statusId: out.statusId}
}

// ===== startOperation (screens) =====
// A lifecycle request as a screen makes it: for a disable, or a removal (which Mantle records participant steps for only when it
// leaves no organization), the participants' steps first; then Mantle's start#Lifecycle, as the caller. Each refusal is a reason;
// an error stays a message for the screen to answer with, not thrown, so that one for want of a recent sign-in keeps the header
// by which the form asks who the user is and sends again (docs/security/Recent-Auth.md).
function startOperation(p) {
    const kind = text(p.kind)
    let participantSteps = []
    let unansweredList = []
    if (kind === "disable" || kind === "removeOrganization")
        ({participantSteps, unansweredList} = findOwnedResources({userId: p.userId, kind}))
    const out =
        ec.service
            .sync()
            .name(S + "start#Lifecycle")
            .parameters({
                userId: text(p.userId),
                kind,
                organizationPartyId: text(p.organizationPartyId) || null,
                effectiveDate: p.effectiveDate || null,
                reason: text(p.reason) || null,
                expectedRevision: text(p.expectedRevision) || null,
                operationKey: text(p.operationKey) || null,
                participantSteps,
                unansweredList
            })
            .call() || {}
    return out
}
// Users' bulk disable: one operation per identity, each checked on its own in its own transaction; the refused ones named. Each
// needs the operator's own recent sign-in, asked once for all.
function bulkDisable(p) {
    const ids = (Array.isArray(p.userIds) ? p.userIds : String(p.userIds || "").split(",")).map(text).filter(Boolean)
    if (!ids.length) throw new Error(ec.l10n.localize("Select one or more users first"))
    let doneCount = 0
    const failures = []
    const signedIn = ec.service.sync().name("org.moqui.sso.RecentAuthServices.require#RecentAuth").call()?.recent
    if (!signedIn) return {doneCount, failedCount: 0, failures}
    for (const userId of ids) {
        ec.message.pushErrors()
        let reason = null
        try {
            const out = startOperation({userId, kind: "disable", reason: p.reason})
            reason = notChanged.why("Disable of user " + userId)
            if (!reason && !out.applied) reason = out.reason || out.reasonCode
        } catch (error) {
            reason = notChanged.why("Disable of user " + userId, error)
        } finally {
            ec.message.clearErrors()
            ec.message.popErrors()
        }
        if (reason) {
            const account = one("moqui.security.UserAccount", {userId})
            failures.push((account?.userFullName || account?.username || userId) + ": " + reason)
        } else doneCount++
    }
    return {doneCount, failedCount: failures.length, failures}
}

// ===== Projects' assignments =====
const assignmentNames = {tasks: "Open tasks", workItems: "Open project work items", requests: "Open requests"}
const openTask = row => !["WeComplete", "WeClosed", "WeCancelled"].includes(row.statusId)
const MOVES_ASSIGNMENTS = "ironstone.admin.LifecycleServices.transfer#Assignments"
// The caller's own assignments, or with the permission another identity's in the caller's scope, or of one who left it: to read while
// their separation or disable is looked at, to move the kind while a step of it waits for that (Mantle's leaverPartyId).
function assignmentParty(userId, permission, moving = null) {
    if (!ec.user.userId) denied("SIGN_IN", ec.l10n.localize("Sign in to see assignments"))
    if (text(userId) === ec.user.userId) return ec.user.userAccount?.partyId || null
    requirePermission(permission)
    // one who has left the caller's organization is no identity in scope any more, and their work is still to be handed on
    const left = ec.resource.script("component://mr-mantle/service/mantle/party/Lifecycle.js").leaverPartyId(userId, moving)
    return left || identityLib.identity(userId).account.partyId || null
}
// Why the caller may not read userId's assignments, null when they may
function assignmentsRefusal(userId) {
    try {
        assignmentParty(userId, "ADMIN_IDENTITY_VIEW")
        return null
    } catch (error) {
        if (!error.moquiRefusal) throw error
        return error.message
    }
}
// The open assignments of partyId by kind: work effort ids (tasks, project work items) and request ids.
function openAssignments(partyId) {
    const found = {tasks: [], workItems: [], requests: []}
    if (!partyId) return found
    const factory = ec.entity.conditionFactory
    const assigned = Array.from(
        find("mantle.work.effort.WorkEffortParty")
            .condition({partyId, roleTypeId: "Assignee"})
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .condition(factory.makeCondition("statusId", "not-in", ["WeptDeclined", "WeptUnassigned"], true))
            .list()
    ).map(row => row.workEffortId)
    // managed work (a maintenance work order and its steps) is Maintenance's participant's: the generic services this one
    // reassigns through refuse it (impl-maintenance P3, F56)
    const managed = new Set(
        assigned.length
            ? ec.resource
                  .script("component://mr-mantle/service/mantle/work/WorkProcesses.js")
                  .managedIds(Array.from(new Set(assigned)))
            : []
    )
    if (assigned.length)
        for (const task of Array.from(
            find("mantle.work.effort.WorkEffort")
                .condition("workEffortId", "in", Array.from(new Set(assigned)))
                .condition("workEffortTypeEnumId", "WetTask")
                // not their household's tasks and chores
                .condition(households.conditionOf(households.here()))
                .list()
        ))
            if (openTask(task) && !managed.has(task.workEffortId))
                (task.rootWorkEffortId ? found.workItems : found.tasks).push(task.workEffortId)
    const requestIds = Array.from(
        find("mantle.request.RequestParty")
            .condition({partyId, roleTypeId: "Assignee"})
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .list()
    ).map(row => row.requestId)
    if (requestIds.length)
        // a confidential case is People's: its handlers are changed on the case (assign#PeopleCaseHandler), never counted or
        // moved here (impl-people P21)
        for (const request of Array.from(
            find("mantle.request.Request")
                .condition("requestId", "in", Array.from(new Set(requestIds)))
                .list()
        ))
            if (!["ReqCompleted", "ReqCancelled"].includes(request.statusId) && request.requestTypeEnumId !== "RqtHrCase")
                found.requests.push(request.requestId)
    return found
}
function findAssignments(p) {
    const partyId = assignmentParty(p.userId, "ADMIN_IDENTITY_VIEW")
    const found = openAssignments(partyId)
    return {
        resourceList: Object.keys(assignmentNames)
            .filter(kind => found[kind].length)
            .map(kind => ({
                resourceId: kind,
                resourceName: ec.l10n.localize(assignmentNames[kind]) + " (" + found[kind].length + ")",
                resourceKind: "assignment",
                transferable: true,
                ofPerson: true,
                note: ec.resource.expand("${count} open", "", {count: found[kind].length})
            }))
    }
}
function transferAssignments(p) {
    const kind = text(p.assignmentKind)
    if (!assignmentNames[kind]) throw new Error(ec.resource.expand("Unknown assignment kind ${name}", "", {name: kind}))
    const fromPartyId = assignmentParty(p.fromUserId, "ADMIN_IDENTITY_MANAGE", {
        actionService: MOVES_ASSIGNMENTS,
        resourceId: kind
    })
    const to = one("moqui.security.UserAccount", {userId: text(p.toUserId)})
    if (!to?.partyId) throw new Error(ec.resource.expand("User ${id} has no party to assign work to", "", {id: text(p.toUserId)}))
    const ids = openAssignments(fromPartyId)[kind]
    const failures = []
    // others who are on a work item stay on it; fifty at a time, as a change of many has a limit of time
    if (kind === "workItems")
        for (let first = 0; first < ids.length; first += 50) {
            const out = ownerCall("ironstone.projects.WorkItemServices.bulk#WorkItems", {
                workEffortIds: ids.slice(first, first + 50),
                addAssignees: to.partyId,
                removeAssignees: fromPartyId
            })
            for (const failure of Array.from(out.failures || [])) failures.push(failure.reason)
        }
    else
        for (const id of ids) {
            try {
                if (kind === "tasks")
                    ownerCall("ironstone.commons.TaskServices.reassign#Task", {
                        app: "commons",
                        workEffortId: id,
                        assignToPartyId: to.partyId
                    })
                else ownerCall("ironstone.commons.RequestServices.reassign#Request", {requestId: id, assignToPartyId: to.partyId})
            } catch (error) {
                failures.push(notChanged.why("Reassign of " + kind + " " + id, error))
            }
        }
    if (failures.length)
        // each owner decides for the caller: a task or request they are not on, or a project they may not edit, is others' to reassign
        throw new Error(
            failures.length +
                " of " +
                ids.length +
                " " +
                assignmentNames[kind].toLowerCase() +
                " not reassigned: " +
                failures[0] +
                ". Someone who may edit it, or an administrator, can reassign it."
        )
    ec.logger.info(
        ids.length + " " + kind + " of " + text(p.fromUserId) + " reassigned to " + text(p.toUserId) + " by " + ec.user.username
    )
    return {transferred: true}
}

const operations = {findOwnedResources, findLeaverResources, transferOwnedResource, findAssignments, transferAssignments}
;({
    startOperation,
    bulkDisable,
    execute: (op, parameters) => {
        if (!Object.hasOwn(operations, op)) throw new Error(ec.resource.expand("Unknown lifecycle operation ${name}", "", {name: op}))
        return operations[op](parameters)
    }
})
