// The composer (screen/Comms/Inbox/Compose.xml and Compose.qvue, service/ironstone/comms/ComposeServices.xml, impl-drawers-commons.md
// M5b, M5c), its JSON transitions under the Comms app root as john.doe, with the framework's mail capture so a send goes with
// no mail server (docs/Build-Test.md "Mail"): what a new message, a reply, a reply all, a forward with its files and a draft start
// with; the recipient search for email and for internal messages; drafts saved and opened again; a send now, a send held for
// Undo and taken back to Drafts, a scheduled send; a send with the record chip filed on the record (send#EmailDraft, R6) and
// shown in its Chatter; internal messages: new, to a mailbox, replies (reply all and to the sender only), Undo; the text
// blocks; Discard. The sender is always the user: a fromPartyId in the request is not read, another user's identity or draft
// is refused, and a file location the composer did not store is refused.
// Run: ./moq test mr-boss --spec Compose
const comms = "component://mr-boss/screen/Comms.xml"
const MAIL = "org.moqui.mail.EmailClientServices"
const capture = ec.factory.getTool("MailCapture")
let accountId, identityValue

function transition(name, parameters, method) {
    const str = ec.screen.makeTest().rootScreen(comms).render(`Inbox/Compose/${name}`, parameters || {}, method || null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    const errors = (json && !Array.isArray(json) && json.errors) || str.errorMessages.join(" | ")
    ec.message.clearErrors()
    return { status: str.status, errors: errors || "", json: json || {}, text: String(str.output || "").substring(0, 300) }
}
const get = (name, parameters) => transition(name, parameters, null)
const post = (name, parameters) => transition(name, parameters, "post")
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const list = (entityName, fields) => sys(() => Array.from(ec.entity.find(entityName).condition(fields).list()))
const chips = (values) => JSON.stringify(values.map((value) => ({ value, label: value })))
const settle = () => ec.factory.waitWorkerPoolEmpty(100)
// a send now goes after the commit of send#Compose's transaction (EmailClientServices.send#Draft claims it there and answers
// ES_READY, not sent yet): the message once its send has a result, and the work that result starts (the filing) done
function settled(emailMessageId) {
    const deadline = Date.now() + 3000
    let row = one("moqui.basic.email.EmailMessage", { emailMessageId })
    while (row && row.statusId == "ES_READY" && !row.sendError && Date.now() < deadline) {
        settle()
        row = one("moqui.basic.email.EmailMessage", { emailMessageId })
    }
    settle()
    return row
}

spec({
    setupSpec() {
        sys(() => call("ironstone.comms.MailDemoServices.load#MailDemo", {}))
        login("john.doe")
        capture.enable()
        // an account with an SMTP host, which the capture never connects to
        accountId = sys(() => call(`${MAIL}.create#EmailAccount`, { accountKindEnumId: "EakHosted", emailAddress: "john.compose@biziwork.example", accountName: "Biziwork",
            smtpHost: "127.0.0.1", smtpPort: "1", smtpStartTls: "N" })).emailAccountId
        identityValue = "identity:" + one("moqui.basic.email.EmailIdentity", { emailAccountId: accountId }).emailIdentityId
    },
    cleanupSpec() { capture.reset(); login("john.doe") },
})

feature("a new message starts with the user's identities and the signature; a reply, reply all and forward with the thread", {
    when() {
        return {
            fresh: get("composeData", {}), mailto: get("composeData", { to: "Ada Lovelace <ada@math.example>, bob@b.example", subject: "Hello", body: "Line one\nLine two" }),
            reply: get("composeData", { replyToEmailMessageId: "BOSS_DEMO_MAIL_ACME3" }), replyAll: get("composeData", { replyToEmailMessageId: "BOSS_DEMO_MAIL_ACME3", replyAll: "true" }),
            forward: get("composeData", { forwardEmailMessageId: "BOSS_DEMO_MAIL_ACME1" }), internal: get("composeData", { replyToCommEventId: "BOSS_DEMO_MAIL_IM3" }),
            post: get("composeData", { replyToCommEventId: "BOSS_DEMO_MAIL_POST2" }), sender: get("composeData", { replyToCommEventId: "BOSS_DEMO_MAIL_POST2", replyToSender: "true" }),
            mailbox: get("composeData", { contactListId: "BOSS_DEMO_MBX_OFFICE" }),
            record: get("composeData", { recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST", to: "bob.acme@test.com" }),
        }
    },
    then(v) {
        v.fresh.status == 200
        v.fresh.json.compose.identityList.some((item) => item.value == "identity:BOSS_DEMO_MAIL_IDENT")
        v.fresh.json.compose.identityList.some((item) => item.value == identityValue)
        v.fresh.json.compose.identityList[v.fresh.json.compose.identityList.length - 1].value == "internal"
        v.fresh.json.compose.kind == "new"
        v.mailto.json.compose.to.map((chip) => chip.value) == ['"Ada Lovelace" <ada@math.example>', "bob@b.example"]
        v.mailto.json.compose.subject == "Hello"
        v.mailto.json.compose.body.includes("Line one<br>Line two")
        v.reply.json.compose.fromValue == "identity:BOSS_DEMO_MAIL_IDENT"
        v.reply.json.compose.to.map((chip) => chip.value) == ['"Bob Acme" <bob.acme@test.com>']
        v.reply.json.compose.subject == "Re: Quarterly order for the Biziwork parts"
        v.reply.json.compose.quoteHtml.includes("first shipment")
        v.reply.json.compose.parentEmailMessageId == "BOSS_DEMO_MAIL_ACME3"
        v.reply.json.compose.threadId == "BOSS_DEMO_MAIL_ACME1"
        v.replyAll.json.compose.kind == "replyAll"
        v.forward.json.compose.kind == "forward"
        v.forward.json.compose.subject == "Fwd: Quarterly order for the Biziwork parts"
        v.forward.json.compose.emailMessageId != null
        v.forward.json.compose.attachmentList.map((file) => file.name) == ["purchase-order-Q4.txt"]
        v.internal.json.compose.fromValue == "internal"
        v.internal.json.compose.to.map((chip) => chip.value) == ["party:ORG_ZIZI_JD"]
        v.internal.json.compose.to[0].locked == true
        v.internal.json.compose.parentCommEventId == "BOSS_DEMO_MAIL_IM3"
        v.post.json.compose.to.map((chip) => chip.value) == ["list:BOSS_DEMO_MBX_OFFICE"]
        v.post.json.compose.contactListId == "BOSS_DEMO_MBX_OFFICE"
        v.sender.json.compose.to.map((chip) => chip.value) == ["party:ORG_ZIZI_JD"]
        v.sender.json.compose.replyToSenderOnly == true
        v.mailbox.json.compose.fromValue == "internal"
        v.mailbox.json.compose.to[0].kind == "mailbox"
        v.record.json.compose.record.recordId == "BOSS_DEMO_REQUEST"
        v.record.json.compose.record.title == "Set up the shared team calendar"
    },
})

feature("the recipient search offers addresses for email and people and mailboxes for an internal message", {
    when() {
        return { email: post("recipients", { term: "bob", mode: "email" }), typed: post("recipients", { term: "new.person@else.example", mode: "email" }),
            internal: post("recipients", { term: "joe", mode: "internal" }), boxes: post("recipients", { term: "office", mode: "internal" }) }
    },
    then({ email, typed, internal, boxes }) {
        Array.isArray(email.json)
        email.json.some((option) => option.value == '"Bob Acme" <bob.acme@test.com>')
        typed.json.some((option) => option.value == "new.person@else.example")
        internal.json.some((option) => option.value == "party:ORG_ZIZI_JD" && option.kind == "party")
        boxes.json.some((option) => option.value == "list:BOSS_DEMO_MBX_OFFICE" && option.kind == "mailbox")
    },
})

// another organization's person with an address: the Comms app's organization filter keeps them out, by name and by address
const RCPTORG = "BOSS_TEST_COMPOSE_RCPTORG"
const RCPTOTHER = "BOSS_TEST_COMPOSE_RCPTOTHER"
const store = (entityName, fields) => ec.service.sync().name("store#" + entityName).parameters(fields).call()
feature("the recipient search never offers another organization's party, by name or by address", {
    when() {
        sys(() => {
            store("mantle.party.Party", { partyId: RCPTORG, partyTypeEnumId: "PtyOrganization", ownerPartyId: RCPTORG })
            store("mantle.party.Organization", { partyId: RCPTORG, organizationName: "Rcpttest Other Org" })
            store("mantle.party.Party", { partyId: RCPTOTHER, partyTypeEnumId: "PtyPerson", ownerPartyId: RCPTORG })
            store("mantle.party.Person", { partyId: RCPTOTHER, firstName: "Ann", lastName: "Rcpttest" })
            store("mantle.party.contact.ContactMech", { contactMechId: RCPTOTHER, contactMechTypeEnumId: "CmtEmailAddress", infoString: "ann.rcpttest@other.example" })
            store("mantle.party.contact.PartyContactMech", { partyContactMechId: RCPTOTHER, partyId: RCPTOTHER, contactMechId: RCPTOTHER, contactMechPurposeId: "EmailPrimary",
                fromDate: new Date(Date.now() - 60000) })
        })
        // as an ordinary user (BOSS_USERS' own-organization filter): john.doe is an ADMIN, whose ALWAYS row on the Comms root sees
        // every organization until one is active, as on every BOSS root
        login("joe.developer")
        const byName = post("recipients", { term: "Rcpttest", mode: "email" })
        const byAddress = post("recipients", { term: "ann.rcpttest", mode: "email" })
        const own = post("recipients", { term: "bob", mode: "email" })
        login("john.doe")
        sys(() => {
            ec.entity.find("mantle.party.contact.PartyContactMech").condition("partyId", RCPTOTHER).deleteAll()
            ec.entity.find("mantle.party.contact.ContactMech").condition("contactMechId", RCPTOTHER).deleteAll()
            ec.entity.find("mantle.party.Person").condition("partyId", RCPTOTHER).deleteAll()
            ec.entity.find("mantle.party.Party").condition("partyId", RCPTOTHER).deleteAll()
            ec.entity.find("mantle.party.Organization").condition("partyId", RCPTORG).deleteAll()
            ec.entity.find("mantle.party.Party").condition("partyId", RCPTORG).deleteAll()
        })
        return { byName, byAddress, own }
    },
    then({ byName, byAddress, own }) {
        Array.isArray(byName.json)
        !byName.json.some((option) => String(option.value).includes("ann.rcpttest@other.example"))
        !byAddress.json.some((option) => String(option.value).includes("Ann Rcpttest"))
        own.json.some((option) => option.value == '"Bob Acme" <bob.acme@test.com>')
    },
})

// user accounts with an address and no contact mech, so only the account search finds them: one of another organization's
// party and one of a party every organization shares (_NA_)
const ACCTORG = "BOSS_TEST_COMPOSE_ACCTORG"
const ACCTOTHER = "BOSS_TEST_COMPOSE_ACCTOTHER"
const ACCTSHARED = "BOSS_TEST_COMPOSE_ACCTSHARED"
// a staff member of the other organization whose party is shared (_NA_): reached through its employer alone (the owner's rule)
const ACCTSTAFF = "BOSS_TEST_COMPOSE_ACCTSTAFF"
function makeAccountParties() {
    sys(() => {
        store("mantle.party.Party", { partyId: ACCTORG, partyTypeEnumId: "PtyOrganization", ownerPartyId: ACCTORG })
        store("mantle.party.Organization", { partyId: ACCTORG, organizationName: "Acctreach Other Org" })
        store("mantle.party.PartyRole", { partyId: ACCTORG, roleTypeId: "OrgInternal" })
        for (const [partyId, ownerPartyId, firstName, emailAddress] of [[ACCTOTHER, ACCTORG, "Otto", "otto.acctreach@other.example"],
            [ACCTSHARED, "_NA_", "Sam", "sam.acctreach@shared.example"], [ACCTSTAFF, "_NA_", "Stan", "stan.acctreach@staff.example"]]) {
            store("mantle.party.Party", { partyId, partyTypeEnumId: "PtyPerson", ownerPartyId })
            store("mantle.party.Person", { partyId, firstName, lastName: "Acctreach" })
            if (ec.entity.find("moqui.security.UserAccount").condition("userId", partyId).count() == 0) {
                const account = ec.entity.makeValue("moqui.security.UserAccount")
                account.setFields({ userId: partyId, username: partyId.toLowerCase(), userFullName: firstName + " Acctreach", emailAddress, partyId,
                    disabled: "N" }, true, null, null)
                account.create()
            }
        }
        if (ec.entity.find("mantle.party.PartyRelationship").condition("fromPartyId", ACCTSTAFF).count() == 0)
            store("mantle.party.PartyRelationship", { partyRelationshipId: ACCTSTAFF, relationshipTypeEnumId: "PrtEmployee", fromPartyId: ACCTSTAFF,
                toPartyId: ACCTORG, toRoleTypeId: "OrgInternal", fromDate: new Date(Date.now() - 60000) })
    })
}
function dropAccountParties() {
    sys(() => {
        const ids = [ACCTOTHER, ACCTSHARED, ACCTSTAFF]
        // the messages a reply spec wrote with these parties
        const cf = ec.entity.conditionFactory
        const eventIds = Array.from(ec.entity.find("mantle.party.communication.CommunicationEvent").condition(cf.makeCondition([
            cf.makeCondition("fromPartyId", "in", ids), cf.makeCondition("toPartyId", "in", ids)], "or")).list()).map((row) => row.communicationEventId)
        const rowIds = Array.from(ec.entity.find("mantle.party.communication.CommunicationEventParty").condition("partyId", "in", ids).list())
            .map((row) => row.communicationEventId)
        const allIds = Array.from(new Set(eventIds.concat(rowIds)))
        if (allIds.length) {
            ec.entity.find("mantle.party.communication.CommunicationEventParty").condition("communicationEventId", "in", allIds).deleteAll()
            ec.entity.find("mantle.party.communication.CommunicationEvent").condition("rootCommEventId", "in", allIds).deleteAll()
            ec.entity.find("mantle.party.communication.CommunicationEvent").condition("communicationEventId", "in", allIds).deleteAll()
        }
        ec.entity.find("mantle.party.PartyRelationship").condition("fromPartyId", ACCTSTAFF).deleteAll()
        ec.entity.find("mantle.party.PartyRole").condition("partyId", ACCTORG).deleteAll()
        ec.entity.find("moqui.security.UserAccount").condition("userId", "in", ids).deleteAll()
        ec.entity.find("mantle.party.Person").condition("partyId", "in", ids).deleteAll()
        ec.entity.find("mantle.party.Party").condition("partyId", "in", ids).deleteAll()
        ec.entity.find("mantle.party.Organization").condition("partyId", ACCTORG).deleteAll()
        ec.entity.find("mantle.party.Party").condition("partyId", ACCTORG).deleteAll()
    })
}
feature("the recipient search offers the address of a user account only when its party is one the user may see (SEC-BOS-99)", {
    when() {
        makeAccountParties()
        login("joe.developer")
        try {
            return { found: post("recipients", { term: "Acctreach", mode: "email" }), byAddress: post("recipients", { term: "otto.acctreach", mode: "email" }) }
        } finally {
            login("john.doe")
            dropAccountParties()
        }
    },
    then({ found, byAddress }) {
        Array.isArray(found.json)
        found.json.some((option) => option.value == '"Sam Acctreach" <sam.acctreach@shared.example>')
        !found.json.some((option) => String(option.value).includes("otto.acctreach@other.example"))
        !found.json.some((option) => String(option.value).includes("stan.acctreach@staff.example"))
        Array.isArray(byAddress.json)
        !byAddress.json.some((option) => String(option.value).includes("otto.acctreach@other.example"))
    },
})

// joe.developer reaches john.doe, of his organization, and with the same send no party of another organization
feature("an internal message goes to no party the user may not see, by a party chip or an address chip (SEC-BOS-98)", {
    when() {
        makeAccountParties()
        login("joe.developer")
        try {
            const send = (value) => post("send", { fromValue: "internal", toJson: chips([value]), subject: "Reach check", body: "<p>x</p>" })
            const shared = send("party:EX_JOHN_DOE")
            const sharedRows = shared.json.communicationEventIdList ? list("mantle.party.communication.CommunicationEventParty",
                { communicationEventId: shared.json.communicationEventIdList[0] }) : []
            const forged = send("party:" + ACCTOTHER)
            const byAddress = send("otto.acctreach@other.example")
            const staff = send("party:" + ACCTSTAFF)
            const staffByAddress = send("stan.acctreach@staff.example")
            const reached = sys(() => ec.entity.find("mantle.party.communication.CommunicationEventParty").condition("partyId", "in", [ACCTOTHER, ACCTSTAFF]).count())
            // a reply all keeps the thread's people: the staff member wrote to joe, and joe's reply reaches them
            const parentId = sys(() => call("mantle.party.CommunicationServices.create#Message", { fromPartyId: ACCTSTAFF, toPartyId: "ORG_ZIZI_JD",
                subject: "From the other organization", body: "<p>Hi</p>" }).communicationEventId)
            const replied = post("send", { fromValue: "internal", parentCommEventId: parentId, toJson: chips(["party:" + ACCTSTAFF]), subject: "Re: x",
                body: "<p>Thanks</p>" })
            const replyRows = replied.json.communicationEventIdList ? list("mantle.party.communication.CommunicationEventParty",
                { communicationEventId: replied.json.communicationEventIdList[0] }) : []
            return { shared, sharedRows, forged, byAddress, staff, staffByAddress, reached, replied, replyRows }
        } finally {
            login("john.doe")
            dropAccountParties()
        }
    },
    then({ shared, sharedRows, forged, byAddress, staff, staffByAddress, reached, replied, replyRows }) {
        shared.errors == ""
        sharedRows.some((row) => row.partyId == "EX_JOHN_DOE" && row.roleTypeId == "MessageTo")
        forged.errors.includes("not found")
        byAddress.errors.includes("is not someone here")
        staff.errors.includes("not found")
        staffByAddress.errors.includes("is not someone here")
        reached == 0
        replied.errors == ""
        replyRows.some((row) => row.partyId == ACCTSTAFF)
    },
})

feature("a contact group in the recipients expands to its members on send", {
    when() {
        capture.clear()
        const found = post("recipients", { term: "Family", mode: "email" })
        const sent = post("send", { fromValue: identityValue, toJson: JSON.stringify([{ value: "group:BOSS_DEMO_GRP_FAMILY", label: "Family" }]),
            subject: "Family note", body: "<p>Hello</p>", holdSeconds: "0" })
        const sentRow = settled(sent.json.emailMessageId)
        const captured = capture.last()
        const emptyId = sys(() => call("mantle.party.ContactBookServices.create#ContactBookGroup", { contactBookId: "BOSS_DEMO_BOOK_JD", groupName: "Nobody" })).contactBookGroupId
        const empty = post("send", { fromValue: identityValue, toJson: JSON.stringify([{ value: "group:" + emptyId, label: "Nobody" }, {value: "bad-to"}]),
            ccJson: chips(["bad-cc"]), bccJson: chips(["bad-to"]),
            subject: "x", body: "<p>x</p>", holdSeconds: "0" })
        return { found, sent, sentRow, captured, empty }
    },
    then({ found, sent, sentRow, captured, empty }) {
        found.json.some((option) => option.value == "group:BOSS_DEMO_GRP_FAMILY" && option.kind == "group" && option.label.includes("Family"))
        sent.errors == ""
        sent.status == 200
        sent.json.statusId == "ES_READY"
        sentRow.statusId == "ES_SENT"
        sentRow.toAddresses.includes("mary.doe@example.com")
        captured.toList[0].includes("mary.doe@example.com")
        !String(captured.toList).includes("group:")
        empty.errors.includes("no email addresses")
        empty.errors.split("Not an email address: bad-to").length == 2
        empty.errors.split("Not an email address: bad-cc").length == 2
    },
})

feature("a draft saves, opens again with what it had, and is discarded", {
    when() {
        const saved = post("saveDraft", { fromValue: identityValue, toJson: chips(["ada@math.example"]), ccJson: chips(["bob@b.example"]), subject: "Draft subject",
            body: "<p>Draft body</p>" })
        const again = post("saveDraft", { emailMessageId: saved.json.emailMessageId, fromValue: identityValue, toJson: chips(["ada@math.example"]), subject: "Draft subject 2",
            body: "<p>Draft body 2</p>" })
        const opened = get("composeData", { emailMessageId: saved.json.emailMessageId })
        const discarded = post("discard", { emailMessageId: saved.json.emailMessageId })
        return { saved, again, opened, discarded, gone: one("moqui.basic.email.EmailMessage", { emailMessageId: saved.json.emailMessageId }) }
    },
    then({ saved, again, opened, discarded, gone }) {
        saved.status == 200
        saved.json.emailMessageId != null
        again.json.emailMessageId == saved.json.emailMessageId
        opened.json.compose.kind == "draft"
        opened.json.compose.fromValue == identityValue
        opened.json.compose.to.map((chip) => chip.value) == ["ada@math.example"]
        opened.json.compose.subject == "Draft subject 2"
        opened.json.compose.body == "<p>Draft body 2</p>"
        discarded.status == 200
        gone == null
    },
})

feature("an email goes now, or waits the undo hold and comes back to Drafts, or waits for its time", {
    when() {
        capture.clear()
        const now = post("send", { fromValue: identityValue, toJson: chips(['"Ada Lovelace" <ada@math.example>']), subject: "Sent now", body: "<p>Hello Ada</p>", holdSeconds: "0" })
        const nowRow = settled(now.json.emailMessageId)
        const captured = capture.last()
        const held = post("send", { fromValue: identityValue, toJson: chips(["ada@math.example"]), subject: "Held", body: "<p>Wait</p>", holdSeconds: "30" })
        const undone = post("cancelSend", { emailMessageId: held.json.emailMessageId })
        const heldRow = one("moqui.basic.email.EmailMessage", { emailMessageId: held.json.emailMessageId })
        const later = post("send", { fromValue: identityValue, toJson: chips(["ada@math.example"]), subject: "Later", body: "<p>Tomorrow</p>",
            scheduledSendDate: String(Date.now() + 86400000) })
        const noRecipient = post("send", { fromValue: identityValue, toJson: "[]", subject: "Nobody", body: "<p>x</p>" })
        const reply = post("send", { fromValue: "identity:BOSS_DEMO_MAIL_IDENT", parentEmailMessageId: "BOSS_DEMO_MAIL_ACME3", toJson: chips(["bob.acme@test.com"]),
            subject: "Re: Quarterly order for the Biziwork parts", body: "<p>Yes</p>", holdSeconds: "0" })
        return { now, nowRow, captured, held, undone, heldRow, later, noRecipient, reply }
    },
    then(v) {
        v.now.status == 200
        v.now.json.mode == "email"
        // sent once send#Compose's transaction commits: the answer is that it is sending, the message then sent
        v.now.json.sent == false
        v.now.json.statusId == "ES_READY"
        v.now.json.sendError == null
        v.now.json.message == "Sending…"
        v.nowRow.statusId == "ES_SENT"
        v.nowRow.sendError == null
        v.captured.subject == "Sent now"
        v.captured.toList[0].includes("ada@math.example")
        v.captured.fromAddress == "john.compose@biziwork.example"
        v.held.json.statusId == "ES_SCHEDULED"
        v.undone.json.statusId == "ES_DRAFT"
        v.heldRow.statusId == "ES_DRAFT"
        v.later.json.statusId == "ES_SCHEDULED"
        v.later.json.scheduledSendDate > Date.now()
        v.noRecipient.errors.includes("Add a recipient")
        // the demo account has no server: the reply says so and stays a draft
        v.reply.errors.includes("no outgoing (SMTP) server")
    },
})

feature("an email with the record chip is filed on the record once sent and shows in its Chatter", {
    when() {
        capture.clear()
        const sent = post("send", { fromValue: identityValue, toJson: chips(['"Bob Acme" <bob.acme@test.com>']), subject: "About the shared calendar",
            body: "<p>Bob, the calendar is ready.</p>", recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST", holdSeconds: "0" })
        const sentRow = settled(sent.json.emailMessageId)
        const event = list("mantle.party.communication.CommunicationEvent", { emailMessageId: sent.json.emailMessageId })[0] || null
        const join = event ? one("mantle.request.RequestCommEvent", { requestId: "BOSS_DEMO_REQUEST", communicationEventId: event.communicationEventId }) : null
        // the record's Chatter, as its timeline transition reads it (Chat renders the transition)
        const entries = Array.from(sys(() => call("ironstone.shared.ChatterServices.get#Timeline", { recordEntityName: "mantle.request.Request",
            recordId: "BOSS_DEMO_REQUEST", kinds: "messages" })).entryList || [])
        ec.message.clearErrors()
        const hidden = post("send", { fromValue: identityValue, toJson: chips(["bob.acme@test.com"]), subject: "x", body: "<p>x</p>",
            recordEntity: "mantle.request.Request", recordId: "BOSS_NO_SUCH_REQUEST", holdSeconds: "0" })
        return { sent, sentRow, event, join, entries, hidden }
    },
    then({ sent, sentRow, event, join, entries, hidden }) {
        sent.json.statusId == "ES_READY"
        sentRow.statusId == "ES_SENT"
        event != null
        event.communicationEventTypeId == "Email"
        event.toPartyId == "ORG_ACME_BA"
        join != null
        entries.some((entry) => entry.communicationEventId == event.communicationEventId && entry.title == "About the shared calendar")
        hidden.status != 200
        hidden.errors.includes("not found")
    },
})

// SH-UI-009 review: the filing runs after the send commits, on a worker with no screen, so the screens john.doe sent from are
// kept with the draft's record: joe.developer, on the request and following its messages, is told of it in full
feature("a follower who may open the record is told of an email filed on it, with its subject", {
    when() {
        sys(() => {
            if (!one("mantle.request.Request", { requestId: "BOSS_TEST_COMPOSE_FOLLOW" })) {
                call("create#mantle.request.Request", { requestId: "BOSS_TEST_COMPOSE_FOLLOW", requestTypeEnumId: "RqtSupport", statusId: "ReqSubmitted",
                    requestName: "Compose follower test", filedByPartyId: "EX_JOHN_DOE", requestDate: ec.user.nowTimestamp })
                call("create#mantle.request.RequestParty", { requestId: "BOSS_TEST_COMPOSE_FOLLOW", partyId: "ORG_ZIZI_JD", roleTypeId: "Reporter",
                    fromDate: ec.user.nowTimestamp })
                call("mantle.party.CommunicationServices.follow#Record", { recordEntityName: "mantle.request.Request", recordId: "BOSS_TEST_COMPOSE_FOLLOW",
                    userId: "ORG_ZIZI_JD", kinds: "messages" })
            }
        })
        const notices = (topic) => list("moqui.security.user.NotificationMessageByUser", { userId: "ORG_ZIZI_JD", topic })
        const before = { full: notices("RecordFollow").length, neutral: notices("RecordFollowHidden").length }
        capture.clear()
        const sent = post("send", { fromValue: identityValue, toJson: chips(['"Bob Acme" <bob.acme@test.com>']), subject: "About the follower notice",
            body: "<p>Bob, a note for the followers.</p>", recordEntity: "mantle.request.Request", recordId: "BOSS_TEST_COMPOSE_FOLLOW", holdSeconds: "0" })
        const sentRow = settled(sent.json.emailMessageId)
        const full = notices("RecordFollow")
        const latest = full.map((row) => row.notificationMessageId).sort().pop()
        return { sentRow, before, full: full.length, neutral: notices("RecordFollowHidden").length,
            notice: latest ? one("moqui.security.user.NotificationMessage", { notificationMessageId: latest }) : null }
    },
    then({ sentRow, before, full, neutral, notice }) {
        sentRow.statusId == "ES_SENT"
        full == before.full + 1
        neutral == before.neutral
        notice.titleText.includes("About the follower notice")
    },
})

feature("internal messages: new, to a mailbox, a reply all, a reply to the sender only off the mailbox, and Undo", {
    when() {
        const fresh = post("send", { fromValue: "internal", toJson: chips(["party:ORG_ZIZI_JD"]), ccJson: chips(["party:ORG_ZIZI_BD"]), subject: "Team lunch",
            body: "<p>Friday at noon?</p>", fromPartyId: "ORG_ZIZI_BD" })
        const freshEvent = one("mantle.party.communication.CommunicationEvent", { communicationEventId: fresh.json.communicationEventIdList[0] })
        const freshRows = list("mantle.party.communication.CommunicationEventParty", { communicationEventId: fresh.json.communicationEventIdList[0] })
        const posted = post("send", { fromValue: "internal", toJson: chips(["list:BOSS_DEMO_MBX_OFFICE"]), subject: "Parking", body: "<p>The garage is open.</p>" })
        const postEvent = one("mantle.party.communication.CommunicationEvent", { communicationEventId: posted.json.communicationEventIdList[0] })
        const replied = post("send", { fromValue: "internal", parentCommEventId: "BOSS_DEMO_MAIL_IM3", toJson: chips(["party:ORG_ZIZI_JD"]), subject: "Re: x", body: "<p>Done</p>" })
        const replyEvent = one("mantle.party.communication.CommunicationEvent", { communicationEventId: replied.json.communicationEventIdList[0] })
        const toSender = post("send", { fromValue: "internal", parentCommEventId: "BOSS_DEMO_MAIL_POST2", replyToSenderOnly: "true", toJson: chips(["party:ORG_ZIZI_JD"]),
            subject: "Re: The office is closed on Monday", body: "<p>Yes, the garage too.</p>" })
        const senderEvent = one("mantle.party.communication.CommunicationEvent", { communicationEventId: toSender.json.communicationEventIdList[0] })
        const inMailbox = post("send", { fromValue: "internal", parentCommEventId: "BOSS_DEMO_MAIL_POST2", toJson: chips(["list:BOSS_DEMO_MBX_OFFICE"]),
            subject: "Re: The office is closed on Monday", body: "<p>It is closed too.</p>" })
        const mailboxReply = one("mantle.party.communication.CommunicationEvent", { communicationEventId: inMailbox.json.communicationEventIdList[0] })
        const undo = post("cancelSend", { communicationEventIdsJson: JSON.stringify(fresh.json.communicationEventIdList) })
        const afterUndo = one("mantle.party.communication.CommunicationEvent", { communicationEventId: fresh.json.communicationEventIdList[0] })
        const foreignFile = post("send", { fromValue: "internal", toJson: chips(["party:ORG_ZIZI_JD"]), subject: "x", body: "<p>x</p>",
            uploadsJson: JSON.stringify([{ location: "dbresource://ironstone/compose/ORG_ZIZI_JD/abc/secret.txt", name: "secret.txt" }]) })
        return { fresh, freshEvent, freshRows, posted, postEvent, replied, replyEvent, toSender, senderEvent, inMailbox, mailboxReply, undo, afterUndo, foreignFile }
    },
    then(v) {
        v.fresh.status == 200
        v.fresh.json.mode == "internal"
        // the from party is the user's, whatever the request said
        v.freshEvent.fromPartyId == "EX_JOHN_DOE"
        v.freshEvent.contentType == "text/html"
        v.freshRows.some((row) => row.partyId == "ORG_ZIZI_JD" && row.roleTypeId == "MessageTo")
        v.freshRows.some((row) => row.partyId == "ORG_ZIZI_BD" && row.roleTypeId == "MessageCc")
        v.postEvent.contactListId == "BOSS_DEMO_MBX_OFFICE"
        v.postEvent.fromPartyId == "EX_JOHN_DOE"
        v.replyEvent.parentCommEventId == "BOSS_DEMO_MAIL_IM3"
        v.replyEvent.rootCommEventId == "BOSS_DEMO_MAIL_IM1"
        v.replyEvent.toPartyId == "ORG_ZIZI_JD"
        v.senderEvent.contactListId == null
        v.senderEvent.toPartyId == "ORG_ZIZI_JD"
        v.mailboxReply.contactListId == "BOSS_DEMO_MBX_OFFICE"
        v.undo.json.statusId == "CeCancelled"
        v.afterUndo.statusId == "CeCancelled"
        v.foreignFile.errors.includes("Attachment not found")
    },
})

feature("an internal send queued offline goes once by its clientRef: a retry answers the first send's messages with duplicate", {
    when() {
        const ref = "internal-send-" + Date.now()
        const subject = "Offline note " + ref
        const request = { fromValue: "internal", toJson: chips(["party:ORG_ZIZI_JD", "list:BOSS_DEMO_MBX_OFFICE"]), subject, body: "<p>Queued while offline</p>",
            clientRef: ref }
        const first = post("send", request)
        const retry = post("send", request)
        const made = list("mantle.party.communication.CommunicationEvent", { fromPartyId: "EX_JOHN_DOE", subject })
        // a send that fails keeps no reference, so the retry with it, now with a recipient, sends
        const failedRef = ref + "-failed"
        const failedSubject = "Offline nobody " + ref
        const failed = post("send", { fromValue: "internal", toJson: "[]", subject: failedSubject, body: "<p>x</p>", clientRef: failedRef })
        const keptAfterFailure = list("moqui.service.OperationReceipt", { callerKey: failedRef })
        const fixed = post("send", { fromValue: "internal", toJson: chips(["party:ORG_ZIZI_JD"]), subject: failedSubject, body: "<p>x</p>", clientRef: failedRef })
        // Undo, then the same message sent again by its clientRef: it goes again, and a retry of that answers the new messages
        const undoRef = ref + "-undo"
        const undoSubject = "Offline undo " + ref
        const undoRequest = { fromValue: "internal", toJson: chips(["party:ORG_ZIZI_JD"]), subject: undoSubject, body: "<p>x</p>", clientRef: undoRef }
        const beforeUndo = post("send", undoRequest)
        const undone = post("cancelSend", { communicationEventIdsJson: JSON.stringify(beforeUndo.json.communicationEventIdList) })
        const afterUndo = post("send", undoRequest)
        const afterUndoRetry = post("send", undoRequest)
        const undoLive = list("mantle.party.communication.CommunicationEvent", { fromPartyId: "EX_JOHN_DOE", subject: undoSubject })
                .filter((event) => event.statusId != "CeCancelled")
        const features = sys(() => call("ironstone.comms.InboxServices.get#InboxSource", { operation: "features" }))
        return { first, retry, made, failed, keptAfterFailure, fixed, features, beforeUndo, undone, afterUndo, afterUndoRetry, undoLive, failedMade: list("mantle.party.communication.CommunicationEvent", { fromPartyId: "EX_JOHN_DOE", subject: failedSubject }) }
    },
    then(v) {
        v.first.status == 200
        v.first.json.duplicate == false
        v.first.json.communicationEventIdList.length >= 1
        v.retry.status == 200
        v.retry.json.duplicate == true
        v.retry.json.sent == true
        v.retry.json.communicationEventIdList == v.first.json.communicationEventIdList
        v.made.length == v.first.json.communicationEventIdList.length
        v.failed.errors.includes("Add a recipient")
        v.keptAfterFailure.length == 0
        v.fixed.json.duplicate == false
        v.failedMade.length == 1
        v.undone.json.statusId == "CeCancelled"
        v.afterUndo.json.duplicate == false
        v.afterUndo.json.sent == true
        v.afterUndo.json.communicationEventIdList != v.beforeUndo.json.communicationEventIdList
        v.afterUndoRetry.json.duplicate == true
        v.afterUndoRetry.json.communicationEventIdList == v.afterUndo.json.communicationEventIdList
        v.afterUndoRetry.json.statusId != "CeCancelled"
        v.undoLive.length == 1
        // what IronStone tells a client it may queue
        v.features.handled == true
        v.features.result.internalSendRef == true
    },
})

feature("a draft saved elsewhere since the client's copy is a conflict: the save and the send keep the server's, and a save retried by its saveRef is not", {
    when() {
        const ref = "draft-conflict-" + Date.now()
        const draft = { fromValue: identityValue, toJson: chips(["ada@math.example"]), subject: "Offline draft", body: "<p>One</p>", clientRef: ref }
        const first = post("saveDraft", Object.assign({ saveRef: ref + "-1" }, draft))
        const opened = get("composeData", { emailMessageId: first.json.emailMessageId })
        // another device saves it
        const elsewhere = post("saveDraft", { emailMessageId: first.json.emailMessageId, fromValue: identityValue, toJson: chips(["ada@math.example"]),
            subject: "Saved elsewhere", body: "<p>Two</p>", baseStamp: String(first.json.draftStamp), saveRef: ref + "-2" })
        // that save sent again after a lost answer, from the old stamp and not as stored: its saveRef is the draft's last, so no conflict with itself
        const resent = post("saveDraft", { emailMessageId: first.json.emailMessageId, fromValue: identityValue, toJson: chips(["ada@math.example"]),
            subject: "Saved elsewhere", body: "<p>Two, again</p>", baseStamp: String(first.json.draftStamp), saveRef: ref + "-2" })
        // the offline copy, edited from the first stamp
        const stale = post("saveDraft", Object.assign({}, draft, { emailMessageId: first.json.emailMessageId, subject: "Offline edit", baseStamp: String(first.json.draftStamp),
            saveRef: ref + "-3" }))
        capture.clear()
        const staleSend = post("send", Object.assign({}, draft, { emailMessageId: first.json.emailMessageId, subject: "Offline edit", baseStamp: String(first.json.draftStamp),
            saveRef: ref + "-4", holdSeconds: "0" }))
        const row = one("moqui.basic.email.EmailMessage", { emailMessageId: first.json.emailMessageId })
        return { first, opened, elsewhere, resent, stale, staleSend, row, captured: capture.last() }
    },
    then(v) {
        v.first.json.draftStamp > 0
        v.first.json.conflict == false
        v.opened.json.compose.draftStamp == v.first.json.draftStamp
        v.elsewhere.json.conflict == false
        // stamps that did not move would let a stale copy through
        v.elsewhere.json.draftStamp > v.first.json.draftStamp
        v.resent.json.conflict == false
        v.stale.status == 200
        v.stale.json.conflict == true
        v.stale.json.compose.subject == "Saved elsewhere"
        v.staleSend.json.conflict == true
        v.staleSend.json.sent != true
        v.staleSend.json.compose.subject == "Saved elsewhere"
        v.row.statusId == "ES_DRAFT"
        v.row.subject == "Saved elsewhere"
        v.row.body.includes("Two, again")
        v.captured == null
    },
})

feature("text blocks for the picker", {
    when() {
        sys(() => call(`${MAIL}.create#EmailTextBlock`, { title: "Thanks for your order", shortcut: "thx", bodyHtml: "<p>Thank you for your order!</p>" }))
        return { all: get("textBlocks", {}), some: get("textBlocks", { searchText: "thx" }) }
    },
    then({ all, some }) {
        all.json.textBlockList.some((block) => block.title == "Thanks for your order")
        some.json.textBlockList.length >= 1
    },
})

feature("another user may not send as john.doe: not from his identity, not his draft, not his internal message's Undo", {
    when() {
        const draft = post("saveDraft", { fromValue: identityValue, toJson: chips(["ada@math.example"]), subject: "Mine", body: "<p>Mine</p>" })
        const internal = post("send", { fromValue: "internal", toJson: chips(["party:ORG_ZIZI_BD"]), subject: "Mine too", body: "<p>x</p>" })
        login("joe.developer")
        try {
            return {
                identities: get("composeData", {}),
                send: post("send", { fromValue: identityValue, toJson: chips(["ada@math.example"]), subject: "Spoof", body: "<p>x</p>", holdSeconds: "0" }),
                discard: post("discard", { emailMessageId: draft.json.emailMessageId }),
                undo: post("cancelSend", { communicationEventIdsJson: JSON.stringify(internal.json.communicationEventIdList) }),
                privatePost: get("composeData", { contactListId: "BOSS_DEMO_MBX_LEAD" }),
                draftId: draft.json.emailMessageId,
            }
        } finally { login("john.doe") }
    },
    then(v) {
        !v.identities.json.compose.identityList.some((item) => item.value == identityValue)
        // his identity is one check for a send, a save and a send of a draft; another user's draft or message is not found
        v.send.errors.includes("Choose a mail account to send from")
        v.discard.errors.includes("not found")
        v.undo.errors.includes("not found")
        // Joe asked to join Leadership, so he sees its header, but he may not post yet
        v.privatePost.errors.includes("You may not post to mailbox Leadership")
        one("moqui.basic.email.EmailMessage", { emailMessageId: v.draftId }).statusId == "ES_DRAFT"
    },
})

feature("quick create's Email loads the composer in its one client mode, qvue, which reads its query from mScreen", {
    when() {
        const parameters = { recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST", recordTitle: "Set up the shared team calendar", lastStandalone: "-2" }
        const str = ec.screen.makeTest().rootScreen(comms).renderMode("qvue").render("Inbox/Compose", parameters, null)
        const qvt = ec.screen.makeTest().rootScreen(comms).renderMode("qvt").withStaticData().render("Inbox/Compose", parameters, null)
        ec.message.clearErrors()
        return { output: String(str.output || ""), errors: str.errorMessages.join(" | "), qvtStatus: qvt.status }
    },
    then({ output, errors, qvtStatus }) {
        errors == ""
        output.includes("module.exports")
        output.includes("MailCompose")
        output.includes("mScreen.parameters")
        !output.includes("curUrl")
        qvtStatus != 200
    },
})
