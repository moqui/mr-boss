// Comms Consent (screen/Comms/Consent/List.xml and Contact.xml, template/ConsentRecord.xml, service/ironstone/comms/ConsentServices.xml;
// design-drawers-commons.md §16 Consent; impl-drawers-commons.md M11) and the Consent tab of the contact record
// (template/ContactRecord.xml, §6 ContactDetail), on the consent demo (data/demo/12CalendarChatAndConsent.xml): the registry with its
// rows, chips and filters, the export of every match and of one contact's history for a data request, recording a consent with
// evidence (allowSolicitation following it), withdrawing it, unsubscribing and subscribing a contact with the note of the
// request, the bulk unsubscribe; for anyone but a contact admin (Joe Developer) the screens say so and the transitions and
// services refuse (one check, a write and a find shown); the contact record's tab shows the state to anyone who may see the contact and its changes only to a
// contact admin. Authorization stays on, as for a browser request.
// Run: ./moq test mr-boss --spec Consent
const webroot = "component://webroot/screen/webroot.xml"
const comms = "component://mr-boss/screen/Comms.xml"
const commons = "component://mr-boss/screen/Commons.xml"
const ALEX = "BOSS_DEMO_CON_ALEX", JORDAN = "BOSS_DEMO_CON_JORDAN", CASEY = "BOSS_DEMO_CON_CASEY", TAYLOR = "BOSS_DEMO_CON_TAYLOR", BOB = "ORG_ACME_BA"
const LIST_NEWS = "BOSS_DEMO_LIST_NEWS", LIST_EVENTS = "BOSS_DEMO_LIST_EVENTS"

function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
// mode "tui" answers a transition with the page's address (screenParameters), as the page drawn in place gets it
function post(root, path, parameters, mode) {
    const test = ec.screen.makeTest().rootScreen(root)
    if (mode) test.renderMode(mode)
    const str = test.render(path, parameters || {}, "post")
    const output = String(str.output || "")
    let json = null
    try { json = JSON.parse(output) } catch (err) { json = null }
    const errors = (json && !Array.isArray(json) && json.errors) || str.errorMessages.join(" | ")
    ec.message.clearErrors()
    return { status: str.status, errors: errors || "", json: json || {}, output }
}
// the Comms menu's items the user is offered (menuData, as the shell reads it)
function commsMenu() {
    const menu = ec.screen.makeTest().rootScreen(webroot).render("menuData/apps/Comms/Inbox", {}, null)
    ec.message.clearErrors()
    const level = JSON.parse(menu.output).find((level) => level.name === "Comms")
    return level ? level.subscreens.filter((item) => item.menuInclude).map((item) => item.name) : []
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}
function errorOf(name, params) {
    try { call(name, params) } catch (e) { ec.message.clearErrors(); return String(e.message) }
    return null
}
const statusOf = (contactListId, partyId) => sys(() => {
    const rows = Array.from(ec.entity.find("mantle.marketing.contact.ContactListParty").condition({ contactListId, partyId }).orderBy("-fromDate").list())
    return rows.length ? rows[0].statusId : null
})
const consents = (partyId) => sys(() => Array.from(ec.entity.find("mantle.party.PartyConsent").condition({ partyId }).list())
        .sort((a, b) => Number(b.consentDate) - Number(a.consentDate) || (String(b.partyConsentId).length - String(a.partyConsentId).length)
            || (String(b.partyConsentId) > String(a.partyConsentId) ? 1 : -1)))
const listsOf = (output, partyId) => (new RegExp('data-party="' + partyId + '">(.*?)</div>', "s").exec(output) || [])[1] || ""
const rowsOf = (output) => Array.from(output.matchAll(/data-party="([^"]+)"/g)).map((match) => match[1])
const list = (parameters) => render("apps/Comms/Consent", parameters)
const contact = (partyId) => render("apps/Comms/Consent/Contact", { partyId })

spec({
    setupSpec() { login("john.doe") },
})

feature("the registry: one row per contact with consent data, the chips of its lists and purposes, the last change; the demo's states", {
    when() {
        // the demo's News list holds all five demo contacts: the registry's first page of every contact (twenty, the newest change
        // first; pageSize at most 100) holds them only on a fresh database, where the specs of a worker before this one add contacts with newer changes
        return { shown: list({ contactListId: LIST_NEWS }) }
    },
    then({ shown }) {
        shown.status == 200
        shown.errors == ""
        !shown.broken
        [ALEX, JORDAN, CASEY, TAYLOR, BOB].every((id) => rowsOf(shown.output).includes(id))
        // one row per contact; a row's chips are all of its lists, the filtered one and the other (the list names are also the filter's
        // options, so the chips are read in the row)
        new Set(rowsOf(shown.output)).size == rowsOf(shown.output).length
        listsOf(shown.output, ALEX).includes("Biziwork News") && listsOf(shown.output, ALEX).includes("Events and workshops")
        listsOf(shown.output, CASEY).includes("Biziwork News") && !listsOf(shown.output, CASEY).includes("Events and workshops")
        shown.output.includes("Alex Rivera")
        shown.output.includes("Biziwork News")
        shown.output.includes("Events and workshops")
        shown.output.includes("Marketing Email")
        shown.output.includes("Record consent")
        shown.output.includes("Export CSV")
        shown.output.includes("Unsubscribe from a list")
    },
})

feature("ConsentFind narrows the registry (#what)", {
    where: [
        { what: "unsubscribed from the news", parameters: { contactListId: LIST_NEWS, statusId: "CLPT_UNSUBSCRIBED" }, expected: [JORDAN] },
        { what: "waiting for the opt-in", parameters: { contactListId: LIST_NEWS, statusId: "CLPT_PENDING" }, expected: [CASEY] },
        { what: "an unsubscribe waiting for its confirmation", parameters: { statusId: "CLPT_UNSUBS_PENDING" }, expected: [TAYLOR] },
        { what: "SMS granted", parameters: { purposeEnumId: "PcpSms", statusId: "PconGranted" }, expected: [TAYLOR] },
        { what: "the text of an email", parameters: { text: "jordan.lee@" }, expected: [JORDAN] },
    ],
    expect({ parameters, expected }) {
        const shown = list(parameters)
        shown.errors == ""
        rowsOf(shown.output).filter((id) => id.startsWith("BOSS_DEMO_CON_") || id === BOB).sort() == expected.sort()
    },
})

feature("one contact's consent: the addresses with their contact flag, the lists, the contact as a whole, the history and the export of a data request", {
    when() {
        const page = contact(ALEX)
        // This template has its own TUI status branches; inspect their actual cells on one additional mode render.
        const terminal = ec.screen.makeTest().rootScreen(webroot).renderMode("tui")
                .render("apps/Comms/Consent/Contact", {lastStandalone:"true", partyId:ALEX}, null)
        const tables = {}
        const collect = value => {
            if (!value || typeof value !== "object") return
            if (value.t === "formList") tables[value.name] = value
            for (const child of Object.values(value)) {
                if (Array.isArray(child)) child.forEach(collect)
                else if (child && typeof child === "object") collect(child)
            }
        }
        collect(JSON.parse(String(terminal.output || "{}")))
        const text = value => Array.isArray(value) ? value.map(text).join(" ") : value && typeof value === "object" ? String(value.text || "") : String(value ?? "")
        const cells = (name, title) => {
            const table = tables[name]
            assert.ok(table, "the TUI contains " + name)
            const index = table.columns.findIndex(column => column.title === title)
            assert.ok(index >= 0, "the TUI contains the " + title + " column of " + name)
            return table.rows.map(row => text(row.cells[index]))
        }
        const terminalStatuses = {contact: cells("ConsentAddresses", "Contact"), address: cells("ConsentAddresses", "Consent"),
            lists: cells("ConsentLists", "Status"), party: cells("ConsentPartyList", "Consent"), history: cells("ConsentHistoryList", "Consent")}
        const csv = ec.screen.makeTest().rootScreen(comms).render("Consent/Contact/consentHistoryExport", { partyId: ALEX }, "post")
        // the states' colors are color names for the status-chip (small faults 11), not classes
        const found = ec.service.sync().name("ironstone.comms.ConsentServices.get#ContactConsent").disableAuthz()
                .parameters({ partyId: ALEX, includeHistory: true }).call()
        const colors = [].concat(found.addressList.map(row => row.allowColor), found.partyConsentList.map(row => row.statusColor),
            found.listList.map(row => row.statusColor), found.historyList.map(row => row.statusColor))
        return { page, terminalStatus: terminal.status, terminalErrors: terminal.errorMessages.join(" | "), terminalStatuses, csv: String(csv.output || ""),
            menu: commsMenu(), colors }
    },
    then({ page, terminalStatus, terminalErrors, terminalStatuses, csv, menu, colors }) {
        colors.length > 0
        colors.every(color => ["positive", "negative", "warning", "grey-7"].includes(color))
        page.output.includes('m-tonal text-positive" data-status="CLPT_')
        menu.includes("Consent")
        page.errors == ""
        !page.broken
        page.output.includes("alex.rivera@example.com")
        page.output.includes("Allows contact")
        page.output.includes("Biziwork News")
        page.output.includes("Product updates")
        page.output.includes("The contact as a whole")
        page.output.includes("Data Processing")
        page.output.includes("History")
        page.output.includes("Signup form at shop.biziwork.example")
        page.output.includes("Export for a data request")
        terminalStatus == 200
        terminalErrors == ""
        terminalStatuses.contact == ["Allows contact"]
        terminalStatuses.address == ["Marketing Email: Granted"]
        terminalStatuses.lists == ["Subscribed", "Subscribed", "Subscribed"]
        terminalStatuses.party == ["Granted"]
        terminalStatuses.history.length > 0
        terminalStatuses.history.every(status => status == "Granted")
        Object.values(terminalStatuses).flat().every(value => !/<[^>]+>|&(?:amp|lt|gt|quot);/.test(value))
        csv.startsWith("Party ID,Name,When,Purpose,Status,Address,List,Source,Evidence,Comments,Recorded By")
        csv.includes("Alex Rivera")
        csv.includes("Data Processing")
    },
})

feature("Record consent with evidence: a withdrawal of marketing email turns the address's contact flag off, a grant turns it on again", {
    when() {
        const withdrawn = post(comms, "Consent/Contact/consentRecord", { partyId: JORDAN, purposeEnumId: "PcpMarketingEmail", statusId: "PconWithdrawn",
            sourceEnumId: "PcsStaff", evidenceText: "Asked by phone not to get offers" })
        const off = sys(() => ec.entity.find("mantle.party.contact.PartyContactMech").condition({ partyId: JORDAN, contactMechId: `${JORDAN}_EM` }).one().allowSolicitation)
        const row = consents(JORDAN)[0]
        const granted = post(comms, "Consent/List/recordConsent", { partyId: JORDAN, purposeEnumId: "PcpMarketingEmail", statusId: "PconGranted",
            sourceEnumId: "PcsForm", evidenceText: "Preferences form, 2026-10", pagePurposeEnumId: "PcpSms", pageStatusId: "" }, "tui")
        const on = sys(() => ec.entity.find("mantle.party.contact.PartyContactMech").condition({ partyId: JORDAN, contactMechId: `${JORDAN}_EM` }).one().allowSolicitation)
        return { withdrawn, off, row, granted, on }
    },
    then({ withdrawn, off, row, granted, on }) {
        withdrawn.errors == ""
        off == "N"
        row.statusId == "PconWithdrawn"
        row.contactMechId == `${JORDAN}_EM`
        row.evidenceText == "Asked by phone not to get offers"
        row.userId == "EX_JOHN_DOE"
        row.sourceEnumId == "PcsStaff"
        granted.errors == ""
        on == "Y"
        // the list stays limited to what it was, not to the consent just recorded
        granted.json.screenParameters.purposeEnumId == "PcpSms"
        granted.json.screenParameters.statusId === ""
    },
})

// a consent to texts counts for the number it was given for (Mantle's MessageSms.js), and texts go to the mobile number
feature("a consent to texts recorded with no number is for the mobile number, and one to calls for the primary phone", {
    when() {
        const partyId = "BOSS_CONSENT_PHONES"
        sys(() => {
            call("create#mantle.party.Party", { partyId, partyTypeEnumId: "PtyPerson" })
            call("create#mantle.party.Person", { partyId, firstName: "Phones", lastName: "Consent" })
            for (const [purpose, number, days] of [["PhonePrimary", "010-8201", 20], ["PhoneMobile", "010-8202", 10]]) {
                const contactMechId = `${partyId}_${purpose}`
                call("create#mantle.party.contact.ContactMech", { contactMechId, contactMechTypeEnumId: "CmtTelecomNumber" })
                call("create#mantle.party.contact.TelecomNumber", { contactMechId, countryCode: "1", areaCode: "555", contactNumber: number })
                call("create#mantle.party.contact.PartyContactMech", { partyId, contactMechId, contactMechPurposeId: purpose,
                    fromDate: new Date(Date.now() - days * 86400000) })
            }
        })
        const record = (purposeEnumId) => post(comms, "Consent/Contact/consentRecord", { partyId, purposeEnumId, statusId: "PconGranted",
            sourceEnumId: "PcsStaff", evidenceText: "Asked at the till" })
        const texts = record("PcpSms"), calls = record("PcpPhone")
        const numberOf = (purposeEnumId) => consents(partyId).find((row) => row.purposeEnumId === purposeEnumId)?.contactMechId
        return { texts, calls, numbers: [numberOf("PcpSms"), numberOf("PcpPhone")] }
    },
    then({ texts, calls, numbers }) {
        texts.errors == ""
        calls.errors == ""
        numbers == ["BOSS_CONSENT_PHONES_PhoneMobile", "BOSS_CONSENT_PHONES_PhonePrimary"]
    },
})

feature("a contact admin unsubscribes and subscribes a contact with the note of the request; the bulk action unsubscribes the selected", {
    when() {
        const out = post(comms, "Consent/Contact/consentListSet", { partyId: CASEY, contactListId: LIST_NEWS, subscribe: "N", evidenceText: "Email to the shop" })
        const casey = statusOf(LIST_NEWS, CASEY)
        const note = consents(CASEY).find((row) => row.contactListId === LIST_NEWS)
        // staff subscribe a contact only to a list whose policy lets them; without one each person confirms
        const again = { partyId: CASEY, contactListId: LIST_NEWS, subscribe: "Y", evidenceText: "Asked again at the till" }
        // what the page offers for the list: Subscribe on Casey's row, and the list itself to add Maya, who is not on it
        const offers = () => {
            const state = (partyId) => sys(() => call("ironstone.comms.ConsentServices.get#ContactConsent", { partyId }))
            const { canSubscribe, confirmText } = state(CASEY).listList.find((row) => row.contactListId === LIST_NEWS)
            const maya = state("BOSS_MKT_CON_MAYA")
            return [canSubscribe, confirmText, maya.addListOptions.some((option) => option.key === LIST_NEWS)].join()
        }
        const whileConfirming = offers()
        const confirming = post(comms, "Consent/Contact/consentListSet", again)
        const caseyStill = statusOf(LIST_NEWS, CASEY)
        sys(() => ec.entity.find("mantle.marketing.contact.ContactListPolicy").condition({ contactListId: LIST_NEWS })
            .updateAll({ confirmationRequired: "N" }))
        const whileAccepting = offers()
        const back = post(comms, "Consent/Contact/consentListSet", again)
        const caseyBack = statusOf(LIST_NEWS, CASEY)
        // Bob is off the events already (the demo's staff withdrawal), so only Jordan changes
        const bulk = post(comms, "Consent/List/unsubscribeParties", { selectedPartyIds: `${JORDAN},${BOB}`, bulkContactListId: LIST_EVENTS, evidenceText: "Suppression list 2026-10" })
        return { out, casey, note, whileConfirming, confirming, caseyStill, whileAccepting, back, caseyBack, bulk, jordanEvents: statusOf(LIST_EVENTS, JORDAN), bobEvents: statusOf(LIST_EVENTS, BOB),
            jordanNote: consents(JORDAN).find((row) => row.contactListId === LIST_EVENTS) }
    },
    then({ out, casey, note, whileConfirming, confirming, caseyStill, whileAccepting, back, caseyBack, bulk, jordanEvents, bobEvents, jordanNote }) {
        out.errors == ""
        casey == "CLPT_UNSUBSCRIBED"
        note.statusId == "PconWithdrawn"
        note.evidenceText == "Email to the shop"
        whileConfirming == "false,The person confirms,false"
        confirming.errors.includes("CONFIRMATION_REQUIRED") && caseyStill == "CLPT_UNSUBSCRIBED"
        whileAccepting == "true,,true"
        back.errors == ""
        caseyBack == "CLPT_ACCEPTED"
        bulk.errors == ""
        jordanEvents == "CLPT_UNSUBSCRIBED"
        jordanNote.evidenceText == "Suppression list 2026-10"
        bobEvents == "CLPT_UNSUBSCRIBED"
    },
})

feature("Export CSV: every contact that matches the find", {
    when() {
        const str = ec.screen.makeTest().rootScreen(comms).render("Consent/List/exportCsv", { contactListId: LIST_NEWS }, "post")
        return { csv: String(str.output || "") }
    },
    then({ csv }) {
        csv.startsWith("Party ID,Name,Email")
        csv.includes("Alex Rivera")
        csv.includes("Jordan Lee")
        !csv.includes("Mary Doe")
    },
})

feature("anyone but a contact admin: the screens say so, and the transitions and services refuse without reading", {
    allowMessageErrors: true,
    when() {
        return as("joe.developer", () => {
            const before = consents(ALEX).length
            const shown = list({})
            const page = contact(ALEX)
            const recorded = post(comms, "Consent/List/recordConsent", { partyId: ALEX, purposeEnumId: "PcpMarketingEmail", statusId: "PconWithdrawn" })
            const csv = post(comms, "Consent/List/exportCsv", {})
            const history = post(comms, "Consent/Contact/consentHistoryExport", { partyId: ALEX })
            // the services themselves, with authorization off so their own check is what refuses
            const find = sys(() => errorOf("ironstone.comms.ConsentServices.find#Consents", {}))
            const state = sys(() => call("ironstone.comms.ConsentServices.get#ContactConsent", { partyId: ALEX, includeHistory: true }))
            return { before, after: consents(ALEX).length, shown, page, recorded, csv, history, find, state,
                news: statusOf(LIST_NEWS, ALEX), menu: commsMenu() }
        })
    },
    then({ before, after, shown, page, recorded, csv, history, find, state, news, menu }) {
        // the menu offers Consent only to who manages it (a contact admin's menu: the first feature)
        menu.includes("Inbox") && !menu.includes("Consent")
        shown.status == 200
        shown.output.includes("Needs contact admin access, or consent editing in Marketing")
        !shown.output.includes("Alex Rivera")
        page.output.includes("Needs contact admin access, or consent editing in Marketing")
        !page.output.includes("alex.rivera@example.com")
        recorded.errors.includes("Consent is managed by contact admins and Marketing consent editors")
        !csv.output.includes("Alex Rivera")
        !history.output.includes("Alex Rivera")
        find.includes("Consent is managed by contact admins and Marketing consent editors")
        state.canEdit == false
        state.historyList.length == 0
        after == before
        news == "CLPT_UNSUBSCRIBED" || news == "CLPT_ACCEPTED"
    },
})

// a Marketing consent editor changes their organizations' consent but does not export it for a data request: the contact
// admin's alone, so the Export is not offered to them (canExport), and the service refuses them
feature("a Marketing consent editor may change a contact's consent but not export its history", {
    allowMessageErrors: true,
    when() {
        const address = () => ec.entity.find("mantle.party.contact.PartyContactMech")
            .condition({ partyId: "BOSS_MKT_CON_MAYA", contactMechId: "BOSS_MKT_CON_MAYA_EM" })
        const flag = sys(() => Array.from(address().list())[0].allowSolicitation)
        const found = as("marketing.audience", () => ({
            state: sys(() => call("ironstone.comms.ConsentServices.get#ContactConsent", { partyId: "BOSS_MKT_CON_MAYA" })),
            exported: sys(() => errorOf("ironstone.comms.ConsentServices.export#ConsentHistory", { partyId: "BOSS_MKT_CON_MAYA" })),
            recorded: sys(() => call("ironstone.comms.ConsentServices.record#Consent", { partyId: "BOSS_MKT_CON_MAYA", purposeEnumId: "PcpMarketingEmail",
                statusId: "PconWithdrawn", organizationPartyId: "ORG_ZIZI_RETAIL", evidenceText: "Asked by phone" })),
            after: sys(() => call("ironstone.comms.ConsentServices.get#ContactConsent", { partyId: "BOSS_MKT_CON_MAYA" })),
        }))
        // Marketing's specs send to Maya
        sys(() => {
            ec.entity.find("mantle.party.PartyConsent").condition({ partyConsentId: found.recorded.partyConsentId }).deleteAll()
            address().updateAll({ allowSolicitation: flag ?? null })
        })
        return found
    },
    then({ state, exported, recorded, after }) {
        state.found == true && state.canEdit == true && state.canExport == false
        // recording one asks for the organization it is for, which the form offers
        state.organizationOptions.some((option) => option.key === "ORG_ZIZI_RETAIL")
        // and what they recorded shows with that organization, when they have several
        recorded.partyConsentId != null && state.organizationOptions.length > 1
        after.addressList.some((address) => /Marketing Email: Withdrawn · Biziwork Retail/.test(address.consentText))
        String(exported).includes("Only contact admins export")
    },
})

// both checks answer the party's record whole, and a maiden name is answered to nobody (mr-mantle's docs/security/Data-Classes.md)
feature("a contact's checks answer the party without its maiden name", {
    when() {
        const partyId = "BOSS_MKT_CON_MAYA"
        sys(() => call("update#mantle.party.Person", { partyId, mothersMaidenName: "Maidenhead-7731" }))
        const parties = [["ironstone.commons.ContactServices.check#ContactAccess", { partyId, need: "view" }],
                ["ironstone.comms.ConsentServices.check#ScopedContact", { partyId, organizationPartyIds: ["ORG_ZIZI_RETAIL"] }]]
            .map(([name, parameters]) => sys(() => call(name, parameters)).party)
        return { parties }
    },
    then({ parties }) {
        parties.map((party) => party.lastName) == ["Lindqvist", "Lindqvist"]
        parties.every((party) => !("mothersMaidenName" in party))
    },
})

feature("the contact record's Consent tab: the state and the changes for a contact admin, the state alone for anyone else who may see the contact", {
    when() {
        const admin = render("apps/Commons/Contacts/ContactDetail", { partyId: TAYLOR, tab: "consent" })
        const viaTab = post(commons, "Contacts/ContactDetail/consentRecord", { partyId: TAYLOR, purposeEnumId: "PcpPhone", statusId: "PconWithdrawn",
            contactMechId: `${TAYLOR}_TN`, evidenceText: "Asked not to be called" })
        const other = as("joe.developer", () => ({ shown: render("apps/Commons/Contacts/ContactDetail", { partyId: TAYLOR, tab: "consent" }),
            changed: post(commons, "Contacts/ContactDetail/consentListSet", { partyId: TAYLOR, contactListId: LIST_NEWS, subscribe: "N" }) }))
        return { admin, viaTab, other, phone: consents(TAYLOR).find((row) => row.purposeEnumId === "PcpPhone"), news: statusOf(LIST_NEWS, TAYLOR) }
    },
    then({ admin, viaTab, other, phone, news }) {
        admin.errors == ""
        !admin.broken
        admin.output.includes("taylor.brooks@example.com")
        admin.output.includes("Record consent")
        admin.output.includes("Unsubscribe")
        admin.output.includes("History and export in Comms Consent")
        // Comms Consent's address from the resolver (the shell opens it at its /qapps address), not a literal /qapps URL
        admin.output.includes("/Comms/Consent/Contact?partyId=" + TAYLOR) && !admin.output.includes("/qapps/Comms/Consent/")
        viaTab.errors == ""
        phone.statusId == "PconWithdrawn"
        other.shown.errors == ""
        other.shown.output.includes("taylor.brooks@example.com")
        other.shown.output.includes("Biziwork News")
        !other.shown.output.includes("Record consent")
        !other.shown.output.includes("History and export in Comms Consent")
        other.changed.errors.includes("Consent is managed by contact admins and Marketing consent editors")
        news == "CLPT_ACCEPTED"
    },
})

feature("a list's name with {{ }} is text in the registry's chips, not an expression of the qvt page", {
    when() {
        // a list name is chosen by marketing staff, or by a site owner for a forum category
        sys(() => {
            ec.service.sync().name("create#mantle.marketing.contact.ContactList").parameters({ contactListId: "BOSS_SPEC_LIST_BRACES",
                contactListTypeEnumId: "MARKETING", contactListName: "Spec {{7*191}} list", ownerPartyId: "ORG_ZIZI_RETAIL",
                contactMechTypeEnumId: "CmtEmailAddress", isPublic: "N" }).call()
            ec.service.sync().name("create#mantle.marketing.contact.ContactListParty").parameters({ contactListPartyId: "BOSS_SPEC_CLP_BRACES",
                contactListId: "BOSS_SPEC_LIST_BRACES", partyId: ALEX, fromDate: ec.user.nowTimestamp, statusId: "CLPT_ACCEPTED",
                preferredContactMechId: ALEX + "_EM" }).call()
        })
        try {
            return { shown: list({ contactListId: "BOSS_SPEC_LIST_BRACES" }) }
        } finally {
            sys(() => {
                ec.entity.find("mantle.marketing.contact.ContactListParty").condition("contactListPartyId", "BOSS_SPEC_CLP_BRACES").deleteAll()
                ec.entity.find("mantle.marketing.contact.ContactList").condition("contactListId", "BOSS_SPEC_LIST_BRACES").deleteAll()
            })
        }
    },
    then({ shown }) {
        shown.errors == ""
        listsOf(shown.output, ALEX).includes("Spec &#123;&#123;7*191}} list")
        // the name as it is stands only in the filter's options, a string literal of a bound attribute, never interpolated
        shown.output.split("{{7*191}}").length == shown.output.split("'label':'Spec {{7*191}} list'").length
    },
})
