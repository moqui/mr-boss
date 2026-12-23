// BOSS's record panels on Marble's record screens (mr-marble plan/MR-Upgrade.md D4; mr-marble plan/impl-r3-reports.md): when
// both components are installed, screen-extend/mr-marble/ mounts screen/marble/Chatter.xml and RecordFiles.xml (Shared/'s panels) under Marble's
// root and adds them to Marble's lead record screens in a closed box. Marble does not depend on BOSS: without mr-boss none of
// this is loaded, and Marble's own notes and attachments are all there is.
//
// Who gets them: a user whose own grants open Commons (BOSS_USERS, BOSS_COMMONS_ADMIN, ADMIN; never a project client, whom
// Commons refuses), who reaches the same panels in Commons under the same filters. A Marble user with no BOSS group is not
// offered them, and a direct request for them under Marble is refused with a plain word: Marble's root grant (MarbleErpFull's
// inheritable ALWAYS) would otherwise open BOSS's chatter, messaging and files to a user given Marble alone, as the Insights
// root's would (Insights P12). What each panel shows is decided per record by Mantle's get#RecordLinkInfo under the user's
// filters (ironstone.shared.ChatterServices.get#RecordInfo): a record of another organization shows nothing.
// CC0 plus patent grant.

// The user's own grant of Commons' root: an inherited grant of the screen asking (Marble's root) does not count
// hemp: mr-boss:outline/RecordParts
function opens() {
    return (
        !!ec.user.userId &&
        ec.artifactExecution.isPermittedOwn("component://mr-boss/screen/Commons.xml", "AT_XML_SCREEN", "view") === true
    )
}
// Whether a Marble record screen shows the panels: in the browser client (the panels are its components; the terminal and
// plain HTML draw nothing of them), not in a peek (compact), and to a user they open for
function offered(compact, renderMode) {
    return !compact && ["qvt", "vuet", "qvue", "vue"].includes(String(renderMode || "")) && opens()
}
// Each panel screen Marble mounts (screen/marble/) asks this in its always-actions, before any request under it (its
// transitions and its terminal subscreen) is served, whatever name it or Marble's root is mounted under
function guard() {
    if (!opens())
        throw Object.assign(
            new Error(
                ec.l10n.localize("RECORD_PANEL_UNAVAILABLE: Notes and files are kept in Commons, which is not available to you")
            ),
            ec.message.errorMark("unauthorized")
        )
}
;({opens, offered, guard})
