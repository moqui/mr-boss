// The users of the acceptance walk VaultPersonal (test/acceptance/client/Commons): vault.ana, vault.ben and vault.cal, each with a
// password and one single-use code as a second factor, so that a REST sign-in with the code is a strong one, which a personal vault
// key needs (mr-moqui plans/archive/Vault-Instances.md §9; made as mr-moqui's framework test/ClientFixtures.spec.js makes sec.vault.*). The
// code is consumed by each sign-in, so it and the account are set again on every run. vault.ben and vault.cal also hold
// VAULT_RECOVERY, a sealed permission, through BOSS_VAULT_RECOVERY_TEST (no one holds it by seed and an authorization-off call cannot grant a sealed
// permission, so the seal of it alone is lifted in this scratch server while the users are made), to split the walk's organization recovery key. Not demo data: no production load reaches them. Run with the
// acceptance client suite (./moq accept mr-boss).
const USERS = [
    ["vault.ana", "Juno-ridge-85!", "BOSS_VAULT_ANA", "70319001", false],
    ["vault.ben", "Koala-ridge-86!", "BOSS_VAULT_BEN", "70319002", true],
    ["vault.cal", "Larch-ridge-87!", "BOSS_VAULT_CAL", "70319003", true]
]
const RECOVERY_GROUP = "BOSS_VAULT_RECOVERY_TEST"
const SEALED = "user-facade/authz@sealed-permissions"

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
        const sealed = ec.factory.getConfValue(SEALED)
        withConf(SEALED, sealed.split(",").filter(id => id !== "VAULT_RECOVERY").join(","), () => sys(() => {
            if (one("moqui.security.UserGroup", {userGroupId: RECOVERY_GROUP}) == null) {
                const group = ec.entity.makeValue("moqui.security.UserGroup")
                group.setFields({userGroupId: RECOVERY_GROUP, description: "Vault walk: recovery holders"}, true, null, null)
                group.create()
            }
            if (one("moqui.security.UserGroupPermission", {userGroupId: RECOVERY_GROUP, userPermissionId: "VAULT_RECOVERY"}) == null) {
                const grant = ec.entity.makeValue("moqui.security.UserGroupPermission")
                grant.setFields({userGroupId: RECOVERY_GROUP, userPermissionId: "VAULT_RECOVERY", fromDate: ec.user.nowTimestamp}, true, null, null)
                grant.create()
            }
            for (const [username, password, factorId, code, holder] of USERS) {
                const existing = one("moqui.security.UserAccount", {username})
                const userId = existing != null ? existing.userId : call("org.moqui.impl.UserServices.create#UserAccount",
                    {username, newPassword: password, newPasswordVerify: password, userFullName: username}).userId
                const account = one("moqui.security.UserAccount", {userId})
                account.setFields({currentPassword: ec.user.hashPassword(password), passwordHashType: "argon2", passwordSalt: "", passwordBase64: "N",
                    requirePasswordChange: "N", disabled: "N", successiveFailedLogins: 0, disabledDateTime: null}, true, null, null)
                account.update()
                const factor = one("moqui.security.UserAuthcFactor", {factorId}) || ec.entity.makeValue("moqui.security.UserAuthcFactor")
                factor.setFields({factorId, userId, factorTypeEnumId: "UafSingleUse", factorOption: ec.user.singleUseCodeHash(code), fromDate: ec.user.nowTimestamp,
                    thruDate: null, needsValidation: "N"}, true, null, null)
                factor.createOrUpdate()
                if (holder && one("moqui.security.UserGroupMember", {userId, userGroupId: RECOVERY_GROUP}) == null) {
                    const member = ec.entity.makeValue("moqui.security.UserGroupMember")
                    member.setFields({userId, userGroupId: RECOVERY_GROUP, fromDate: ec.user.nowTimestamp}, true, null, null)
                    member.create()
                }
            }
        }))
        if (ec.factory.getConfValue(SEALED) !== sealed) throw new Error("The seal of VAULT_RECOVERY was not restored")
    }
})

feature("the vault walk's users sign in with a password and a code", {
    when() {
        const rows = sys(() => USERS.map(([username, , factorId]) => {
            const account = one("moqui.security.UserAccount", {username})
            return {account, factor: one("moqui.security.UserAuthcFactor", {factorId})}
        }))
        return {rows}
    },
    then({rows}) {
        rows.length == 3
        rows.every((row) => row.account != null && row.account.disabled == "N")
        rows.every((row) => row.factor != null && row.factor.thruDate == null && row.factor.userId == row.account.userId)
    }
})
