// Commons Contacts' Duplicates and Compare (screen/Commons/Contacts/Duplicates.xml, Compare.xml; impl-drawers-commons.md M4;
// design-drawers-commons.md §6): the demo's duplicate pairs (data/demo/18Commons.xml: Pat and Patricia Quinn with the same email and
// phone, Quinn Consulting and Quinn Consulting LLC) grouped by reason, each reason's limit, a reason narrowing the list, and Joe
// Developer's personal contact Sam Secret (with the same email and phone) never in it nor in Compare; Duplicates is for contact
// admins; Compare and Merge; Not a duplicate (Mantle's PartyNotDuplicate) and Run the scan; an old BOSS not-a-duplicate setting
// moved on a load. Mantle's own rules of the scan (find#PartyDuplicates, check#AllPartyDuplicates, the not-duplicate pairs it leaves
// out) are mr-mantle's test/party/Contacts.spec.js. Authorization stays on for the screens, as for a browser request.
// It runs after Contacts.spec.js, whose list and search checks need the pairs before the merge.
// Run: ./moq test mr-boss --spec ContactsDuplicates
const webroot = "component://webroot/screen/webroot.xml"
const commons = "component://mr-boss/screen/Commons.xml"
const SAM = "BOSS_DEMO_PC_SAM"
const PAT = "BOSS_DEMO_DUP_A", PATRICIA = "BOSS_DEMO_DUP_B", QUINN_ORG = "BOSS_DEMO_DUP_ORG_A", QUINN_LLC = "BOSS_DEMO_DUP_ORG_B"

function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(commons).render(path, parameters || {}, "post")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | ") }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const current = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields)
        .condition(ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", null)).list()))
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}

// Earlier specs scan the directory and add hundreds of parties. Keep the demo pairs in the first page of each
// reason and Run the scan focused on these fixtures. Restore the other parties' scan state even on a failure.
const scanState = []
spec({
    dependsOn: ["Contacts"],
    setupSpec() {
        login("john.doe")
        sys(() => {
            const now = ec.user.nowTimestamp
            const yesterday = ec.user.timestampMillis(now) - 86400000
            const others = ec.entity.find("mantle.party.Party").condition("partyId", "not-in", [PAT, PATRICIA, QUINN_ORG, QUINN_LLC])
                .condition(ec.entity.conditionFactory.makeCondition("privateOwnerUserId", "equals", null))
                .selectField("partyId,hasDuplicates,lastDupCheckDate").list()
            for (const row of others) {
                const {hasDuplicates, lastDupCheckDate} = row
                if (hasDuplicates !== "Y" && lastDupCheckDate && ec.user.timestampMillis(lastDupCheckDate) >= yesterday) continue
                scanState.push({row, hasDuplicates: hasDuplicates ?? null, lastDupCheckDate: lastDupCheckDate ?? null})
                if (hasDuplicates === "Y") row.hasDuplicates = "N"
                row.lastDupCheckDate = now
                row.update()
            }
        })
    },
    cleanupSpec() {
        sys(() => {
            for (const {row, hasDuplicates, lastDupCheckDate} of scanState)
                row.setAll({hasDuplicates, lastDupCheckDate}).update()
        })
    },
})

// The limit is of each reason's pairs: with one limit over all, the email pairs (sorted first) left no name group once a
// database had more email pairs than the limit (a full test run's 800 or so).
feature("the duplicate pairs' limit is of each reason, so more email pairs than the limit leave the name group", {
    when() {
        const pairs = sys(() => ec.service.sync().name("ironstone.commons.ContactServices.get#DuplicatePairs").parameters({ limit: 1 }).call().pairList)
        const reasons = Array.from(pairs).map((pair) => pair.reason)
        return { email: reasons.filter((reason) => reason == "email").length, name: reasons.filter((reason) => reason == "name").length }
    },
    then({ email, name }) {
        email == 1
        name == 1
    },
})

feature("Duplicates groups the pairs by reason and leaves out personal contacts, another user's too; a reason narrows it; it is for contact admins", {
    when() {
        const shown = render("apps/Commons/Contacts/Duplicates", {})
        const byEmail = render("apps/Commons/Contacts/Duplicates", { reason: "email" })
        const joe = as("joe.developer", () => render("apps/Commons/Contacts/Duplicates", {}))
        return { shown, byEmail, joe }
    },
    then({ shown, byEmail, joe }) {
        shown.errors == ""
        !shown.broken
        shown.output.includes("Same email · ")
        shown.output.includes("Same name · ")
        shown.output.includes("Patricia Quinn")
        shown.output.includes("Quinn Consulting LLC")
        // the names as alike as Mantle scores them
        shown.output.includes("names 100% alike")
        !shown.output.includes("Sam Secret")
        !shown.output.includes(SAM)
        byEmail.output.includes("Patricia Quinn")
        !byEmail.output.includes("Quinn Consulting LLC")
        !byEmail.output.includes("Sam Secret")
        joe.output.includes("Only contact admins review duplicates")
    },
})

feature("Compare's Merge asks for a recent sign-in when one of the two has a bank account, in a browser before it is sent, in a terminal by a form", {
    when() {
        const pair = { partyId: QUINN_ORG, otherPartyId: QUINN_LLC }
        const page = (mode) => {
            const str = ec.screen.makeTest().rootScreen(commons).renderMode(mode).render("Contacts/Compare", pair, null)
            ec.message.clearErrors()
            return String(str.output || "")
        }
        const plain = page("html").includes("data-recent-auth")
        const paymentMethodId = sys(() => ec.service.sync().name("mantle.account.PaymentMethodServices.create#BankAccount").parameters({ ownerPartyId: QUINN_LLC,
            bankName: "Twin Bank", routingNumber: "021000021", accountNumber: "0700800900", typeEnumId: "BatChecking" }).call()).paymentMethodId
        const asks = page("html").includes("data-recent-auth")
        signedInAgo(6)
        const refused = post("Contacts/Compare/mergeContacts", Object.assign({ keepPartyId: QUINN_ORG }, pair))
        const terminal = page("tui")
        login("john.doe")
        const kept = one("mantle.party.Party", { partyId: QUINN_LLC }).disabled
        sys(() => { for (const name of ["BankAccount", "PaymentMethod"]) ec.entity.find("mantle.account.method." + name).condition({ paymentMethodId }).deleteAll() })
        return { plain, asks, refused, terminal, kept }
    },
    then({ plain, asks, refused, terminal, kept }) {
        !plain && asks
        refused.errors.includes("Confirm it is you") && kept != "Y"
        terminal.includes("needs a sign-in of the last five minutes")
    },
})

feature("Compare shows both side by side with the field choice, never another user's contact; Merge keeps Pat Quinn with Patricia's first name and her address", {
    when() {
        const stranger = render("apps/Commons/Contacts/Compare", { partyId: SAM, otherPartyId: PAT })
        const compare = render("apps/Commons/Contacts/Compare", { partyId: PAT, otherPartyId: PATRICIA, returnTo: "duplicates" })
        const merged = post("Contacts/Compare/mergeContacts", { partyId: PAT, otherPartyId: PATRICIA, returnTo: "duplicates", keepPartyId: PAT,
            pick_firstName: "right" })
        return { stranger, compare, merged, pat: one("mantle.party.PartyDetail", { partyId: PAT }), patricia: one("mantle.party.Party", { partyId: PATRICIA }),
            patAddresses: current("mantle.party.contact.PartyContactMechPostalAddress", { partyId: PAT }) }
    },
    then({ stranger, compare, merged, pat, patricia, patAddresses }) {
        stranger.output.includes("not found")
        !stranger.output.includes("Sam Secret")
        compare.errors == ""
        compare.output.includes("Side by side")
        compare.output.includes("Keep Pat Quinn (BOSS_DEMO_DUP_A)")
        compare.output.includes("Not a duplicate")
        compare.output.includes("pick_firstName")
        merged.errors == ""
        merged.status == 302
        patricia.disabled == "Y"
        patricia.mergedToPartyId == PAT
        pat.firstName == "Patricia"
        pat.comments == "Met at the October trade show."
        patAddresses.length == 1
    },
})

feature("Not a duplicate keeps a pair out of the list (Mantle's PartyNotDuplicate), as Merge does the merged pair; the list writes no flag, and Run the scan clears a stale one", {
    when() {
        const marked = post("Contacts/Duplicates/notDuplicate", { partyId: QUINN_ORG, otherPartyId: QUINN_LLC })
        // a flag whose duplicate is gone, checked an hour ago: the list leaves it as it is, the scan clears it
        const stale = "DUP_STALE_ORG"
        const checked = ec.user.timestampMillis(ec.user.nowTimestamp) - 3600000
        sys(() => {
            ec.entity.makeValue("mantle.party.Party").setAll({ partyId: stale, partyTypeEnumId: "PtyOrganization",
                hasDuplicates: "Y", lastDupCheckDate: checked }).create()
            ec.entity.makeValue("mantle.party.Organization").setAll({ partyId: stale, organizationName: "Xyloquent Brambleworth Cooperative" }).create()
        })
        const after = render("apps/Commons/Contacts/Duplicates", {})
        const rendered = one("mantle.party.Party", { partyId: stale })
        // last, as each list after a scan has more flagged parties to read
        const capture = ec.factory.getTool("NotificationCapture")
        capture.enable()
        capture.clear()
        let scan, told
        try {
            scan = post("Contacts/Duplicates/runScan", {})
            ec.factory.waitWorkerPoolEmpty(600)
            told = capture.getMessages("DuplicateScan").map((row) => [Array.from(row.userIds), row.message.finished, row.message.failed])
        } finally {
            capture.disable()
            capture.clear()
        }
        return { marked, after, rendered, checked, scan, told, scanned: one("mantle.party.Party", { partyId: stale }),
            decision: one("mantle.party.PartyNotDuplicate", { partyId: QUINN_ORG, otherPartyId: QUINN_LLC }) }
    },
    then({ marked, after, rendered, checked, scan, told, scanned, decision }) {
        marked.errors == ""
        decision.decidedByUserId == "EX_JOHN_DOE"
        !after.output.includes("Quinn Consulting LLC")
        !after.output.includes(PATRICIA)
        rendered.hasDuplicates == "Y"
        ec.user.timestampMillis(rendered.lastDupCheckDate) == checked
        // the scan runs in the background, and its end is told to who started it
        scan.errors == ""
        !after.output.includes("ScanProgress") && after.output.includes("runScan")
        told == [[["EX_JOHN_DOE"], true, false]]
        scanned.hasDuplicates == "N"
    },
})

// The lock is the row that the framework made for the scan above, so its key is the framework's. Does not prove: that the scan
// itself hands its semaphore to Mantle's check, which only a scan of over a minute shows.
feature("while a scan runs the page follows it and starts no second one, and its lease is renewed as the parties are checked, another run's not", {
    when() {
        const locks = sys(() => Array.from(ec.entity.find("moqui.server.NamedLock").condition("lockScope", "ServiceSemaphore")
            .condition("lockKey", "like", "%ContactServices.scan#Duplicates%").list()))
        const lease = (leaseToken, seconds) => sys(() => locks[0].setAll({ leaseOwner: "spec", leaseToken, claimedDate: ec.user.nowTimestamp,
            leaseExpireDate: new Date(Date.now() + seconds * 1000) }).update())
        const left = () => Math.round((ec.user.timestampMillis(one("moqui.server.NamedLock", { lockScope: "ServiceSemaphore", lockKey: locks[0].lockKey })
            .leaseExpireDate) - Date.now()) / 1000)
        const state = () => JSON.parse(ec.screen.makeTest().rootScreen(commons).render("Contacts/ScanProgress/state", { importId: "DuplicateScan" }, "get").output)
        lease("spec", 20)
        try {
            const page = render("apps/Commons/Contacts/Duplicates", {})
            const started = ec.screen.makeTest().rootScreen(commons).render("Contacts/Duplicates/runScan", {}, "post")
            const messages = ec.message.messages.join(" | ")
            ec.message.clearAll()
            const during = state()
            const party = one("mantle.party.Party", { partyId: "DUP_STALE_ORG" })
            sys(() => party.setAll({ lastDupCheckDate: null }).update())
            const before = left()
            sys(() => call("mantle.party.DuplicateServices.check#AllPartyDuplicates", { semaphoreOf: "ironstone.commons.ContactServices.scan#Duplicates" }))
            const renewed = left()
            // a run that lost its lease to a later one leaves that one's alone
            const renew = sys(() => ec.resource.script("component://mr-mantle/service/mantle/other/SemaphoreLease.js")
                .renewer("ironstone.commons.ContactServices.scan#Duplicates", 600))
            lease("later", 20)
            sys(renew)
            const later = left()
            return { page, errors: started.errorMessages.join(" | "), messages: messages + String(started.output || ""), locks: locks.length, during, before,
                renewed, later }
        } finally {
            sys(() => locks[0].setAll({ leaseOwner: null, leaseToken: null, leaseExpireDate: null }).update())
        }
    },
    then({ page, errors, messages, locks, during, before, renewed, later }) {
        locks == 1
        during == { finished: false }
        before <= 20
        renewed > 500
        later <= 20
        page.errors == ""
        page.output.includes("/Commons/Contacts/ScanProgress") && page.output.includes("topic=DuplicateScan")
        !page.output.includes("runScan")
        errors == ""
        messages.includes("A scan is running already")
    },
})

feature("an old BOSS not-a-duplicate setting moves to PartyNotDuplicate on a load, and the setting goes", {
    when() {
        sys(() => ec.entity.makeDataLoader().xmlText(`<entity-facade-xml>
            <mantle.party.PartySettingType partySettingTypeId="BossNotDuplicates" description="Not duplicates of (IronStone Contacts)"/>
            <mantle.party.PartySetting partyId="ORG_ACME_BA" partySettingTypeId="BossNotDuplicates" settingValue="ORG_ACME_SA,NO_SUCH_PARTY"/>
        </entity-facade-xml>`).load())
        const out = sys(() => call("ironstone.commons.ContactServices.migrate#NotDuplicateSettings", {}))
        const [low, high] = ["ORG_ACME_BA", "ORG_ACME_SA"].sort()
        return { out, decision: one("mantle.party.PartyNotDuplicate", { partyId: low, otherPartyId: high }),
            setting: one("mantle.party.PartySetting", { partyId: "ORG_ACME_BA", partySettingTypeId: "BossNotDuplicates" }),
            type: one("mantle.party.PartySettingType", { partySettingTypeId: "BossNotDuplicates" }) }
    },
    then({ out, decision, setting, type }) {
        out.migratedCount == 1
        decision != null
        setting == null
        type == null
    },
})

feature("Compare offers HR the merge of one it employs, who is no contact admin, and no field to choose", {
    when() {
        const [employee, contact] = ["SPEC_DUP_EMPLOYEE", "SPEC_DUP_CONTACT"]
        const group = "SPEC_DUP_HR"
        const pair = sys(() => {
            const { userId, partyId } = one("moqui.security.UserAccount", { username: "joe.developer" })
            const [works] = current("mantle.party.PartyRelationship", { fromPartyId: partyId, relationshipTypeEnumId: "PrtEmployee" })
            for (const id of [employee, contact]) {
                call("create#mantle.party.Party", { partyId: id, partyTypeEnumId: "PtyPerson" })
                call("create#mantle.party.Person", { partyId: id, firstName: id, lastName: "Duplicate" })
            }
            const { partyRelationshipId } = call("create#mantle.party.PartyRelationship", { relationshipTypeEnumId: "PrtEmployee",
                fromPartyId: employee, fromRoleTypeId: "Employee", toPartyId: works.toPartyId, toRoleTypeId: "OrgInternal", fromDate: 0 })
            call("create#mantle.humanres.employment.Employment", { partyRelationshipId })
            call("create#moqui.security.UserGroup", { userGroupId: group, description: "Duplicates HR" })
            // the services themselves, as the app's screens give them
            call("create#moqui.security.ArtifactGroup", { artifactGroupId: group, description: "Duplicates HR" })
            call("create#moqui.security.ArtifactGroupMember", { artifactGroupId: group, artifactName: "ironstone.commons.ContactServices.*",
                nameIsPattern: "Y", artifactTypeEnumId: "AT_SERVICE", inheritAuthz: "Y" })
            call("create#moqui.security.ArtifactAuthz", { artifactAuthzId: group, userGroupId: group, artifactGroupId: group,
                authzTypeEnumId: "AUTHZT_ALLOW", authzActionEnumId: "AUTHZA_ALL" })
            for (const userPermissionId of ["PEOPLE_HR_VIEW", "PEOPLE_HR_EDIT"])
                call("create#moqui.security.UserGroupPermission", { userGroupId: group, userPermissionId, fromDate: 0 })
            call("create#moqui.security.UserGroupMember", { userGroupId: group, userId, fromDate: 0 })
            return { partyId: employee, otherPartyId: contact }
        })
        try {
            return { contact, compared: as("joe.developer", () => call("ironstone.commons.ContactServices.get#ComparePair", pair)) }
        } finally {
            sys(() => {
                ec.entity.find("moqui.security.UserGroupMember").condition({ userGroupId: group }).deleteAll()
                ec.entity.find("moqui.security.ArtifactAuthz").condition({ userGroupId: group }).deleteAll()
            })
        }
    },
    then({ contact, compared }) {
        compared.canMerge == true
        // the employee's records go to the other one, or the other's to the employee: here HR is asked for the first alone
        compared.keepOptions.map((option) => option.key) == [contact]
        !compared.fieldList.some((field) => field.choosable)
    },
})
