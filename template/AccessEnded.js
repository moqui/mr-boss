// What a page says of the kinds of access that the framework's revoke#AccountAccess or revoke#OwnAccess ended: Revoke all
// access (Admin/Users/UserDetail) and Sign out everywhere (Commons/Settings/Account). Each kind ends on its own, so one of
// them may be left.
const kindNames = {
    sessions: ec.l10n.localize("Sessions"), loginKeys: ec.l10n.localize("Access tokens and device keys"),
    appPasswords: ec.l10n.localize("App passwords"), sshKeys: ec.l10n.localize("SSH keys"), sipDevices: ec.l10n.localize("Phones"),
    meshRadios: ec.l10n.localize("Mesh radios"), fastTokens: ec.l10n.localize("Chat app sign-ins"),
    deviceCredentials: ec.l10n.localize("Shared devices"), passDelegations: ec.l10n.localize("PASS sign-ins"),
    ingestKeys: ec.l10n.localize("Monitoring ingest keys"), shareLinks: ec.l10n.localize("File and invite links"),
    callLinks: ec.l10n.localize("Call links"), issuedAccess: ec.l10n.localize("Mailed passwords, codes and invitations"),
    factorRecoveries: ec.l10n.localize("Second factor recoveries"), agents: ec.l10n.localize("Agent triggers and runs")
}
// one credential's kind goes by the name of all of its kind
const kindName = (kind) => kindNames[kind] || kindNames[kind + "s"] ||
    (["accessToken", "deviceKey"].includes(kind) ? kindNames.loginKeys : kind)

// The kinds that ended with how many of each; "" when none was in effect
const endedText = (revokedCounts) =>
    Object.entries(revokedCounts || {}).filter(([, count]) => Number(count) > 0).map(([kind, count]) => kindName(kind) + " " + count).join(", ")

// Warns of the kinds that did not end and says what to do. True when there are any: the page then says nothing of success.
function warnOfFailed(failedKinds) {
    const kinds = Array.from(failedKinds || []).map(kindName)
    if (!kinds.length) return false
    ec.message.addMessage(ec.resource.expand("Some access could not be revoked: ${kinds}", "", { kinds: kinds.join(", ") }) + ". " +
        ec.l10n.localize("Try again to end it too."), "warning")
    return true
}
;({ endedText, warnOfFailed })
