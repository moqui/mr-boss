// The code of a lost second factor's recovery (Admin/Users/UserDetail): made in the POST, and shown once by the page after its
// redirect (ShownOnce.js), to the administrator who asked for it.
function reveal(userId, factorRecoveryId) {
    const made = ec.service
        .sync()
        .name("mantle.party.IdentityServices.reveal#FactorRecoveryCode")
        .parameters({userId, factorRecoveryId})
        .call()
    if (ec.message.hasError()) return
    if (!made.applied) {
        ec.message.addMessage(made.reason, "warning")
        return
    }
    ec.resource.script("component://mr-boss/template/ShownOnce.js").keep("recoveryCodesShown", factorRecoveryId, {
        username: made.username,
        recoveryCode: made.recoveryCode,
        codeExpireDate: Number(made.codeExpireDate) || null
    })
}
;({reveal})
