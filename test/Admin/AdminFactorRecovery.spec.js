// A lost second factor in Admin (mr-moqui docs/security/Factor-Recovery.md; OWASP ASVS v5.0.0-6.4.4): UserDetail's Recover
// second factor by the Retail identity operator, who says how they verified the person and is shown the code once, in each of
// the page's three modes; and an administrator's recovery, which waits for a second administrator. The rules are the
// framework's (its FactorRecovery spec), the scope Mantle's (party/StaffIdentity), the sign-in with the code
// test/proofs/V6Authentication's.
// Run: ./moq test mr-boss --spec Admin/AdminFactorRecovery
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {ids, users, system, page} = lib
// as the library's asUser, for a user of this spec's own password too
const asUser = (username, action, enabled = true, password = null) => {
    if (!password) return lib.asUser(username, action, enabled)
    login(username, password)
    ec.artifactExecution.enableAuthz()
    try {
        return action()
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}
// two instance administrators beside john.doe: one who lost a factor, one who approves
const LOST = "ADM_RECOVERY_LOST"
const APPROVER = "ADM_RECOVERY_APPROVER"
const FACTORS = {[ids.retailUserId]: "ADM_RECOVERY_RETAIL", [LOST]: "ADM_RECOVERY_ADMIN"}
const CODE = /\b\d{4} \d{4} \d{4} \d{4}\b/g
const make = (entityName, fields) => system(() => {
    const row = ec.entity.makeValue(entityName)
    row.setFields(fields, true, null, null)
    row.createOrUpdate()
})
const recoveries = userId => system(() => Array.from(ec.entity.find("moqui.security.FactorRecovery").condition({userId}).orderBy("-requestedDate").list()))
const clean = () => system(() => {
    ec.entity.find("moqui.security.FactorRecovery").condition("userId", "in", Object.keys(FACTORS)).deleteAll()
    ec.entity.find("moqui.security.UserAuthcFactor").condition("factorId", "in", Object.values(FACTORS)).deleteAll()
})
const proof = userId => ({userId, verifyMethodEnumId: "FvmVideoCall", verifyNote: "With their manager on the call"})
const post = (transition, parameters) => page("Users/UserDetail/" + transition, parameters, "html")
const codesIn = output => new Set(output.match(CODE) || [])

spec({
    setupSpec() {
        login("john.doe")
        clean()
        for (const userId of [LOST, APPROVER]) {
            const username = userId.toLowerCase().replace(/_/g, ".")
            make("moqui.security.UserAccount", {userId, username, userFullName: username, emailAddress: username + "@example.com",
                currentPassword: ec.user.hashPassword("Harbor-violet-8!"), passwordHashType: "argon2", passwordSalt: "", passwordBase64: "N",
                passwordSetDate: ec.user.nowTimestamp, disabled: "N"})
            make("moqui.security.UserGroupMember", {userGroupMemberId: userId, userGroupId: "ADMIN", userId, fromDate: 0})
        }
        for (const [userId, factorId] of Object.entries(FACTORS))
            make("moqui.security.UserAuthcFactor", {factorId, userId, factorTypeEnumId: "UafTotp", factorOption: ec.user.totpSecret(), fromDate: 0, needsValidation: "N"})
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        clean()
        system(() => ec.entity.find("moqui.security.UserGroupMember").condition("userId", "in", [LOST, APPROVER]).deleteAll())
        ec.artifactExecution.enableAuthz()
    }
})

feature("the operator says how they verified the person, and UserDetail shows the code once in the mode #mode", {
    where: [{mode: "qvt"}, {mode: "html"}, {mode: "tui"}],
    when({mode}) {
        system(() => ec.entity.find("moqui.security.FactorRecovery").condition("userId", ids.retailUserId).deleteAll())
        return asUser(users.identity, () => {
            post("recoverFactor", {userId: ids.retailUserId, verifyNote: "They wrote in the chat"})
            const unverified = recoveries(ids.retailUserId).length
            post("recoverFactor", proof(ids.retailUserId))
            const shown = page("Users/UserDetail", {userId: ids.retailUserId}, mode)
            return {unverified, shown, left: ec.web?.sessionAttributes?.get("recoveryCodesShown") ?? null}
        })
    },
    then({unverified, shown, left}) {
        unverified == 0
        shown.status == 200 && shown.errors.length == 0
        codesIn(shown.output).size == 1
        shown.output.includes("shown only now") && left == null
        shown.output.includes("With their manager on the call")
        const [row] = recoveries(ids.retailUserId)
        row.statusId == "FrecReady" && row.requestedByUserId != null
        const [code] = codesIn(shown.output)
        !JSON.stringify(row.getMap()).includes(code) && !JSON.stringify(row.getMap()).includes(code.replace(/ /g, ""))
        // the lost factor works until the new one does
        system(() => ec.entity.find("moqui.security.UserAuthcFactor").condition("factorId", FACTORS[ids.retailUserId]).one()).thruDate == null
    }
})

feature("an administrator's factor waits for a second administrator, who approves it in the page; then the first is shown the code", {
    when() {
        const out = {}
        const state = () => recoveries(LOST)[0]
        const shown = () => ec.web?.sessionAttributes?.get("recoveryCodesShown") ?? ""
        asUser(users.identity, () => post("recoverFactor", proof(LOST)))
        out.byOperator = recoveries(LOST).length
        post("recoverFactor", proof(LOST))
        const key = {userId: LOST, factorRecoveryId: state()?.factorRecoveryId}
        post("showRecoveryCode", key)
        out.unapproved = state()
        post("approveRecovery", key)
        out.byFirst = state()
        out.kept = shown()
        asUser("adm.recovery.approver", () => {
            post("approveRecovery", key)
            // who approved is not given the code
            post("showRecoveryCode", key)
        }, true, "Harbor-violet-8!")
        out.approved = state()
        post("showRecoveryCode", key)
        out.ready = state()
        out.code = shown()
        post("cancelRecovery", key)
        out.cancelled = state()
        // the code that nobody opened the page for
        ec.web?.sessionAttributes?.remove("recoveryCodesShown")
        return out
    },
    then({byOperator, unapproved, byFirst, kept, approved, ready, code, cancelled}) {
        // the operator holds none of an administrator's sealed access
        byOperator == 0
        unapproved.statusId == "FrecRequested" && !unapproved.approvedAccess
        byFirst.approvedDate == null && kept == ""
        approved.approvedByUserId == APPROVER && approved.approvedAccess.includes("ADMIN") && approved.statusId == "FrecRequested"
        ready.statusId == "FrecReady" && codesIn(code).size == 1
        cancelled.statusId == "FrecCancelled" && cancelled.codeHash == null
    }
})
