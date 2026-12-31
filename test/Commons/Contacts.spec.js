// Commons Contacts (impl-drawers-commons.md M4; design-drawers-commons.md §6): the side list of the split (screen/Commons/Contacts/List.xml)
// by scope, search and letter; the contact record (template/ContactRecord.xml) of a directory party, a personal contact and an employee,
// with its tabs; editing a personal contact's information, names, notes, organization and relationships, and a directory party only by
// a contact admin; the bulk actions (add to group and book, remove from book, export vCard and CSV, merge two, delete); New contact
// opening the record, Link to a directory party,
// the contact's photo (add, change, remove). Privacy (impl R7): Joe Developer's personal contact Sam Secret (the demo's, with the same email and
// phone as the demo's duplicate pair Pat and Patricia Quinn) never shows to john.doe through the list (every scope, the search
// by name, email and phone), the record by id, its transitions or the palette's People source; john.doe's personal contacts never
// show to Joe Developer. Duplicates, Compare and Merge are ContactsDuplicates.spec.js's. The demo is data/demo/18Commons.xml (M4).
// Authorization stays on, as for a browser request.
// Run: ./moq test mr-boss --spec Contacts
const webroot = "component://webroot/screen/webroot.xml"
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const commons = "component://mr-boss/screen/Commons.xml"
const MARY = "BOSS_DEMO_PC_MARY", ROBIN = "BOSS_DEMO_PC_ROBIN", TOM = "BOSS_DEMO_PC_TOM", PIPES = "BOSS_DEMO_PC_PIPES", SAM = "BOSS_DEMO_PC_SAM"
// the demo's duplicates: Pat and Patricia Quinn (the same email and phone), Quinn Consulting and Quinn Consulting LLC
const PAT = "BOSS_DEMO_DUP_A", PATRICIA = "BOSS_DEMO_DUP_B", QUINN_ORG = "BOSS_DEMO_DUP_ORG_A", QUINN_LLC = "BOSS_DEMO_DUP_ORG_B"

function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
// mode "tui" answers a transition with the page's address (screenParameters), as the page drawn in place gets it
function post(path, parameters, mode) {
    const test = ec.screen.makeTest().rootScreen(commons)
    if (mode) test.renderMode(mode)
    const str = test.render(path, parameters || {}, "post")
    const output = String(str.output || "")
    let json = null
    try { json = JSON.parse(output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output }
}
// the shell's own request on a page of BOSS, as its client says: john.doe has a household too where HOME is there
function shellJson(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).header("X-Moqui-Suite", "business").render(path, parameters || {}, null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    ec.message.clearErrors()
    return json || {}
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const current = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields)
        .condition(ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", null)).list()))
// the side list's rows, in order
const rowsOf = (output) => Array.from(output.matchAll(/data-party="([^"]+)"/g)).map((match) => match[1])
function list(parameters) { return render("apps/Commons/Contacts", Object.assign({ find: "Y" }, parameters || {})) }
const detail = (partyId, parameters) => render("apps/Commons/Contacts/ContactDetail", Object.assign({ partyId }, parameters || {}))
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}

spec({
    setupSpec() { login("john.doe") },
})

feature("the split renders the side list and the first row's record, with the scopes, letters and bulk actions", {
    when() {
        const shown = list({ scope: "all" })
        return { shown, rows: rowsOf(shown.output) }
    },
    then({ shown, rows }) {
        shown.status == 200
        shown.errors == ""
        !shown.broken
        shown.output.includes("m-container-split")
        shown.output.includes('select-parameter="partyId"')
        shown.output.includes("Recently contacted")
        shown.output.includes("Not in a group")
        shown.output.includes("Add to group")
        shown.output.includes("Export vCard")
        shown.output.includes("Merge two")
        // which contacts each scope holds is the next feature's, by name: this first page fills with the later apps' contacts
        rows.length > 0
        !rows.includes("_NA_")
        // the main pane: the record of the first row
        shown.output.includes(`record-id="${rows[0]}"`)
    },
})

feature("each scope lists its contacts: #scope", {
    where: [
        // the directory is large after other specs: narrowed by a name
        { scope: "all", text: "Doe", has: [MARY, "EX_JOHN_DOE"], hasNot: [SAM] },
        { scope: "all", text: "Quinn", has: [PAT, PATRICIA, QUINN_ORG], hasNot: [SAM] },
        { scope: "directory", text: "Doe", has: ["EX_JOHN_DOE"], hasNot: [MARY, SAM] },
        { scope: "directory", text: "Developer", has: ["ORG_ZIZI_JD", "ORG_ZIZI_BD"], hasNot: [SAM] },
        { scope: "mine", has: [MARY, ROBIN, TOM, PIPES, "ORG_ACME_BA"], hasNot: [PAT, SAM, "ORG_ZIZI_JD"] },
        { scope: "BOSS_DEMO_BOOK_JD", has: [MARY, ROBIN, TOM, "ORG_ACME_BA"], hasNot: [PAT, SAM] },
        { scope: "BOSS_DEMO_BOOK_TEAM", has: ["ORG_ACME_BA", "ORG_ZIZI_JD", "ORG_ZIZI_BD"], hasNot: [MARY, SAM] },
        { scope: "recent", has: [ROBIN], hasNot: [SAM] },
        { scope: "ungrouped", has: [TOM, PIPES, "ORG_ZIZI_JD"], hasNot: [MARY, ROBIN, "ORG_ACME_BA", SAM] },
    ],
    expect({ scope, text, has, hasNot }) {
        const shown = list(text ? { scope, text } : { scope })
        const rows = rowsOf(shown.output)
        shown.errors == ""
        !shown.broken
        has.filter((id) => !rows.includes(id)) == []
        hasNot.filter((id) => rows.includes(id)) == []
    },
})

feature("a book's group chips narrow the list: Family is Mary only", {
    when() {
        const shown = list({ scope: "BOSS_DEMO_BOOK_JD", contactBookGroupId: "BOSS_DEMO_GRP_FAMILY" })
        return { shown, rows: rowsOf(shown.output) }
    },
    then({ shown, rows }) {
        shown.errors == ""
        rows == [MARY]
        shown.output.includes("Family · 1")
        // Friends has Robin, and the contacts an import put there
        shown.output.includes("Friends · ")
    },
})

feature("the search finds by #what, and never Joe Developer's personal contact with the same email and phone", {
    where: [
        { what: "name", text: "Quinn", has: [PAT, PATRICIA, QUINN_ORG, QUINN_LLC] },
        { what: "first and last name", text: "Patricia Quinn", has: [PATRICIA] },
        { what: "last and first name", text: "Quinn, Pat", has: [PAT, PATRICIA] },
        { what: "email", text: "pat.quinn@quinn", has: [PAT, PATRICIA] },
        { what: "phone", text: "010-0142", has: [PAT, PATRICIA] },
        { what: "phone as typed", text: "+1 (555) 010-0142", has: [PAT, PATRICIA] },
        { what: "organization", text: "Pipes and Sons", has: [TOM, PIPES] },
        { what: "the other user's contact's name", text: "Secret", has: [] },
    ],
    expect({ text, has }) {
        const shown = list({ scope: "all", text })
        const rows = rowsOf(shown.output)
        shown.errors == ""
        has.filter((id) => !rows.includes(id)) == []
        !rows.includes(SAM)
        !shown.output.includes("Sam Secret")
    },
})

feature("the count of a search is the parties found, one find of the directory and the people of an organization of that name", {
    when() {
        const quinn = list({ scope: "directory", text: "Quinn Consulting" })
        return { quinn, rows: rowsOf(quinn.output) }
    },
    then({ quinn, rows }) {
        // the two organizations and Pat Quinn, a contact of Quinn Consulting
        rows.sort() == [PAT, QUINN_ORG, QUINN_LLC].sort()
        quinn.output.includes("3 contacts")
    },
})

feature("the alphabet jump narrows to the first letter, and the palette's People link (combinedName) searches", {
    when() {
        const letter = rowsOf(list({ scope: "mine", letter: "M" }).output)
        const palette = rowsOf(render("apps/Commons/Contacts", { combinedName: "Robin" }).output)
        return { letter, palette }
    },
    then({ letter, palette }) {
        letter == [MARY]
        palette.includes(ROBIN)
    },
})

feature("the contact record of a directory party, with its books and groups, and each tab (#tab)", {
    where: [
        { tab: "overview", partyId: "ORG_ACME_BA", texts: ["Bob Acme", "bob.acme@test.com", "Books and groups", "Team Contacts", "Customers", "Merge with…"] },
        { tab: "activity", partyId: "ORG_ACME_BA", texts: ["m-chatter", 'default-tab="message"'] },
        { tab: "calendar", partyId: "EX_JOHN_DOE", texts: ["Calendar setup review"] },
        { tab: "tasks", partyId: "EX_JOHN_DOE", texts: ["Review the open support requests"] },
        { tab: "requests", partyId: "ORG_ACME_BA", texts: ["Set up the shared team calendar", "Customer"] },
        { tab: "files", partyId: "ORG_ACME_BA", texts: ["m-record-files"] },
        { tab: "consent", partyId: "ORG_ACME_BA", texts: ["History and export in Comms Consent",
            "/Comms/Consent/Contact?partyId=ORG_ACME_BA",
            "Addresses and numbers", "Record consent"] },
    ],
    expect({ tab, partyId, texts }) {
        const shown = detail(partyId, { tab })
        shown.status == 200
        shown.errors == ""
        !shown.broken
        texts.filter((text) => !shown.output.includes(text)) == []
        !shown.output.includes("Private ·")
    },
})

feature("contact tasks include generic links once and omit tasks the reader cannot see", {
    when() {
        const create = (entity, fields) => call("create#" + entity, fields)
        const service = "ironstone.commons.ContactServices.get#ContactActivity"
        const grant = { artifactGroupId: "BOSS_COMMONS", artifactName: service, artifactTypeEnumId: "AT_SERVICE" }
        const hadGrant = one("moqui.security.ArtifactGroupMember", grant) != null
        const ids = ["BOSS_TEST_CONTACT_LINKED", "BOSS_TEST_CONTACT_BOTH", "BOSS_TEST_CONTACT_HIDDEN", "BOSS_TEST_CONTACT_CLOSED", "BOSS_TEST_CONTACT_EVENT"]
        try {
            sys(() => {
                // A service-level call inherits the same Commons authorization and filters as the record screen.
                if (!hadGrant) create("moqui.security.ArtifactGroupMember", Object.assign({ inheritAuthz: "Y" }, grant))
                for (let index = 0; index < ids.length; index++) {
                    create("mantle.work.effort.WorkEffort", { workEffortId: ids[index], workEffortTypeEnumId: index === 4 ? "WetEvent" : "WetTask",
                        workEffortName: ids[index], ownerPartyId: index === 2 ? "EX_JOHN_DOE" : "ORG_ZIZI_JD",
                        statusId: index === 3 ? "WeComplete" : "WeInPlanning", estimatedCompletionDate: new Date(Date.UTC(2026, 10, 10 + index, 12)) })
                    create("mantle.work.effort.WorkEffortRecord", { workEffortId: ids[index], recordEntityName: "mantle.party.Party",
                        recordId: "ORG_ACME_BA", linkedByUserId: "ORG_ZIZI_JD", linkedDate: ec.user.nowTimestamp })
                    if (index === 1 || index === 2) create("mantle.work.effort.WorkEffortParty", { workEffortId: ids[index], partyId: "ORG_ACME_BA",
                        roleTypeId: "Assignee", statusId: "WeptAssigned", fromDate: new Date(0) })
                }
            })
            const out = as("joe.developer", () => call(service, { partyId: "ORG_ACME_BA", tab: "tasks" }))
            return { rows: Array.from(out.taskList || []).filter((row) => ids.includes(row.workEffortId)), ids,
                linkedRoles: current("mantle.work.effort.WorkEffortParty", { workEffortId: ids[0] }).length }
        } finally {
            sys(() => {
                for (const entity of ["mantle.work.effort.WorkEffortParty", "mantle.work.effort.WorkEffortRecord", "mantle.work.effort.WorkEffort"])
                    ec.entity.find(entity).condition("workEffortId", "in", ids).deleteAll()
                if (!hadGrant) ec.entity.find("moqui.security.ArtifactGroupMember").condition(grant).deleteAll()
            })
        }
    },
    then({ rows, ids, linkedRoles }) {
        rows.map((row) => row.workEffortId) == [ids[1], ids[0], ids[3]]
        rows.filter((row) => row.workEffortId === ids[1]).length == 1
        rows[0].roleText == "Assignee"
        rows[1].roleText == ""
        rows[2].closed == true
        !rows.some((row) => row.workEffortId === ids[2] || row.workEffortId === ids[4])
        linkedRoles == 0
    },
})

// SEC-BOS-112: the requests tab keeps a request only when the request rule lets the reader see it (get#RecordLinkInfo): a
// request for quote the contact is the customer of is Sales', not every Commons user's; one the reader filed shows
feature("contact requests omit a request the reader may not see by the request rule (SEC-BOS-112)", {
    when() {
        const create = (entity, fields) => call("create#" + entity, fields)
        const service = "ironstone.commons.ContactServices.get#ContactActivity"
        const grant = { artifactGroupId: "BOSS_COMMONS", artifactName: service, artifactTypeEnumId: "AT_SERVICE" }
        const hadGrant = one("moqui.security.ArtifactGroupMember", grant) != null
        const ids = ["BOSS_TEST_CONTACT_REQ_RFQ", "BOSS_TEST_CONTACT_REQ_OWN"]
        try {
            sys(() => {
                if (!hadGrant) create("moqui.security.ArtifactGroupMember", Object.assign({ inheritAuthz: "Y" }, grant))
                ids.forEach((requestId, index) => {
                    create("mantle.request.Request", { requestId, requestName: requestId, statusId: "ReqSubmitted", requestDate: ec.user.nowTimestamp,
                        requestTypeEnumId: index === 0 ? "RqtQuote" : "RqtSupport" })
                    create("mantle.request.RequestParty", { requestId, partyId: "ORG_ACME_BA", roleTypeId: "Customer", fromDate: new Date(0) })
                    create("mantle.request.RequestParty", { requestId, partyId: index === 0 ? "EX_JOHN_DOE" : "ORG_ZIZI_JD", roleTypeId: "Reporter",
                        fromDate: new Date(0) })
                })
            })
            const out = as("joe.developer", () => call(service, { partyId: "ORG_ACME_BA", tab: "requests" }))
            return { shown: Array.from(out.requestList || []).map((row) => row.requestId).filter((id) => ids.includes(id)), ids }
        } finally {
            sys(() => {
                for (const entity of ["mantle.request.RequestParty", "mantle.request.Request"]) ec.entity.find(entity).condition("requestId", "in", ids).deleteAll()
                if (!hadGrant) ec.entity.find("moqui.security.ArtifactGroupMember").condition(grant).deleteAll()
            })
        }
    },
    then({ shown, ids }) {
        shown == [ids[1]]
    },
})

// SEC-BOS-108 (review): a contact's Calendar tab shows a party's busy times only when the user may reach the party
// (PartyReach.js visibleParties): another top-level organization's staff, whose person is in the shared directory, shows none
feature("a contact's calendar tab shows nothing for another organization's staff (SEC-BOS-108)", {
    when() {
        const create = (entity, fields) => call("create#" + entity, fields)
        const service = "ironstone.commons.ContactServices.get#ContactActivity"
        const grant = { artifactGroupId: "BOSS_COMMONS", artifactName: service, artifactTypeEnumId: "AT_SERVICE" }
        const hadGrant = one("moqui.security.ArtifactGroupMember", grant) != null
        const day = 86400000
        try {
            sys(() => {
                if (!hadGrant) create("moqui.security.ArtifactGroupMember", Object.assign({ inheritAuthz: "Y" }, grant))
                if (one("mantle.party.Party", { partyId: "BOSS_TEST_CAL_OTHERCO" })) return
                create("mantle.party.Party", { partyId: "BOSS_TEST_CAL_OTHERCO", partyTypeEnumId: "PtyOrganization", ownerPartyId: "BOSS_TEST_CAL_OTHERCO" })
                create("mantle.party.Organization", { partyId: "BOSS_TEST_CAL_OTHERCO", organizationName: "BOSS_TEST Calendar Other Company" })
                create("mantle.party.PartyRole", { partyId: "BOSS_TEST_CAL_OTHERCO", roleTypeId: "OrgInternal" })
                create("mantle.party.Party", { partyId: "BOSS_TEST_CAL_STAFF", partyTypeEnumId: "PtyPerson", ownerPartyId: "_NA_" })
                create("mantle.party.Person", { partyId: "BOSS_TEST_CAL_STAFF", firstName: "Olaf", lastName: "Othercompany" })
                create("mantle.party.PartyRelationship", { relationshipTypeEnumId: "PrtEmployee", fromPartyId: "BOSS_TEST_CAL_STAFF", fromRoleTypeId: "Employee",
                    toPartyId: "BOSS_TEST_CAL_OTHERCO", toRoleTypeId: "OrgEmployer", fromDate: new Date(0) })
                create("mantle.work.effort.WorkEffort", { workEffortId: "BOSS_TEST_CAL_EVENT", workEffortTypeEnumId: "WetEvent", workEffortName: "BOSS_TEST Olaf's offsite",
                    statusId: "WeInPlanning", ownerPartyId: "BOSS_TEST_CAL_STAFF", estimatedStartDate: new Date(Date.now() + 2 * day),
                    estimatedCompletionDate: new Date(Date.now() + 2 * day + 3600000) })
            })
            return as("joe.developer", () => ({ other: call(service, { partyId: "BOSS_TEST_CAL_STAFF", tab: "calendar" }).eventList || [],
                own: call(service, { partyId: "ORG_ZIZI_JD", tab: "calendar" }).eventList || [] }))
        } finally {
            sys(() => { if (!hadGrant) ec.entity.find("moqui.security.ArtifactGroupMember").condition(grant).deleteAll() })
        }
    },
    then({ other, own }) {
        other.length == 0
        Array.isArray(own)
    },
})

feature("a personal contact shows the Private banner with its book; an employee shows the read-only directory card", {
    when() {
        return { mary: detail(MARY), joe: detail("ORG_ZIZI_JD") }
    },
    then({ mary, joe }) {
        mary.errors == ""
        mary.output.includes("Private · in My Contacts")
        mary.output.includes("mary.doe@example.com")
        mary.output.includes("1956-04-12")
        mary.output.includes("Link to a directory party")
        mary.output.includes("Family")
        mary.output.includes("Prefers a call to an email.")
        joe.errors == ""
        joe.output.includes("Directory card")
        joe.output.includes("Biziwork Services")
        joe.output.includes("Manager: Bob Developer")
        joe.output.includes("Read only here: the employee record is in People.")
        // the chatter column beside the overview on the full screen
        joe.output.includes('id="ContactChatter"')
    },
})

feature("another user's personal contact is never available to john.doe: the record, its transitions and the palette", {
    when() {
        const record = detail(SAM)
        const inSplit = list({ scope: "all", text: "Sam" })
        // a write is refused by the one check of the contact (contactInfoStore, contactFavorite and the rest alike)
        const update = post("Contacts/ContactDetail/contactUpdate", { partyId: SAM, firstName: "Stolen" })
        const exported = post("Contacts/ContactDetail/contactExport", { partyId: SAM, format: "vcard" })
        const bulk = post("Contacts/List/bulkExport", { selectedPartyIds: `${SAM},${MARY}`, format: "vcard" })
        const peopleRows = (json) => ((json.groups || []).find((group) => group.group === "People") || { rows: [] }).rows.map((row) => String(row.url))
        const people = peopleRows(shellJson("shellSearch", { text: "Secret", groups: "People", limit: "20" }))
        const peopleByEmail = peopleRows(shellJson("shellSearch", { text: "pat.quinn@quinnco.example", groups: "People", limit: "20" }))
        return { record, inSplit, update, exported, bulk, people, peopleByEmail,
            sam: one("mantle.party.Person", { partyId: SAM }), samEmails: current("mantle.party.contact.PartyContactMechInfo", { partyId: SAM }).length,
            samInJohnsBook: current("mantle.party.contact.ContactBookParty", { partyId: SAM, contactBookId: "BOSS_DEMO_BOOK_JD" }).length }
    },
    then({ record, inSplit, update, exported, bulk, people, peopleByEmail, sam, samEmails, samInJohnsBook }) {
        record.status == 200
        record.output.includes("is not available")
        !record.output.includes("Sam Secret")
        !rowsOf(inSplit.output).includes(SAM)
        update.errors.includes("Contact BOSS_DEMO_PC_SAM not found")
        !exported.output.includes("BEGIN:VCARD")
        bulk.output.includes("Mary")
        !bulk.output.includes("Secret")
        people.length == 0
        peopleByEmail.filter((url) => url.includes(SAM)) == []
        peopleByEmail.filter((url) => url.includes(PAT)).length == 1
        sam.firstName == "Sam"
        samEmails == 2
        samInJohnsBook == 0
    },
})

feature("as Joe Developer: his own personal contact shows, john.doe's never do, and a directory party is read only", {
    when() {
        return as("joe.developer", () => {
            // each name found by its own search: the "all" list is paged, and the later apps' contacts fill its first page
            const all = ["Sam", "Mary", "Robin", "Tom"].flatMap((text) => rowsOf(list({ scope: "all", text }).output))
            const sam = detail(SAM)
            const mary = detail(MARY)
            const people = ((shellJson("shellSearch", { text: "Mary", groups: "People", limit: "20" }).groups || []).find((group) => group.group === "People")
                    || { rows: [] }).rows.map((row) => String(row.url))
            const bob = detail("ORG_ACME_BA")
            const edit = post("Contacts/ContactDetail/contactUpdate", { partyId: "ORG_ACME_BA", firstName: "Robert" })
            return { all, sam, mary, people, bob, edit }
        })
    },
    then({ all, sam, mary, people, bob, edit }) {
        all.includes(SAM)
        !all.includes(MARY)
        !all.includes(ROBIN)
        !all.includes(TOM)
        sam.output.includes("Sam Secret")
        sam.output.includes("Private · in My Contacts")
        mary.output.includes("is not available")
        people.filter((url) => url.includes(MARY)) == []
        bob.output.includes("Bob Acme")
        !bob.output.includes("ContactEditDialog")
        edit.errors.includes("You may not change contact ORG_ACME_BA")
        one("mantle.party.Person", { partyId: "ORG_ACME_BA" }).firstName == "Bob"
    },
})

feature("john.doe edits his personal contact Mary: an email with a purpose, a changed phone, names, a note, an organization and a relationship", {
    when() {
        const addEmail = post("Contacts/ContactDetail/contactInfoStore", { partyId: MARY, kind: "email", emailAddress: "mary.home@example.com", emailPurposeId: "EmailOther" })
        const link = "mantle.party.contact.PartyContactMech"
        const phoneId = current(link, { partyId: MARY, contactMechId: "BOSS_DEMO_PC_MARY_TN" })[0].partyContactMechId
        const changePhone = post("Contacts/ContactDetail/contactInfoStore", { partyId: MARY, kind: "phone", contactMechId: "BOSS_DEMO_PC_MARY_TN", partyContactMechId: phoneId,
            contactMechPurposeId: "PhoneMobile", phone: "+1 555 010 0162" })
        const purpose = "Contacts/ContactDetail/contactInfoPurpose"
        const email = { partyId: MARY, contactMechId: "BOSS_DEMO_PC_MARY_EM" }
        const billing = { ...email, contactMechPurposeId: "EmailBilling" }
        const addPurpose = post(purpose, billing)
        const oldIds = current(link, email).map(row => row.partyContactMechId)
        const billingId = current(link, billing)[0].partyContactMechId
        const removePurpose = post(purpose, { ...billing, partyContactMechId: billingId, remove: "true" })
        post(purpose, billing)
        const stale = post(purpose, { ...email, currentPeriodIds: JSON.stringify(oldIds), remove: "true" })
        const stalePurpose = post(purpose, { ...billing, partyContactMechId: billingId, remove: "true" })
        const successor = current(link, billing)[0].partyContactMechId
        const mismatch = post(purpose, { ...email, contactMechPurposeId: "EmailPrimary", partyContactMechId: successor, remove: "true" })
        post(purpose, { ...billing, partyContactMechId: successor, remove: "true" })
        const names = post("Contacts/List/contactUpdate", { partyId: MARY, nickname: "Mom", comments: "Call on Sundays after lunch." })
        const note = post("Contacts/ContactDetail/contactNote", { partyId: MARY, noteText: "Birthday dinner at the Elm Street place." })
        const org = post("Contacts/ContactDetail/contactOrganization", { partyId: MARY, organizationPartyId: PIPES, jobTitle: "Bookkeeper" })
        const rel = post("Contacts/ContactDetail/contactRelationshipAdd", { partyId: MARY, otherPartyId: ROBIN, relationshipTypeEnumId: "PrtFriend", direction: "to" })
        // a directory party may not be related to a personal contact
        const badRel = post("Contacts/ContactDetail/contactRelationshipAdd", { partyId: "ORG_ACME_BA", otherPartyId: MARY, relationshipTypeEnumId: "PrtFriend", direction: "to" })
        const shown = detail(MARY)
        const expired = detail(MARY, { showExpired: "Y" })
        const infos = current("mantle.party.contact.PartyContactMechInfo", { partyId: MARY })
        const phones = current("mantle.party.contact.PartyContactMechTelecomNumber", { partyId: MARY })
        return { addEmail, changePhone, addPurpose, removePurpose, billingId, successor, stale, stalePurpose, mismatch,
            names, note, org, rel, badRel, shown, expired, infos, phones,
            person: one("mantle.party.Person", { partyId: MARY }), party: one("mantle.party.Party", { partyId: MARY }),
            relRows: current("mantle.party.PartyRelationship", { fromPartyId: MARY, toPartyId: ROBIN, relationshipTypeEnumId: "PrtFriend" }),
            orgRows: current("mantle.party.PartyRelationship", { fromPartyId: MARY, toPartyId: PIPES, relationshipTypeEnumId: "PrtContact" }) }
    },
    then({ addEmail, changePhone, addPurpose, removePurpose, billingId, successor, stale, stalePurpose, mismatch,
        names, note, org, rel, badRel, shown, expired, infos, phones, person, party, relRows, orgRows }) {
        addEmail.errors == ""
        changePhone.errors == ""
        addPurpose.errors == ""
        removePurpose.errors == ""
        successor != billingId
        stale.errors.includes("Contact information changed")
        stalePurpose.errors.includes("Contact information changed")
        mismatch.errors.includes("Contact information changed")
        infos.some(info => info.contactMechId === "BOSS_DEMO_PC_MARY_EM" && info.contactMechPurposeId === "EmailPrimary")
        names.errors == ""
        note.errors == ""
        org.errors == ""
        rel.errors == ""
        badRel.errors.includes("cannot be related to one of your personal contacts")
        infos.some((info) => info.infoString === "mary.home@example.com" && info.contactMechPurposeId === "EmailOther")
        !infos.some((info) => info.contactMechId === "BOSS_DEMO_PC_MARY_EM" && info.contactMechPurposeId === "EmailBilling")
        phones.length == 1
        phones[0].contactNumber == "010-0162"
        phones[0].contactMechPurposeId == "PhoneMobile"
        person.nickname == "Mom"
        party.comments == "Call on Sundays after lunch."
        relRows.length == 1
        orgRows.length == 1
        orgRows[0].relationshipName == "Bookkeeper"
        shown.output.includes("mary.home@example.com")
        shown.output.includes("Birthday dinner at the Elm Street place.")
        shown.output.includes("Bookkeeper · Pipes and Sons")
        shown.output.includes("Friend of Robin Fischer")
        expired.output.includes("Hide expired")
        expired.output.includes("+1 555 010-0161")
    },
})

// Big-Reviews1 6.11 (Easy-Wins C2-8): an expired purpose of Mary's email comes back by its period, for her owner; another user
// is refused with the same parameters, and a period that is current is refused as changed
feature("john.doe restores Mary's expired billing email by its period; joe.developer may not; a current period is refused", {
    when() {
        const link = "mantle.party.contact.PartyContactMech"
        const billing = { partyId: MARY, contactMechId: "BOSS_DEMO_PC_MARY_EM", contactMechPurposeId: "EmailBilling" }
        const ended = sys(() => Array.from(ec.entity.find(link).condition(billing).orderBy("-fromDate").list()))[0]
        const restore = { partyId: MARY, contactMechId: billing.contactMechId, partyContactMechId: ended.partyContactMechId }
        const other = as("joe.developer", () => post("Contacts/ContactDetail/contactInfoRestore", restore))
        const restored = post("Contacts/ContactDetail/contactInfoRestore", restore)
        const again = post("Contacts/ContactDetail/contactInfoRestore", { ...restore, partyContactMechId: current(link, billing)[0]?.partyContactMechId })
        return { other, restored, again, back: current(link, billing) }
    },
    then({ other, restored, again, back }) {
        other.errors != ""
        restored.errors == ""
        back.length == 1
        again.errors.includes("Contact information changed")
    },
})

feature("the contact info shows each kind's primary first, as Mantle's get#PartyContactInfo has it, with a phone of the primary address; never to another user", {
    when() {
        const ID = "BOSS_TEST_PRIMARY"
        sys(() => {
            if (!one("mantle.party.Party", { partyId: ID })) {
                const create = (entityName, fields) => call("create#" + entityName, fields)
                create("mantle.party.Party", { partyId: ID, pseudoId: ID, partyTypeEnumId: "PtyPerson", privateOwnerUserId: "EX_JOHN_DOE", disabled: "N" })
                create("mantle.party.Person", { partyId: ID, firstName: "Prim", lastName: "Ary" })
                const mech = (id, type, info) => create("mantle.party.contact.ContactMech", { contactMechId: id, contactMechTypeEnumId: type, infoString: info || null })
                const pcm = (id, purpose, fromDate) => create("mantle.party.contact.PartyContactMech", { partyId: ID, contactMechId: id,
                    contactMechPurposeId: purpose, fromDate })
                // the other email first, the primary one after it
                mech("BOSS_TEST_PRIM_EM2", "CmtEmailAddress", "prim.other@example.com")
                pcm("BOSS_TEST_PRIM_EM2", "EmailOther", "2026-10-01 09:00:00")
                mech("BOSS_TEST_PRIM_EM1", "CmtEmailAddress", "prim.main@example.com")
                pcm("BOSS_TEST_PRIM_EM1", "EmailPrimary", "2026-10-02 09:00:00")
                // a phone only through the primary address
                mech("BOSS_TEST_PRIM_TN", "CmtTelecomNumber")
                create("mantle.party.contact.TelecomNumber", { contactMechId: "BOSS_TEST_PRIM_TN", countryCode: "1", areaCode: "555", contactNumber: "010-0199" })
                mech("BOSS_TEST_PRIM_PA2", "CmtPostalAddress")
                create("mantle.party.contact.PostalAddress", { contactMechId: "BOSS_TEST_PRIM_PA2", address1: "9 Side Road", city: "Springfield", countryGeoId: "USA" })
                pcm("BOSS_TEST_PRIM_PA2", "PostalHome", "2026-10-01 09:00:00")
                mech("BOSS_TEST_PRIM_PA1", "CmtPostalAddress")
                create("mantle.party.contact.PostalAddress", { contactMechId: "BOSS_TEST_PRIM_PA1", address1: "1 Main Street", city: "Springfield", countryGeoId: "USA",
                    telecomContactMechId: "BOSS_TEST_PRIM_TN", accessCode: "DOOR-5512" })
                pcm("BOSS_TEST_PRIM_PA1", "PostalPrimary", "2026-10-02 09:00:00")
            }
        })
        // the service as the screen calls it (its explicit personal-contact condition holds with authorization off too), and the screen
        const rec = sys(() => call("ironstone.commons.ContactServices.get#ContactRecord", { partyId: ID }))
        const shown = detail(ID)
        const joe = as("joe.developer", () => ({ rec: sys(() => call("ironstone.commons.ContactServices.get#ContactRecord", { partyId: ID })), shown: detail(ID) }))
        return { rec, shown, joe }
    },
    then({ rec, shown, joe }) {
        rec.found
        rec.contactMechList.filter((mech) => mech.kind === "email").map((mech) => mech.value) == ["prim.main@example.com", "prim.other@example.com"]
        rec.contactMechList.find((mech) => mech.value === "prim.main@example.com").isPrimary
        !rec.contactMechList.find((mech) => mech.value === "prim.other@example.com").isPrimary
        rec.contactMechList.find((mech) => mech.kind === "phone").value == "+1 555 010-0199"
        rec.contactMechList.find((mech) => mech.kind === "phone").isPrimary
        rec.contactMechList.find((mech) => mech.kind === "phone").readOnly
        rec.contactMechList.find((mech) => mech.kind === "phone").purposeText == "Of the primary address"
        rec.addressList.map((address) => address.address1) == ["1 Main Street", "9 Side Road"]
        rec.addressList[0].isPrimary
        // the one with a door code says so in its form, with the box that removes it, and neither says which
        rec.addressList.map((address) => address.accessCodeIsSet) == [true, false]
        shown.output.split("(one is on file)").length == 2 && shown.output.split("Remove the door or gate code").length == 2
        !JSON.stringify([rec, shown.output]).includes("DOOR-5512")
        rec.record.primaryEmail == "prim.main@example.com"
        shown.status == 200
        !shown.broken
        shown.output.indexOf("prim.main@example.com") < shown.output.indexOf("prim.other@example.com")
        shown.output.indexOf("1 Main Street") < shown.output.indexOf("9 Side Road")
        shown.output.includes("text-weight-medium")
        shown.output.includes("+1 555 010-0199")
        !joe.rec.found
        joe.rec.contactMechList == null
        joe.shown.output.includes("is not available")
        !joe.shown.output.includes("prim.main@example.com")
    },
})

// the record's contact info has a qvt link template and its tui twin (template/ContactRecord.xml): the terminal shows the
// address, not the kind and purpose alone; and the personal contact's banner is a box it shows, not a placeholder
// (R:C2-3), and the header's actions and the tabs are there too (small faults 8) (its one tui render)
feature("in the terminal the contact info shows each address beside its kind, and the Private banner", {
    when() {
        const str = ec.screen.makeTest().rootScreen(webroot).renderMode("tui").render("apps/Commons/Contacts/ContactDetail", { partyId: MARY }, null)
        ec.message.clearErrors()
        const output = String(str.output || "")
        const walk = (node) => !node || typeof node !== "object" ? [] : [node].concat(...(Array.isArray(node) ? node : node.c || []).map(walk))
        const banner = walk(JSON.parse(output)).find((node) => node.t === "box" && node.type === "info"
            && walk(node).some((inner) => inner.t === "text" && inner.text === "Private · in My Contacts"))
        return { output, banner }
    },
    then({ output, banner }) {
        !/Error rendering|Exception in render/.test(output)
        output.includes('"t":"text","text":"mary.doe@example.com"')
        banner != null
        // the header's actions and the tabs the browser draws have their terminal twins (small faults 8): the open tab as text,
        // the others as links, Email and Quick create's New event on the contact
        output.includes('"t":"text","text":"[Overview]"')
        /"t":"link","text":"Activity","url":"[^"]*tab=activity/.test(output)
        /"t":"link","text":"Email","url":"[^"]*Compose\?to=mary\.doe%40example\.com/.test(output)
        /"t":"link","text":"New event","url":"[^"]*QuickCreate\?kind=event&recordEntity=mantle\.party\.Party/.test(output)
    },
})

feature("john.doe as a contact admin edits a directory party; the star of his default book", {
    when() {
        const add = post("Contacts/ContactDetail/contactInfoStore", { partyId: PAT, kind: "web", webAddress: "quinnco.example", webPurposeId: "WebUrlPrimary" })
        const unstar = post("Contacts/ContactDetail/contactFavorite", { partyId: MARY, contactBookId: "BOSS_DEMO_BOOK_JD", isFavorite: "N" })
        const star = post("Contacts/ContactDetail/contactFavorite", { partyId: PAT, contactBookId: "BOSS_DEMO_BOOK_JD", isFavorite: "Y" })
        return { add, unstar, star, web: current("mantle.party.contact.PartyContactMechInfo", { partyId: PAT, contactMechTypeEnumId: "CmtWebAddress" }),
            mary: current("mantle.party.contact.ContactBookParty", { partyId: MARY, contactBookId: "BOSS_DEMO_BOOK_JD" })[0],
            pat: current("mantle.party.contact.ContactBookParty", { partyId: PAT, contactBookId: "BOSS_DEMO_BOOK_JD" })[0] }
    },
    then({ add, unstar, star, web, mary, pat }) {
        add.errors == ""
        web.length == 1
        web[0].infoString == "https://quinnco.example"
        unstar.errors == ""
        star.errors == ""
        mary.isFavorite == "N"
        pat.isFavorite == "Y"
    },
})

feature("the contact record cannot remove a later membership with an old book link", {
    when() {
        const key = { partyId: "ORG_ACME_SA", contactBookId: "BOSS_DEMO_BOOK_TEAM" }
        const selected = () => current("mantle.party.contact.ContactBookParty", key)[0]?.contactBookPartyId
        const add = () => post("Contacts/ContactDetail/contactBooks", key)
        const remove = contactBookPartyId => post("Contacts/ContactDetail/contactBooks", { ...key, contactBookPartyId, remove: "Y" })
        add()
        const old = selected()
        remove(old)
        add()
        const next = selected()
        const stale = remove(old)
        const after = selected()
        remove(next)
        return { old, next, stale, after, left: selected() }
    },
    then(r) {
        !!r.old && !!r.next && r.old !== r.next
        r.stale.errors == ""
        r.after === r.next
        r.left == null
    },
})

feature("bulk actions: add to a group and a book (a personal contact stays out of a shared book), remove from the book", {
    when() {
        const toGroup = post("Contacts/List/bulkAddToGroup", { selectedPartyIds: `${TOM},${PIPES}`, toGroupId: "BOSS_DEMO_GRP_FRIENDS" })
        const toBook = post("Contacts/List/bulkAddToBook", { selectedPartyIds: `ORG_ACME_SA,${TOM}`, contactBookId: "BOSS_DEMO_BOOK_TEAM" })
        const sheldonIn = current("mantle.party.contact.ContactBookParty", { partyId: "ORG_ACME_SA", contactBookId: "BOSS_DEMO_BOOK_TEAM" }).length
        const removed = post("Contacts/List/bulkRemoveFromBook", { selectedPartyIds: "ORG_ACME_SA", contactBookId: "BOSS_DEMO_BOOK_TEAM" })
        const nothing = post("Contacts/List/bulkAddToBook", { selectedPartyIds: "", contactBookId: "BOSS_DEMO_BOOK_TEAM" })
        return { toGroup, toBook, sheldonIn, removed, nothing,
            friends: sys(() => Array.from(ec.entity.find("mantle.party.contact.ContactBookGroupParty").condition("contactBookGroupId", "BOSS_DEMO_GRP_FRIENDS").list())).map((row) => row.partyId),
            tomInTeam: current("mantle.party.contact.ContactBookParty", { partyId: TOM, contactBookId: "BOSS_DEMO_BOOK_TEAM" }).length,
            sheldonAfter: current("mantle.party.contact.ContactBookParty", { partyId: "ORG_ACME_SA", contactBookId: "BOSS_DEMO_BOOK_TEAM" }).length,
            ungrouped: rowsOf(list({ scope: "ungrouped" }).output) }
    },
    then({ toGroup, toBook, sheldonIn, removed, nothing, friends, tomInTeam, sheldonAfter, ungrouped }) {
        toGroup.errors == ""
        friends.includes(TOM)
        friends.includes(PIPES)
        toBook.errors == ""
        sheldonIn == 1
        tomInTeam == 0
        removed.errors == ""
        sheldonAfter == 0
        nothing.errors.includes("Select one or more contacts first")
        !ungrouped.includes(TOM)
    },
})

feature("export vCard and CSV of the selected contacts, and a contact's vCard", {
    when() {
        const vcard = post("Contacts/List/bulkExport", { selectedPartyIds: `${MARY},${ROBIN}`, format: "vcard" })
        const csv = post("Contacts/List/bulkExport", { selectedPartyIds: `${MARY},${ROBIN},ORG_ACME_BA`, format: "csv" })
        const single = post("Contacts/ContactDetail/contactExport", { partyId: MARY, format: "vcard" })
        return { vcard, csv, single }
    },
    then({ vcard, csv, single }) {
        vcard.status == 200
        vcard.output.split("BEGIN:VCARD").length == 3
        vcard.output.includes("FN:Mary Doe")
        vcard.output.includes("robin.fischer@example.org")
        csv.output.startsWith("First Name,")
        csv.output.includes("Mary,")
        csv.output.includes("bob.acme@test.com")
        csv.output.split("\r\n").filter((line) => line).length == 4
        single.output.includes("FN:Mary Doe")
        single.output.split("BEGIN:VCARD").length == 2
    },
})

feature("merge two from the list goes to the compare; it takes exactly two", {
    when() {
        const three = post("Contacts/List/bulkMerge", { selectedPartyIds: `${PAT},${PATRICIA},${MARY}` })
        const two = post("Contacts/List/bulkMerge", { selectedPartyIds: `${PAT},${PATRICIA}` })
        return { three, two }
    },
    then({ three, two }) {
        three.errors.includes("Select exactly two contacts to merge")
        two.errors == ""
        // on to Contacts/Compare (a redirect here; the client follows the answer's screenUrl)
        two.status == 302
    },
})

feature("New contact from Contacts (quick create with openAfter) makes a personal contact and opens it; Link to a directory party shares it", {
    when() {
        const made = post("QuickCreate/createContact", { partyTypeEnumId: "PtyPerson", contactName: "Lena Link", emailAddress: "lena@link.example",
            contactBookId: "BOSS_DEMO_BOOK_JD", openAfter: "Y" })
        const partyId = made.json.partyId
        const before = one("mantle.party.Party", { partyId })
        const joeBefore = as("joe.developer", () => detail(partyId).output.includes("is not available"))
        const linked = post("Contacts/ContactDetail/contactLink", { partyId })
        const after = one("mantle.party.Party", { partyId })
        const joeAfter = as("joe.developer", () => detail(partyId).output.includes("Lena Link"))
        const notMine = post("Contacts/ContactDetail/contactLink", { partyId: "ORG_ACME_BA" })
        return { made, partyId, before, joeBefore, linked, after, joeAfter, notMine,
            role: one("mantle.party.PartyRole", { partyId, roleTypeId: "Contact" }) }
    },
    then({ made, partyId, before, joeBefore, linked, after, joeAfter, notMine, role }) {
        made.errors == ""
        // the Contacts split's path from the resolver (the shell opens it at its /qapps address), not a literal /qapps URL
        made.json.screenUrl == `/Contacts/List?partyId=${partyId}`
        before.privateOwnerUserId == "EX_JOHN_DOE"
        joeBefore
        linked.errors == ""
        after.privateOwnerUserId == null
        role != null
        joeAfter
        notMine.errors.includes("Only your own personal contact can be linked to the directory")
    },
})

feature("Link to a directory party asks for a recent sign-in when the personal contact has a bank account, which it takes along; not when only the directory party has", {
    when() {
        const make = (contactName) => post("QuickCreate/createContact", { partyTypeEnumId: "PtyPerson", contactName, contactBookId: "BOSS_DEMO_BOOK_JD" }).json.partyId
        const account = (ownerPartyId) => sys(() => ec.service.sync().name("mantle.account.PaymentMethodServices.create#BankAccount").parameters({ ownerPartyId,
            bankName: "Own Bank", routingNumber: "021000021", accountNumber: "0700800900", typeEnumId: "BatChecking" }).call()).paymentMethodId
        const vendor = sys(() => ec.service.sync().name("mantle.party.PartyServices.create#Person").parameters({ firstName: "Vera", lastName: "Vendor",
            roleTypeId: "Supplier" }).call()).partyId
        const [plain, paid] = ["Plain Personal", "Paid Personal"].map(make)
        const paymentMethodIds = [vendor, paid].map(account)
        const page = (mode, partyId) => {
            const str = ec.screen.makeTest().rootScreen(commons).renderMode(mode).render("Contacts/ContactDetail", { partyId }, null)
            ec.message.clearErrors()
            return String(str.output || "")
        }
        const link = (partyId) => post("Contacts/ContactDetail/contactLink", { partyId, targetPartyId: vendor }).errors
        try {
            const forms = [plain, paid].map((partyId) => /<form[^>]*contactLink[^>]* data-recent-auth/.test(page("html", partyId)))
            signedInAgo(6)
            const terminals = [plain, paid].map((partyId) => page("tui", partyId).includes("needs a sign-in of the last five minutes"))
            const refused = link(paid), kept = one("mantle.party.Party", { partyId: paid }).disabled
            const linked = link(plain)
            login("john.doe")
            return { forms, terminals, refused, kept, linked, recent: link(paid) }
        } finally {
            login("john.doe")
            sys(() => { for (const name of ["BankAccount", "PaymentMethod"]) for (const paymentMethodId of paymentMethodIds)
                ec.entity.find("mantle.account.method." + name).condition({ paymentMethodId }).deleteAll() })
        }
    },
    then({ forms, terminals, refused, kept, linked, recent }) {
        forms == [false, true] && terminals == [false, true]
        refused.includes("Confirm it is you") && kept != "Y"
        linked == "" && recent == ""
    },
})

feature("a photo for a contact: an image is its face image, shown as the avatar, a new one takes its place and Remove takes it away; another file and another user are refused", {
    when() {
        const png = "\u0089PNG\r\n\u001a\n fake image bytes for the spec"
        const faces = (partyId) => sys(() => Array.from(ec.entity.find("mantle.party.PartyContent").condition("partyId", partyId)
                .condition("partyContentTypeEnumId", "PcntFaceImage").list()))
        const avatar = (partyId) => ec.screen.makeTest().rootScreen(commons).render("Contacts/ContactDetail/contactAvatar", { partyId }, null).status
        const before = detail(MARY).output
        const uploaded = post("Contacts/ContactDetail/contactAvatarUpload", { partyId: ROBIN, contentFile: uploadedFile("robin.png", png, "image/png", true) })
        const firstId = (faces(ROBIN)[0] || {}).partyContentId
        const changed = post("Contacts/ContactDetail/contactAvatarUpload", { partyId: ROBIN, contentFile: uploadedFile("robin-new.jpg", "\u00ff\u00d8\u00ff fake image bytes for the spec", "image/jpeg", true) })
        const after = faces(ROBIN)
        // the file is served inline by its name: only an image's name and type
        const svg = post("Contacts/ContactDetail/contactAvatarUpload", { partyId: ROBIN, contentFile: uploadedFile("robin.svg", "<svg/>", "image/svg+xml") })
        const page = post("Contacts/ContactDetail/contactAvatarUpload", { partyId: ROBIN, contentFile: uploadedFile("robin.html", png, "image/png", true) })
        const imageStatus = avatar(ROBIN), noImageStatus = avatar(MARY), hiddenStatus = avatar(SAM)
        ec.message.clearErrors()
        const shown = detail(ROBIN)
        const row = list({ scope: "mine" }).output
        // Joe Developer: john.doe's personal contact is not found, a directory party is not his to change, and no photo dialog for it
        const joe = as("joe.developer", () => ({ robin: post("Contacts/ContactDetail/contactAvatarUpload", { partyId: ROBIN, contentFile: uploadedFile("x.png", png, "image/png", true) }),
            bob: post("Contacts/ContactDetail/contactAvatarUpload", { partyId: "ORG_ACME_BA", contentFile: uploadedFile("x.png", png, "image/png", true) }), bobPage: detail("ORG_ACME_BA").output }))
        const kept = faces(ROBIN).length
        const removed = post("Contacts/ContactDetail/contactAvatarRemove", { partyId: ROBIN })
        return { before, uploaded, firstId, changed, after, svg, page, imageStatus, noImageStatus, hiddenStatus, shown, row, joe, kept, removed,
            gone: faces(ROBIN).length, goneStatus: avatar(ROBIN), afterRemove: detail(ROBIN).output }
    },
    then({ before, uploaded, firstId, changed, after, svg, page, imageStatus, noImageStatus, hiddenStatus, shown, row, joe, kept, removed, gone, goneStatus, afterRemove }) {
        // no photo yet: the More menu offers to add one
        before.includes('id="ContactPhotoDialog"')
        before.includes("Add a photo")
        uploaded.errors == ""
        firstId != null
        changed.errors == ""
        after.length == 1
        after[0].partyContentId != firstId
        after[0].description == "robin-new.jpg"
        svg.errors.includes("Choose an image file")
        page.errors.includes("Choose an image file")
        imageStatus == 200
        noImageStatus == 404
        hiddenStatus == 404
        // with the id of the photo there is, so that the page shows the new one and not the one it has
        shown.output.includes(`contactAvatar?partyId=BOSS_DEMO_PC_ROBIN&amp;v=${after[0].partyContentId}`)
        shown.output.includes("Change photo")
        shown.output.includes("contactAvatarRemove")
        row.includes(`contactAvatar?partyId=BOSS_DEMO_PC_ROBIN&amp;v=${after[0].partyContentId}`)
        joe.robin.errors.includes("not found")
        joe.bob.errors.includes("You may not change contact ORG_ACME_BA")
        !joe.bobPage.includes('id="ContactPhotoDialog"')
        kept == 1
        removed.errors == ""
        gone == 0
        goneStatus == 404
        !afterRemove.includes("contactAvatar?partyId=BOSS_DEMO_PC_ROBIN")
        afterRemove.includes("Add a photo")
    },
})

// A directory party with history is disabled, not removed: Mantle's rule (mr-mantle test/party/Contacts.spec.js, delete#Contact), not
// checked again here; Pat Quinn stays for ContactsDuplicates.
feature("delete: john.doe's personal contact goes; his own party and another user's contact stay", {
    when() {
        const self = post("Contacts/List/bulkDelete", { selectedPartyIds: "EX_JOHN_DOE" })
        const deleted = post("Contacts/List/bulkDelete", { selectedPartyIds: `${TOM},${SAM}`, partyId: TOM }, "tui")
        const mine = rowsOf(list({ scope: "mine" }).output)
        return { self, deleted, mine, tom: one("mantle.party.Party", { partyId: TOM }), sam: one("mantle.party.Party", { partyId: SAM }),
            john: one("mantle.party.Party", { partyId: "EX_JOHN_DOE" }), tomBooks: current("mantle.party.contact.ContactBookParty", { partyId: TOM }).length }
    },
    then({ self, deleted, mine, tom, sam, john, tomBooks }) {
        self.errors == ""
        john.disabled != "Y"
        deleted.errors == ""
        // the list drawn in place does not go on asking for the contact that was open
        deleted.json.screenParameters.partyId === ""
        // nothing refers to Tom: removed
        tom == null
        tomBooks == 0
        sam.disabled != "Y"
        !mine.includes(TOM)
    },
})

// Print (design §18 Print documents, html-print): the record's Print is a printed contact card, the list's a contact sheet of the
// find; another user's personal contact prints as not available.
function printed(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("html-print").render(path, parameters || {}, null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output }
}
feature("Print: Mary Doe's contact card and the contact sheet of the find; another user's personal contact is not printed", {
    when() {
        return { card: printed("apps/Commons/Contacts/ContactDetail", { partyId: "BOSS_DEMO_PC_MARY" }),
            sheet: printed("apps/Commons/Contacts/List", { find: "Y", scope: "all", text: "Bob" }),
            record: render("apps/Commons/Contacts/ContactDetail", { partyId: "BOSS_DEMO_PC_MARY" }),
            list: render("apps/Commons/Contacts/List", { find: "Y", scope: "all" }),
            stranger: as("joe.developer", () => printed("apps/Commons/Contacts/ContactDetail", { partyId: "BOSS_DEMO_PC_MARY" })) }
    },
    then({ card, sheet, record, list, stranger }) {
        card.status == 200
        card.errors == ""
        card.output.includes("Mary Doe")
        card.output.includes("mary.doe@example.com")
        card.output.includes("12 Elm Street<br>Springfield, IL 62701")
        card.output.includes("Prefers a call to an email.")
        card.output.includes("My Contacts · Family")
        // a printed card has no actions
        !card.output.includes("contactFavorite")
        sheet.status == 200
        sheet.output.includes("Bob Developer")
        sheet.output.includes("bob.developer@test.com")
        sheet.output.includes("Biziwork Services")
        !sheet.output.includes("Mary Doe")
        // each Print is a screen link to the print view in a new window, not a literal /apps URL
        const recordPrint = linkTo(record.output, "Commons/Contacts/ContactDetail")
        recordPrint.includes("renderMode=html-print") && recordPrint.includes("partyId=BOSS_DEMO_PC_MARY")
        recordPrint.includes('target="_blank"')
        const listPrint = linkTo(list.output, "Commons/Contacts/List")
        listPrint.includes("renderMode=html-print") && listPrint.includes("find=Y") && listPrint.includes("scope=all")
        listPrint.includes('target="_blank"')
        !stranger.output.includes("mary.doe@example.com")
        stranger.output.includes("This contact is not available")
    },
})

feature("a contact admin neither makes nor ends a staff relationship of an internal organization, nor changes the organization; Admin's settings manager does (SEC-BOS-89)", {
    allowMessageErrors: true,
    when() {
        // Joe Developer as a contact admin for the moment
        sys(() => call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_CONTACT_ADMIN", userId: "ORG_ZIZI_JD", fromDate: ec.user.nowTimestamp }))
        try {
            return as("joe.developer", () => ({
                staffAdd: post("Contacts/ContactDetail/contactRelationshipAdd", { partyId: "ORG_ACME_BA", otherPartyId: "ORG_ZIZI_SERVICES",
                    relationshipTypeEnumId: "PrtEmployee", direction: "to" }),
                staffEnd: post("Contacts/ContactDetail/contactOrganization", { partyId: "ORG_ZIZI_JD", partyRelationshipId: "ORG_ZIZI_JD_EMP", thruNow: "true" }),
                // the title of an employee of an internal organization, by the organization, and the organization structure
                staffTitle: post("Contacts/ContactDetail/contactOrganization", { partyId: "ORG_ZIZI_JD", organizationPartyId: "ORG_ZIZI_SERVICES", jobTitle: "Renamed" }),
                rollup: post("Contacts/ContactDetail/contactRelationshipAdd", { partyId: "ORG_ACME", otherPartyId: "ORG_ZIZI_SERVICES",
                    relationshipTypeEnumId: "PrtOrgRollup", direction: "to" }),
                orgUpdate: post("Contacts/ContactDetail/contactUpdate", { partyId: "ORG_ZIZI_SERVICES", organizationName: "Biziwork Renamed" }),
                // an ordinary relationship stays the contact admin's
                friend: post("Contacts/ContactDetail/contactRelationshipAdd", { partyId: "ORG_ACME_BA", otherPartyId: "ORG_ZIZI_JD",
                    relationshipTypeEnumId: "PrtFriend", direction: "to" }),
                employment: one("mantle.party.PartyRelationship", { partyRelationshipId: "ORG_ZIZI_JD_EMP" }),
                madeStaff: current("mantle.party.PartyRelationship", { fromPartyId: "ORG_ACME_BA", toPartyId: "ORG_ZIZI_SERVICES", relationshipTypeEnumId: "PrtEmployee" }).length,
                name: one("mantle.party.Organization", { partyId: "ORG_ZIZI_SERVICES" }).organizationName
            }))
        } finally {
            sys(() => {
                ec.entity.find("moqui.security.UserGroupMember").condition({ userGroupId: "BOSS_CONTACT_ADMIN", userId: "ORG_ZIZI_JD" }).deleteAll()
                ec.entity.find("mantle.party.PartyRelationship").condition({ fromPartyId: "ORG_ACME_BA", toPartyId: "ORG_ZIZI_JD", relationshipTypeEnumId: "PrtFriend" }).deleteAll()
            })
        }
    },
    then({ staffAdd, staffEnd, staffTitle, rollup, orgUpdate, friend, employment, madeStaff, name }) {
        staffAdd.errors.includes("made in Admin")
        staffTitle.errors.includes("changed in Admin")
        employment.relationshipName != "Renamed"
        rollup.errors.includes("made in Admin")
        madeStaff == 0
        staffEnd.errors.includes("changed in Admin")
        employment.thruDate == null
        orgUpdate.errors.includes("You may not change contact ORG_ZIZI_SERVICES")
        name == "Biziwork Services"
        friend.errors == ""
    },
})

feature("a settings manager of the organization, not ADMIN, changes an internal organization's record in Commons; of another organization not (SEC-BOS-89)", {
    allowMessageErrors: true,
    when() {
        // Joe Developer (of Biziwork Services) as a contact admin and a configuration administrator for the moment
        sys(() => {
            call("create#moqui.security.UserGroup", { userGroupId: "BOSS_TEST_SETTINGS", description: "Spec settings managers" })
            call("create#moqui.security.UserGroupPermission", { userGroupId: "BOSS_TEST_SETTINGS", userPermissionId: "ADMIN_SETTINGS_MANAGE", fromDate: 0 })
            for (const userGroupId of ["BOSS_TEST_SETTINGS", "BOSS_CONTACT_ADMIN"])
                call("create#moqui.security.UserGroupMember", { userGroupId, userId: "ORG_ZIZI_JD", fromDate: 0 })
        })
        try {
            return as("joe.developer", () => ({
                own: post("Contacts/ContactDetail/contactUpdate", { partyId: "ORG_ZIZI_SERVICES", organizationName: "Biziwork Services" }),
                other: post("Contacts/ContactDetail/contactUpdate", { partyId: "ORG_ZIZI_HR", organizationName: "Biziwork HR renamed" })
            }))
        } finally {
            sys(() => {
                ec.entity.find("moqui.security.UserGroupMember").condition("userId", "ORG_ZIZI_JD").condition("userGroupId", "in", ["BOSS_TEST_SETTINGS", "BOSS_CONTACT_ADMIN"]).deleteAll()
                ec.entity.find("moqui.security.UserGroupPermission").condition("userGroupId", "BOSS_TEST_SETTINGS").deleteAll()
                ec.entity.find("moqui.security.UserGroup").condition("userGroupId", "BOSS_TEST_SETTINGS").deleteAll()
            })
        }
    },
    then({ own, other }) {
        own.errors == ""
        other.errors != ""
        one("mantle.party.Organization", { partyId: "ORG_ZIZI_HR" }).organizationName != "Biziwork HR renamed"
    },
})

// Big-Reviews1 6.11 (Easy-Wins D-13): an address form's city from its postal code, from the local Geo data (public reference
// data any signed-in user reads): a code with one place fills it, a code with two places or none leaves the city as typed
feature("the city of a postal code with one place comes back for the address form; two places or none give nothing", {
    when() {
        const make = (entityName, fields) => sys(() => ec.entity.makeValue(entityName).setAll(fields).createOrUpdate())
        const code = (geoId, normalizedCode, places) => {
            make("moqui.basic.Geo", { geoId, geoTypeEnumId: "GEOT_POSTAL_CODE", geoName: normalizedCode })
            make("moqui.basic.GeoPostalCode", { geoId, countryGeoId: "USA", normalizedCode, displayCode: normalizedCode, granularityEnumId: "GPG_FULL",
                sourceKey: "CENSUS_ZCTA" })
            make("moqui.basic.GeoPoint", { geoPointId: geoId + "_P", geoPointTypeEnumId: "GPT_GEO_REFERENCE", latitude: 40.76, longitude: -111.89 })
            make("moqui.basic.GeoPointAssoc", { geoId, geoPointId: geoId + "_P", pointRoleEnumId: "GPR_REPRESENTATIVE", precisionEnumId: "GPP_POSTAL_AREA",
                dataSetId: "CENSUS_ZCTA", edition: "2026", priority: 10, fromDate: ec.user.nowTimestamp })
            for (const [index, placeName] of places.entries())
                make("moqui.basic.GeoPostalCodePlace", { geoId, sourceKey: "GN_POSTAL", placeName, sequenceNum: index + 1 })
        }
        code("USA_Z_SPEC_84199", "84199", ["Salt Lake City"])
        code("USA_Z_SPEC_84198", "84198", ["Murray", "Midvale"])
        sys(() => ec.cache.getCache("maps.postal.lookup").clear())
        const city = postalCode => as("joe.developer", () => post("Contacts/ContactDetail/contactPostalCity", { countryGeoId: "USA", postalCode }).output)
        return { one: city("84199"), two: city("84198"), none: city("84197") }
    },
    then({ one, two, none }) {
        one == "Salt Lake City"
        two == ""
        none == ""
    },
})
