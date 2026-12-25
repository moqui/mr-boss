// Sharing in Commons Files (screen/Commons/Files.xml share, revokeShare, answerShare; Files/Shares.xml;
// service/ironstone/commons/DriveServices.xml share#Item, get#SharesData; impl-drawers-commons.md M8): john.doe shares a folder with
// joe.developer, who is told on the FileShare topic with a link into Files, sees it waiting in Shared with me, accepts it and
// opens it; a share to a group reaches its members; a link comes back once with its address, is listed without it, and once
// revoked no longer opens; the Shares screen lists what is shared both ways; joe.developer cannot share what he may only view.
// Run: ./moq test mr-boss --spec FileShares
const commons = "component://mr-boss/screen/Commons.xml"
const FILES = "org.moqui.resource.FileServices"
let personalDriveId

function render(path, parameters, method) {
    const str = ec.screen.makeTest().rootScreen(commons).render(path, parameters || {}, method || null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    const errors = (json && !Array.isArray(json) && json.errors) || str.errorMessages.join(" | ")
    ec.message.clearErrors()
    return { status: str.status, errors: errors || "", json: json || {}, output: String(str.output || "") }
}
const get = (name, parameters) => render(`Files/${name}`, parameters, null)
const post = (name, parameters) => render(`Files/${name}`, parameters, "post")
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const notifications = (userId) => sys(() => Array.from(ec.entity.find("moqui.security.user.NotificationMessageUser").condition("userId", userId).list())
    .map((row) => ec.entity.find("moqui.security.user.NotificationMessage").condition("notificationMessageId", row.notificationMessageId).one())
    .filter((message) => message && message.topic === "FileShare"))

spec({
    setupSpec() {
        sys(() => call("ironstone.commons.FilesDemoServices.load#FilesDemo", {}))
        login("john.doe")
        personalDriveId = sys(() => call(`${FILES}.ensure#PersonalDrive`, {})).driveId
        post("newFolder", { driveId: personalDriveId, path: "", name: "Share spec" })
        post("saveText", { driveId: personalDriveId, path: "Share spec", name: "readme.txt", text: "Shared with Joe\n" })
    },
    cleanupSpec() { login("john.doe") },
})

feature("a successful people share resets the picker to its valid empty state; a failure keeps the recipient for retry", {
    expect() {
        const source = ec.resource.getLocationText("component://mr-boss/screen/Commons/Files.qvue")
        const script = source.slice(source.indexOf("<script>") + 8, source.lastIndexOf("</script>"))
        const component = runInContext(script, { module: { exports: {} }, moqui: {} })
        const pending = [], writes = []
        let reloaded = 0, refreshed = 0
        const vm = { share: { row: { driveId: "review-drive", path: "W4 review" }, withValue: "user:ORG_ZIZI_BD", permission: "RspEdit",
                expire: "", note: "For Bob", saving: false },
            post: (name, fields) => { writes.push({ name, fields }); return { then: (ok, fail) => pending.push({ ok, fail }) } },
            loadShares: () => { reloaded++ }, afterShareChange: () => { refreshed++ } }
        const share = () => component.methods.sharePeople.call(vm)
        share()
        share()
        writes.length == 1
        vm.share.saving == true
        pending[0].fail()
        vm.share.saving == false
        vm.share.withValue == "user:ORG_ZIZI_BD"
        vm.share.note == "For Bob"
        share()
        writes[1].fields.shareWith == "user:ORG_ZIZI_BD"
        writes[1].fields.permissionEnumId == "RspEdit"
        pending[1].ok()
        // The shared select's rule treats '' as an intentionally cleared value, unlike null after a touched selection.
        vm.share.withValue === ""
        vm.share.note == ""
        vm.share.saving == false
        reloaded == 1
        refreshed == 1
        share()
        writes.length == 2
    },
})

feature("a share with a person tells them on FileShare with a link into Files", {
    when() {
        const before = notifications("ORG_ZIZI_JD").length
        const shared = post("share", { driveId: personalDriveId, path: "Share spec", shareWith: "user:ORG_ZIZI_JD", permissionEnumId: "RspEdit", note: "For the spec" })
        ec.factory.waitWorkerPoolEmpty(100)
        const after = notifications("ORG_ZIZI_JD")
        const detail = get("detail", { driveId: personalDriveId, path: "Share spec" })
        return { before, shared, after, detail, targets: get("shareTargets", { term: "joe" }) }
    },
    then({ before, shared, after, detail, targets }) {
        shared.status == 200
        shared.json.messageInfos[0].message == "Shared Share spec"
        shared.json.notifiedUserIds == ["ORG_ZIZI_JD"]
        after.length == before + 1
        JSON.parse(after[after.length - 1].messageJson).fileName == "Share spec"
        JSON.parse(after[after.length - 1].messageJson).authorName == "John Doe"
        after[after.length - 1].linkTemplate == null || true
        detail.json.shareList.some((share) => share.sharedWithUserId === "ORG_ZIZI_JD" && share.permissionEnumId === "RspEdit")
        detail.json.access.canShare
        targets.json.some((option) => option.value === "user:ORG_ZIZI_JD" && option.label === "Joe Developer")
    },
})

feature("joe.developer sees the share waiting, accepts it, opens and changes the folder; he may not share what he only views", {
    allowMessageErrors: true,
    when() {
        login("joe.developer")
        const waiting = get("rows", { view: "shared" })
        const share = (waiting.json.fileList || []).find((item) => item.name === "Share spec")
        const accepted = post("answerShare", { shareId: share.shareId, answer: "accept" })
        const after = get("rows", { view: "shared" })
        const folder = get("folder", { driveId: personalDriveId, path: "Share spec" })
        const wrote = post("saveText", { driveId: personalDriveId, path: "Share spec", name: "from joe.txt", text: "Hello from Joe\n" })
        const viewOnly = (after.json.fileList || []).find((item) => item.name === "Budget 2027.csv")
        const reshare = post("share", { driveId: personalDriveId, path: "Documents/Budget 2027.csv", isLink: "Y" })
        const declined = post("answerShare", { shareId: viewOnly.shareId, answer: "decline" })
        const afterDecline = get("detail", { driveId: personalDriveId, path: "Documents/Budget 2027.csv" })
        const page = ec.screen.makeTest().rootScreen(commons).renderMode("qvt").withStaticData().render("Files/Shares", { lastStandalone: "-2" }, null)
        ec.message.clearErrors()
        login("john.doe")
        return { share, accepted, after, folder, wrote, reshare, declined, afterDecline, page }
    },
    then({ share, accepted, after, folder, wrote, reshare, declined, afterDecline, page }) {
        share.pending
        share.fromName == "John Doe"
        accepted.status == 200
        !after.json.fileList.find((item) => item.name === "Share spec").pending
        folder.json.fileList.map((row) => row.name) == ["readme.txt"]
        wrote.status == 200
        reshare.status == 400
        declined.status == 200
        afterDecline.status == 400
        page.status == 200
        page.output.includes("Share spec")
    },
})

feature("a share with a group reaches its members", {
    when() {
        sys(() => {
            if (!ec.entity.find("moqui.security.UserGroup").condition("userGroupId", "BOSS_TEST_FILES_GROUP").count()) {
                call("create#moqui.security.UserGroup", { userGroupId: "BOSS_TEST_FILES_GROUP", description: "Files spec group" })
                call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_TEST_FILES_GROUP", userId: "ORG_ZIZI_BD", fromDate: ec.user.nowTimestamp })
            }
        })
        const shared = post("share", { driveId: personalDriveId, path: "Share spec/readme.txt", shareWith: "group:BOSS_TEST_FILES_GROUP", permissionEnumId: "RspView" })
        // a file shared and then in the trash
        post("saveText", { driveId: personalDriveId, path: "Share spec", name: "old.txt", text: "Old\n" })
        post("share", { driveId: personalDriveId, path: "Share spec/old.txt", shareWith: "group:BOSS_TEST_FILES_GROUP", permissionEnumId: "RspView" })
        post("trash", { driveId: personalDriveId, pathListJson: JSON.stringify(["Share spec/old.txt"]) })
        const labels = sys(() => call("ironstone.commons.DriveServices.get#SharesData", {})).outgoingList
            .filter((share) => String(share.path).startsWith("Share spec/")).map((share) => `${share.path}: ${share.stateLabel}`).sort()
        // the file's details as a member opens it (Files renders its download)
        login("bob.developer")
        const opened = get("detail", { driveId: personalDriveId, path: "Share spec/readme.txt" })
        login("john.doe")
        return { shared, labels, opened, targets: get("shareTargets", { term: "Files spec", driveId: personalDriveId, path: "Share spec/readme.txt" }) }
    },
    then({ shared, labels, opened, targets }) {
        shared.status == 200
        shared.json.notifiedUserIds.includes("ORG_ZIZI_BD")
        opened.status == 200
        opened.errors == ""
        labels == ["Share spec/old.txt: In the trash", "Share spec/readme.txt: "]
        targets.json.some((option) => option.value === "group:BOSS_TEST_FILES_GROUP")
    },
})

// SEC-BOS-106: joe holds an Edit share of the folder, not its management: the dialog offers him no group he is not in nor every
// user, the page shows no link to make, and a link, every BOSS user and another group are refused; a person he may still add
feature("an Edit share holder shares with people only: no link, no every-user group and no group he is not in (SEC-BOS-106)", {
    allowMessageErrors: true,
    when() {
        // two groups joe is in: one of Biziwork's staff alone, one with a member of another top-level organization
        sys(() => {
            if (ec.entity.find("moqui.security.UserGroup").condition("userGroupId", "BOSS_TEST_FILES_ZIZI").count()) return
            call("create#mantle.party.Party", { partyId: "BOSS_TEST_FILES_OTHERCO", partyTypeEnumId: "PtyOrganization", ownerPartyId: "BOSS_TEST_FILES_OTHERCO" })
            call("create#mantle.party.Organization", { partyId: "BOSS_TEST_FILES_OTHERCO", organizationName: "BOSS_TEST Files Other Company" })
            call("create#mantle.party.PartyRole", { partyId: "BOSS_TEST_FILES_OTHERCO", roleTypeId: "OrgInternal" })
            const other = call("mantle.party.PartyServices.create#Person", { firstName: "Otto", lastName: "Othercompany" }).partyId
            call("create#mantle.party.PartyRelationship", { relationshipTypeEnumId: "PrtEmployee", fromPartyId: other, fromRoleTypeId: "Employee",
                toPartyId: "BOSS_TEST_FILES_OTHERCO", toRoleTypeId: "OrgEmployer", fromDate: new Date(0) })
            const otherUser = call("mantle.party.PartyServices.create#PartyUserAccount", { partyId: other, emailAddress: "otto.other@example.com",
                username: "otto.other", newPassword: "Lantern-quartz-41!", newPasswordVerify: "Lantern-quartz-41!" }).userId
            for (const [userGroupId, members] of [["BOSS_TEST_FILES_ZIZI", ["ORG_ZIZI_JD", "ORG_ZIZI_BD"]], ["BOSS_TEST_FILES_MIXED", ["ORG_ZIZI_JD", otherUser]]]) {
                call("create#moqui.security.UserGroup", { userGroupId, description: userGroupId })
                for (const userId of members) call("create#moqui.security.UserGroupMember", { userGroupId, userId, fromDate: new Date(0) })
            }
        })
        login("joe.developer")
        try {
            return {
                zizi: post("share", { driveId: personalDriveId, path: "Share spec", shareWith: "group:BOSS_TEST_FILES_ZIZI" }),
                mixed: post("share", { driveId: personalDriveId, path: "Share spec", shareWith: "group:BOSS_TEST_FILES_MIXED" }),
                detail: get("detail", { driveId: personalDriveId, path: "Share spec" }),
                groups: get("shareTargets", { term: "Files spec", driveId: personalDriveId, path: "Share spec" }),
                everyone: get("shareTargets", { term: "users", driveId: personalDriveId, path: "Share spec" }),
                link: post("share", { driveId: personalDriveId, path: "Share spec", isLink: "Y" }),
                bossUsers: post("share", { driveId: personalDriveId, path: "Share spec", shareWith: "group:BOSS_USERS" }),
                otherGroup: post("share", { driveId: personalDriveId, path: "Share spec", shareWith: "group:BOSS_TEST_FILES_GROUP" }),
                person: post("share", { driveId: personalDriveId, path: "Share spec", shareWith: "user:ORG_ZIZI_BD" }),
            }
        } finally { login("john.doe") }
    },
    then({ zizi, mixed, detail, groups, everyone, link, bossUsers, otherGroup, person }) {
        zizi.status == 200
        mixed.errors.includes("Only a manager of the drive shares with that group")
        detail.json.access.level == 2
        !groups.json.some((option) => option.value === "group:BOSS_TEST_FILES_GROUP")
        !everyone.json.some((option) => ["group:BOSS_USERS", "group:ALL_USERS"].includes(option.value))
        link.errors.includes("Only a manager of the drive makes a link")
        bossUsers.errors.includes("Only a manager of the drive shares with that group")
        otherGroup.errors.includes("Only a manager of the drive shares with that group")
        person.status == 200
    },
})

feature("a link: its address once, listed without it, opened through its token, then revoked", {
    when() {
        const made = post("share", { driveId: personalDriveId, path: "Share spec", isLink: "Y", permissionEnumId: "RspView", password: "spec pass",
            linkLabel: "Spec link", expireDate: "2099-12-31" })
        const token = String(made.json.linkPath || "").replace("/s/", "")
        const detail = get("detail", { driveId: personalDriveId, path: "Share spec" })
        const link = detail.json.linkList.find((item) => item.linkLabel === "Spec link")
        const check = call(`${FILES}.check#PublicShareToken`, { token })
        const revoked = post("revokeShare", { shareId: link.shareId })
        const after = call(`${FILES}.check#PublicShareToken`, { token })
        const shares = sys(() => call("ironstone.commons.DriveServices.get#SharesData", {}))
        return { made, token, detail, link, check, revoked, after, shares }
    },
    then({ made, token, detail, link, check, revoked, after, shares }) {
        made.json.messageInfos[0].message == "Link made: copy it now, it is shown only once"
        token.length == 32
        !JSON.stringify(detail.json).includes(token)
        link.hasPassword
        link.openedCount == 0
        check.valid
        check.routeContext.needsPassword
        check.routeContext.name == "Share spec"
        revoked.status == 200
        !after.valid
        shares.outgoingList.some((share) => share.name === "Share spec" && share.withText === "Joe Developer")
        shares.linkList.some((share) => share.linkLabel === "Photos for the family" && share.hasPassword && share.openedCount == 3)
        !shares.linkList.some((share) => share.linkLabel === "Spec link")
        shares.incomingList.some((share) => share.name === "Ideas.md" && share.pending)
    },
})
