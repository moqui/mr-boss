// People's entry into Admin's lifecycle (ironstone.admin.LifecycleServices request#Provisioning and request#AccessEnd; design-admin
// §4.1 Provisioning from People, design-people §4; impl-people P7, owner contract, F15): the mr-boss tx-commit rules on People's
// hire#Employee and on an applied employment change (service/PeopleLifecycle.secas.xml), and HR's "Request access again" on
// Employee360, call these with the People change. The grant proposal is BOSS's: BOSS_USERS and BOSS_PEOPLE_SELF by default (the
// user's call, impl-people §4), and anything more only a registered bundle the caller may give (its delegable permission held,
// never a privileged one); Admin's delegation rules decide again when the identity operator sends the invitation. Mantle's
// mantle.party.IdentityServices request#Provisioning and request#AccessEnd record the operation, keyed by the change, and run its
// steps now for an identity operator or leave them waiting for one; the employment is the organization membership (F49), so no
// second relationship is made. A failure is noted on the change (PeopleServices.note#AccessRequestFailure) and logged by
// employment; it never undoes the hire or the change, and the request is made again by its key.
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const {text} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const defaultProposal = ["BOSS_USERS", "BOSS_PEOPLE_SELF"]
const refused = (reasonCode, reason) => ({applied: false, reasonCode, reason, operationId: null, statusId: null, retried: false})

// A Mantle request as the caller (with the caller's authorization, so an identity operator's scope applies), in its own
// transaction and error frame: its answer, or the failure as a refusal.
function request(service, parameters) {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(service).parameters(parameters).requireNewTransaction(true).call() || {}
        if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
        return out
    } catch (error) {
        const message = String(error.message || error)
        return refused(lib.reasonCode(error) || /\b([A-Z][A-Z0-9_]{3,}):/.exec(message)?.[1] || "REQUEST_FAILED", message)
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
// The failure kept on the change, in a transaction of its own (never the change's): logged when even that is refused.
function noteFailure(employmentChangeId, out) {
    ec.message.pushErrors()
    try {
        ec.service
            .sync()
            .name("mantle.humanres.PeopleServices.note#AccessRequestFailure")
            .parameters({employmentChangeId, failure: out.reason || out.reasonCode})
            .requireNewTransaction(true)
            .call()
    } catch (error) {
        ec.logger.error(
            "The access request of change " +
                employmentChangeId +
                " failed (" +
                out.reason +
                ") and was not noted: " +
                error.message
        )
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
const changeOf = employmentChangeId =>
    text(employmentChangeId)
        ? lib.one("mantle.humanres.employment.EmploymentChange", {employmentChangeId: text(employmentChangeId)})
        : null
// The proposal: the defaults, and each other bundle the caller may give (registered, enabled, its delegable permission held, not
// a privileged group; one that names no delegable permission only by an access manager, SEC-BOS-08); else refused by name.
function proposal(extra) {
    const ids = Array.from(
        new Set(
            defaultProposal.concat(
                Array.from(extra || [])
                    .map(text)
                    .filter(Boolean)
            )
        )
    )
    for (const groupId of ids) {
        if (defaultProposal.includes(groupId)) continue
        const bundle = lib.one("moqui.security.CapabilityBundle", {userGroupId: groupId})
        const group = lib.one("moqui.security.UserGroup", {userGroupId: groupId})
        if (!bundle || bundle.disabled === "Y" || !group)
            return {refusal: refused("GRANT_INVALID", groupId + " is not a registered bundle")}
        const privileged = groupId === "ADMIN" || Array.from(UserSecurityChecks.privilegedGroups()).includes(groupId)
        const delegable = bundle.delegablePermissionId
            ? ec.user.hasPermission(bundle.delegablePermissionId)
            : ec.artifactExecution.authzDisabled() || ec.user.hasPermission("ADMIN_ACCESS_MANAGE")
        if (privileged || !delegable)
            return {refusal: refused("GRANT_NOT_YOURS", (bundle.description || groupId) + " is not yours to give")}
    }
    return {ids}
}
// Whether the caller edits HR records of the hire's employer (PEOPLE_HR_EDIT in its People scope, SEC-BOS-08): the service is
// granted to every user, as People's tx-commit rule runs it as the HR editor who hired. A call with authorization disabled (a
// job, a data load) is trusted.
function hrEditorOf(change) {
    if (ec.artifactExecution.authzDisabled()) return true
    const scope = ec.resource.script("component://mr-mantle/service/mantle/humanres/People.js").scopeOf()
    return !!scope.capabilities?.hrEdit && Array.from(scope.organizationPartyIds || []).includes(change.organizationPartyId)
}
// request#Provisioning: a hire HR asked an account for.
function requestProvisioning(p) {
    const change = changeOf(p.employmentChangeId)
    if (!change || change.changeKindEnumId !== "EckHire") return refused("NOT_A_HIRE", ec.l10n.localize("Not a hire"))
    if (change.accessRequested !== "Y") return refused("NOT_REQUESTED", ec.l10n.localize("The hire asked for no account"))
    // as a hire not found, so a caller learns nothing of another employer's hires
    if (!hrEditorOf(change)) return refused("NOT_A_HIRE", ec.l10n.localize("Not a hire"))
    const proposed = proposal(p.bundleGroupIdList)
    if (proposed.refusal) {
        noteFailure(change.employmentChangeId, proposed.refusal)
        return proposed.refusal
    }
    const out = request("mantle.party.IdentityServices.request#Provisioning", {
        employmentChangeId: change.employmentChangeId,
        bundleGroupIdList: proposed.ids,
        operationKey: text(p.operationKey) || null,
        reason: text(p.reason) || "Hired"
    })
    if (out.applied === false) noteFailure(change.employmentChangeId, out)
    return out
}
// request#AccessEnd: a separation applied (any other change is no access end, answered quietly).
function requestAccessEnd(p) {
    const change = changeOf(p.employmentChangeId)
    if (!change || change.changeKindEnumId !== "EckSeparation") return refused("NOT_A_SEPARATION", ec.l10n.localize("Not a separation"))
    const out = request("mantle.party.IdentityServices.request#AccessEnd", {
        employmentChangeId: change.employmentChangeId,
        operationKey: text(p.operationKey) || null,
        reason: text(p.reason) || "Separated"
    })
    // a person with no account has no access to end: nothing to note
    if (out.applied === false && out.reasonCode !== "NO_ACCOUNT") noteFailure(change.employmentChangeId, out)
    return out
}

const operations = {requestProvisioning, requestAccessEnd}
;({
    execute: (op, parameters) => {
        if (!Object.hasOwn(operations, op)) throw new Error(ec.resource.expand("Unknown provisioning operation ${name}", "", {name: op}))
        return operations[op](parameters || {})
    },
    defaultProposal
})
