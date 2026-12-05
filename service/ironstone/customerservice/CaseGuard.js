// The paths around a case (impl-customer-service P2, CX-REQUEST, F8, F64): Projects' triage, bulk and edit, Commons' status,
// edit and reassign, raise#Request and the client's cancel. On a support case (a CaseProfile) each is routed through
// Customer Service's rules: every status move through Mantle's transition#Case (resolve), an assignment and a priority
// through update#Case (assign, priority), any other change (a name, description, type or project) after checkChange (change),
// each for a user holding SUPPORT_CASE_EDIT on their own or an unassigned case, a service manager on any; refused for anyone
// else, naming the case (CASE_IN_CUSTOMER_SERVICE, CASE_NOT_YOURS). A due date is refused (CASE_DUE_DATE: SlaServices' from
// P4). A request that is not a case is left as it was. Mantle refuses the same on its other paths (update#Request's
// CASE_MANAGED, the RequestParty rule's CASE_IN_CUSTOMER_SERVICE).
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")

const isCase = requestId =>
    !!requestId &&
    ec.entity.find("mantle.request.support.CaseProfile").condition("requestId", requestId).disableAuthz().count() > 0
// Whether a request with these fields would be a case once made (raise#Request's due date).
const wouldBeCase = fields => !!lib.call("mantle.request.SupportCaseServices.get#CaseState", fields).wouldBeCase
const caseText = requestId => "Request " + requestId + " is a support case"

// A status move of a case (a resolve, cancel or reopen, or any other): through transition#Case (its workflow and the
// agent's own or an unassigned case), or refused; null for a request that is not a case.
function resolve(requestId, toStatusId, resolutionEnumId, reason) {
    if (!isCase(requestId)) return null
    if (!ec.user.hasPermission("SUPPORT_CASE_EDIT"))
        lib.denied("CASE_IN_CUSTOMER_SERVICE", caseText(requestId) + ": its status is changed in Customer Service")
    const out = ec.service
        .sync()
        .name("mantle.request.SupportCaseServices.transition#Case")
        .parameters({
            requestId,
            toStatusId,
            resolutionEnumId:
                toStatusId === "ReqCompleted" || toStatusId === "ReqCancelled"
                    ? resolutionEnumId || (toStatusId === "ReqCancelled" ? "RrRejected" : "RrCompleted")
                    : null,
            reason: reason || null
        })
        .call()
    if (ec.message.hasError()) return {message: null}
    return {message: "Case " + requestId + ": " + (out?.statusLabel || toStatusId)}
}
// A due date on a case is refused (SlaServices writes it, P4).
function refuseDue(requestId) {
    if (isCase(requestId)) lib.denied("CASE_DUE_DATE", caseText(requestId) + ": its due date comes from its service level")
}
// An assignment of a case (Projects' triage and edit, Commons' reassign): through update#Case, whose rules apply (an agent
// changes their own or an unassigned case, the assignee one of the queue's team), or refused without SUPPORT_CASE_EDIT;
// null for a request that is not a case. An empty partyId unassigns it.
function assign(requestId, partyId) {
    if (!isCase(requestId)) return null
    if (!ec.user.hasPermission("SUPPORT_CASE_EDIT"))
        lib.denied("CASE_IN_CUSTOMER_SERVICE", caseText(requestId) + ": it is assigned in Customer Service")
    ec.service
        .sync()
        .name("mantle.request.SupportCaseServices.update#Case")
        .parameters({requestId, assigneePartyId: partyId || ""})
        .call()
    if (ec.message.hasError()) return {message: null}
    return {message: partyId ? "Case " + requestId + " assigned" : "Case " + requestId + " unassigned"}
}
// A priority of a case: through update#Case (the agent's own or an unassigned case), or refused without SUPPORT_CASE_EDIT;
// null for a request that is not a case.
function priority(requestId, value) {
    if (!isCase(requestId)) return null
    if (!ec.user.hasPermission("SUPPORT_CASE_EDIT"))
        lib.denied("CASE_IN_CUSTOMER_SERVICE", caseText(requestId) + ": its priority is set in Customer Service")
    ec.service.sync().name("mantle.request.SupportCaseServices.update#Case").parameters({requestId, priority: value}).call()
    if (ec.message.hasError()) return {message: null}
    return {message: "Case " + requestId + ": priority " + value}
}
// Whether the user may change a case's other fields (its name, description, type or customer, in Projects' and Commons'
// edits): SUPPORT_CASE_EDIT and the agent's own or an unassigned case (SupportCases.js checkChange); refused naming the
// case (CASE_IN_CUSTOMER_SERVICE without the permission, CASE_NOT_YOURS for a colleague's). False for a request that is not
// a case.
function change(requestId) {
    if (!isCase(requestId)) return false
    if (!ec.user.hasPermission("SUPPORT_CASE_EDIT"))
        lib.denied("CASE_IN_CUSTOMER_SERVICE", caseText(requestId) + ": it is changed in Customer Service")
    ec.resource.script("component://mr-mantle/service/mantle/request/SupportCases.js").execute("checkChange", {requestId})
    return true
}
;({isCase, wouldBeCase, resolve, refuseDue, assign, priority, change})
