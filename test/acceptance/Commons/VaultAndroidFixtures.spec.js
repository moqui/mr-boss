// The user of mr-moqui's Android vault walk (scripts/android-vault.sh, plans/Mobile-Desktop-Exit-Checks.md V5 on the phone):
// vault.droid, in BOSS_USERS (Commons › Vault), with a password and eight single-use codes as a second factor, so each of the
// walk's sign-ins in the app is a strong one, which a personal vault key needs. The walk signs in more than once (after a
// sign-out, after a revocation), and each sign-in uses up a code, so the codes and the account are set again on every run;
// the walk makes the vault key, the shared-key vault and its item itself, in the app. Not demo data: no production load
// reaches it. The server half of the walk: moqui test ... mr-boss --acceptance --spec VaultAndroidFixtures --serve ...
const USERNAME = "vault.droid"
const PASSWORD = "Juniper-quartz-47!"
const CODES = ["70320001", "70320002", "70320003", "70320004", "70320005", "70320006", "70320007", "70320008"]

const one = (entity, fields) => ec.entity.find(entity).condition(fields).one()
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}

spec({
    setupSpec() {
        sys(() => {
            const existing = one("moqui.security.UserAccount", {username: USERNAME})
            const userId = existing != null ? existing.userId : call("org.moqui.impl.UserServices.create#UserAccount",
                {username: USERNAME, newPassword: PASSWORD, newPasswordVerify: PASSWORD, userFullName: "Vault Droid"}).userId
            const account = one("moqui.security.UserAccount", {userId})
            account.setFields({currentPassword: ec.user.hashPassword(PASSWORD), passwordHashType: "argon2", passwordSalt: "", passwordBase64: "N",
                requirePasswordChange: "N", disabled: "N", successiveFailedLogins: 0, disabledDateTime: null}, true, null, null)
            account.update()
            CODES.forEach((code, i) => {
                const factorId = "BOSS_VAULT_DROID_" + (i + 1)
                const factor = one("moqui.security.UserAuthcFactor", {factorId}) || ec.entity.makeValue("moqui.security.UserAuthcFactor")
                factor.setFields({factorId, userId, factorTypeEnumId: "UafSingleUse", factorOption: ec.user.singleUseCodeHash(code),
                    fromDate: ec.user.nowTimestamp, thruDate: null, needsValidation: "N"}, true, null, null)
                factor.createOrUpdate()
            })
            if (one("moqui.security.UserGroupMember", {userId, userGroupId: "BOSS_USERS"}) == null) {
                const member = ec.entity.makeValue("moqui.security.UserGroupMember")
                member.setFields({userId, userGroupId: "BOSS_USERS", fromDate: ec.user.nowTimestamp}, true, null, null)
                member.create()
            }
        })
    }
})

feature("the Android vault walk's user signs in with a password and a code, and may use Commons", {
    when() {
        return sys(() => {
            const account = one("moqui.security.UserAccount", {username: USERNAME})
            const factors = ec.entity.find("moqui.security.UserAuthcFactor").condition({userId: account.userId, factorTypeEnumId: "UafSingleUse"})
                .list().filter((factor) => factor.thruDate == null)
            const member = one("moqui.security.UserGroupMember", {userId: account.userId, userGroupId: "BOSS_USERS"})
            return {account, codes: factors.length, member}
        })
    },
    then({account, codes, member}) {
        account.disabled == "N"
        codes >= 8
        member != null
    }
})
