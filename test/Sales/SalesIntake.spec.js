// Sales' lead intake in BOSS (impl-sales P5; design-sales §1.4 Comms hooks, §3 Leads, §9 LeadSources): Create lead on a mail
// message, offered in Mail's message-actions slot (the ext items of Comms/Inbox/Mail) and posted through Mail's createRecord and
// Comms' create-from provider, makes a lead of sales.rep's with the message as its source (filed on it) and answers the same lead
// again; another app's user is refused, and is not offered Log call on opportunity, which a rep's voicemail and call offer; Create lead on a chat message (Chat's createFrom, kind lead) does the same; the record-lookup and contact-card providers answer the lead to its rep; LeadSources' one
// qvt render shows the UTM map and the teams' intake addresses. The rules are Mantle's SalesLeadIntake; the demo inquiry is
// data/demo/70Sales.xml's P5 block.
// Run: ./moq test mr-boss --spec SalesIntake
const lib = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {ids, users, asUser, system, page} = lib
const comms = "component://mr-boss/screen/Comms.xml"
const OPPORTUNITY = "mantle.sales.opportunity.SalesOpportunity"
const MESSAGE = "BOSS_SAL_SPEC_INQUIRY"

function post(path, parameters) {
    const result = ec.screen
        .makeTest()
        .rootScreen(comms)
        .render(path, parameters || {}, "post")
    let json = null
    try {
        json = JSON.parse(String(result.output || ""))
    } catch (error) {
        json = null
    }
    const errors = Array.from(result.errorMessages || []).join(" | ")
    ec.message.clearErrors()
    return {status: result.status, errors, json: json || {}}
}
function extActions(path) {
    const result = ec.screen
        .makeTest()
        .rootScreen("component://webroot/screen/webroot.xml")
        .render("extItems/apps/" + path, {}, null)
    ec.message.clearErrors()
    try {
        return Array.from(JSON.parse(String(result.output || "{}")).actions || [])
    } catch (error) {
        return []
    }
}
// The providers of a hook as the user (call#Providers checks the user's apps whatever the caller's authorization)
function providers(hook, parameters) {
    return system(
        () =>
            ec.service.sync().name("org.moqui.ui.ShellServices.call#Providers").parameters({hook, parameters}).call()?.results ||
            []
    )
}

spec({
    setupSpec() {
        login("john.doe")
        system(() =>
            call("store#moqui.basic.email.EmailMessage", {
                emailMessageId: MESSAGE,
                emailAccountId: "BOSS_SAL_INTAKE_MAIL",
                statusId: "ES_RECEIVED",
                contentType: "text/plain",
                receivedDate: ec.user.nowTimestamp,
                messageDate: ec.user.nowTimestamp,
                isRead: "N",
                hasAttachment: "N",
                fromAddress: "quinn@fabricam-prospect.example",
                fromName: "Quinn Rivera",
                toAddresses: "sales@retail.example",
                subject: "Fwd: Counters for a pop-up store",
                bodyText: "We open a pop-up store in March and need two counters.",
                messageId: "<spec-popup@fabricam-prospect.example>",
                rootEmailMessageId: MESSAGE
            })
        )
    }
})

feature(
    "Create lead on a mail message makes the rep's lead with the message as its source, once; another app's user is refused",
    {
        when() {
            const offered = asUser(users.rep, () => extActions("Comms/Inbox/Mail"))
            // a Sales user who cannot read the intake mailbox (sales.rep3, Ziziwork Sales) files nothing, refused as for a message
            // that is not there (P5 review)
            const unread = asUser(users.otherRep, () => post("Inbox/Mail/createRecord", {kind: "lead", emailMessageId: MESSAGE}))
            const missing = asUser(users.otherRep, () =>
                post("Inbox/Mail/createRecord", {kind: "lead", emailMessageId: "BOSS_SAL_SPEC_NONE"})
            )
            const unreadIntakes = system(() =>
                ec.entity
                    .find("mantle.sales.opportunity.SalesLeadIntake")
                    .condition("organizationPartyId", ids.otherOrganizationId)
                    .condition("receivedByUserId", "in", ["BOSS_SAL_REP3"])
                    .count()
            )
            const made = asUser(users.rep, () => post("Inbox/Mail/createRecord", {kind: "lead", emailMessageId: MESSAGE}))
            const again = asUser(users.rep, () => post("Inbox/Mail/createRecord", {kind: "lead", emailMessageId: MESSAGE}))
            const refused = asUser(users.otherApp, () => post("Inbox/Mail/createRecord", {kind: "lead", emailMessageId: MESSAGE}))
            const leadId = made.json.recordId
            const lead = system(() =>
                ec.entity
                    .find(OPPORTUNITY)
                    .condition("salesOpportunityId", leadId || "-")
                    .one()
            )
            const owner = system(() =>
                Array.from(
                    ec.entity
                        .find("mantle.sales.opportunity.SalesOpportunityParty")
                        .condition({salesOpportunityId: leadId || "-", roleTypeId: "SalesRepresentative"})
                        .list()
                ).map(row => row.partyId)
            )
            const filed = system(() =>
                ec.entity
                    .find("mantle.party.communication.CommunicationEventRecord")
                    .condition({recordEntityName: OPPORTUNITY, recordId: leadId || "-"})
                    .count()
            )
            const intake = system(() =>
                ec.entity
                    .find("mantle.sales.opportunity.SalesLeadIntake")
                    .condition("salesOpportunityId", leadId || "-")
                    .one()
            )
            // the providers as the rep: the lead's card, and the inquirer (no party) as the lead
            const card = asUser(users.rep, () =>
                providers("record-lookup", {operation: "card", recordEntityName: OPPORTUNITY, recordId: leadId})
                    .map(result => result.card)
                    .find(found => found && found.id === leadId)
            )
            const contact = asUser(users.rep, () =>
                providers("contact-card", {address: "quinn@fabricam-prospect.example"})
                    .map(result => result.card)
                    .find(found => found && found.url)
            )
            // Log call on opportunity: in a voicemail's and a call's actions for a Sales user only (BOSS_SAL_LOG_CALL)
            const repVoicemail = asUser(users.rep, () => extActions("Comms/Calls/Voicemail")).map(action => action.name)
            const repCall = asUser(users.rep, () => extActions("Comms/Calls/Call")).map(action => action.name)
            const otherVoicemail = asUser(users.otherApp, () => extActions("Comms/Calls/Voicemail")).map(action => action.name)
            return {
                offered,
                unread,
                missing,
                unreadIntakes,
                made,
                again,
                refused,
                leadId,
                lead,
                owner,
                filed,
                intake,
                card,
                contact,
                repVoicemail,
                repCall,
                otherVoicemail
            }
        },
        then(r) {
            r.offered.some(action => action.name === "sales.createLead" && action.slot === "message-actions")
            r.unread.errors != ""
            r.unread.json.recordId == null
            r.unread.errors.replace(MESSAGE, "-") == r.missing.errors.replace("BOSS_SAL_SPEC_NONE", "-")
            r.unreadIntakes == 0
            r.made.errors == ""
            r.leadId != null
            r.made.json.url.includes("OpportunityDetail?salesOpportunityId=" + r.leadId)
            r.lead.typeEnumId == "SotLead"
            r.lead.organizationPartyId == ids.organizationId
            r.lead.opportunityName == "Counters for a pop-up store"
            r.owner.includes("BOSS_SAL_REP")
            r.filed == 1
            r.intake.sourceKindEnumId == "SlisEmailMessage"
            r.intake.submittedEmail == "quinn@fabricam-prospect.example"
            r.again.errors == ""
            r.again.json.recordId == r.leadId
            r.refused.errors != ""
            r.refused.json.recordId == null
            r.card.title == "Counters for a pop-up store"
            r.contact.url.includes(r.leadId)
            r.contact.name == "Quinn Rivera"
            r.repVoicemail.includes("sales.logCall")
            r.repVoicemail.includes("sales.createLead")
            r.repCall.includes("sales.logCall")
            !r.otherVoicemail.includes("sales.logCall")
        }
    }
)

feature("LeadSources renders once in qvt with the UTM map and the teams' intake addresses", {
    when() {
        return {sources: asUser(users.admin, () => page("Settings/LeadSources", {organizationPartyId: ids.organizationId}))}
    },
    then({sources}) {
        sources.errors.length == 0
        sources.output.includes("Tracked links")
        sources.output.includes("newsletter")
        sources.output.includes("Mail intake")
        sources.output.includes("sales+leads@")
    }
})

feature(
    "Create lead on a chat message makes the rep's lead from it, the message filed on it; one not in the room files nothing",
    {
        when() {
            const {room, sent} = asUser(users.rep, () => {
                const room = post("Chat/createRoom", {roomTypeEnumId: "private", roomName: "Sales intake spec"})
                const sent = post("Chat/send", {
                    chatRoomId: room.json.chatRoomId,
                    body: "<p>Walk-in asked about racking for two stores</p>",
                    clientRef: "sal-intake-1"
                })
                return {room, sent}
            })
            const chatRoomId = room.json.chatRoomId
            // sales.rep2, a Sales user not in the room (P5 review)
            const outsider = asUser(users.rep2, () =>
                post("Chat/createFrom", {chatRoomId, eventSeq: sent.json.eventSeq, kind: "lead"})
            )
            const outsiderIntakes = system(() =>
                ec.entity
                    .find("mantle.sales.opportunity.SalesLeadIntake")
                    .condition({sourceKindEnumId: "SlisChatMessage", sourceKey: chatRoomId + ":" + sent.json.eventSeq})
                    .count()
            )
            const made = asUser(users.rep, () =>
                post("Chat/createFrom", {chatRoomId, eventSeq: sent.json.eventSeq, kind: "lead"})
            )
            const leadId = made.json.recordId
            const lead = system(() =>
                ec.entity
                    .find(OPPORTUNITY)
                    .condition("salesOpportunityId", leadId || "-")
                    .one()
            )
            const filed = system(() =>
                ec.entity
                    .find("mantle.party.communication.CommunicationEventRecord")
                    .condition({recordEntityName: OPPORTUNITY, recordId: leadId || "-"})
                    .count()
            )
            return {room, outsider, outsiderIntakes, made, leadId, lead, filed}
        },
        then(r) {
            r.room.errors == ""
            r.outsider.errors != ""
            r.outsider.json.recordId == null
            r.outsiderIntakes == 0
            r.made.errors == ""
            r.leadId != null
            r.lead.opportunityName == "Walk-in asked about racking for two stores"
            r.filed == 1
        }
    }
)

// Big-Reviews1 6.11 (Easy-Wins B-7): Log call from a call files its time and, when asked, its live transcript, only for a host
// of the call; another Sales user, no participant, is refused the call; a summary with no model set up files nothing
feature("Log call files a call host's transcript on the deal; a member or a stranger is refused; no model, no summary", {
    when() {
        const S = "BOSS_SAL_SPEC_CALL"
        const at = seconds => new Date(Date.now() + seconds * 1000)
        const rep = system(() => ec.entity.find("moqui.security.UserAccount").condition("username", users.rep).one().userId)
        system(() => {
            const make = (entity, fields) => ec.entity.makeValue(entity).setAll(fields).create()
            make("moqui.call.CallSession", {
                callSessionId: S,
                statusId: "CssEnded",
                kindEnumId: "CskDirect",
                startedByUserId: rep,
                startedDate: at(-200),
                answeredDate: at(-180),
                endedDate: at(-60)
            })
            make("moqui.call.CallParticipant", {
                callParticipantId: S,
                callSessionId: S,
                userId: rep,
                roleEnumId: "CprHost",
                admissionStatusId: "CasAdmitted"
            })
            // sales.rep2 was in the call, a member and not its host
            make("moqui.call.CallParticipant", {
                callParticipantId: S + "_M",
                callSessionId: S,
                userId: ec.entity.find("moqui.security.UserAccount").condition("username", users.rep2).one().userId,
                roleEnumId: "CprMember",
                admissionStatusId: "CasAdmitted"
            })
            make("moqui.call.CallCaptions", {callSessionId: S, transcriptStartedDate: at(-180)})
            make("moqui.call.CallTranscript", {
                callTranscriptId: S,
                callSessionId: S,
                speaker: "Sales Representative",
                text: "We can ship the refit in March.",
                statusId: "CtsDone",
                createdDate: at(-170),
                transcriptStartedDate: at(-180)
            })
        })
        const service = "ironstone.sales.ContextServices."
        const log = attach => ({salesOpportunityId: ids.deals.wingtip, summary: "Refit timing", callSessionId: S, attach})
        const run = (username, name, parameters) =>
            asUser(username, () => {
                ec.message.pushErrors()
                try {
                    const out =
                        ec.service
                            .sync()
                            .name(service + name)
                            .parameters(parameters)
                            .requireNewTransaction(true)
                            .call() || {}
                    return Object.assign({error: ec.message.hasError() ? ec.message.getErrorsString() : ""}, out)
                } catch (error) {
                    return {error: String(error.message || error)}
                } finally {
                    ec.message.clearErrors()
                    ec.message.popErrors()
                }
            })
        const values = run(users.rep, "get#CallLogValues", {callSessionId: S}).values
        const filed = run(users.rep, "log#Call", log("transcript"))
        const body = system(
            () =>
                ec.entity
                    .find("mantle.party.communication.CommunicationEvent")
                    .condition("communicationEventId", filed.communicationEventId || "-")
                    .one()?.body
        )
        return {
            values,
            filed,
            body,
            member: run(users.rep2, "log#Call", log("transcript")),
            stranger: run(users.manager, "log#Call", log("transcript")),
            summary: run(users.rep, "log#Call", Object.assign(log("summary"), {summaryNoticeSeen: "Y"}))
        }
    },
    then({values, filed, body, member, stranger, summary}) {
        member.error.includes("TRANSCRIPT_UNAVAILABLE")
        values.direction == "out" && values.durationMinutes == 2
        values.transcriptAvailable == true && values.summaryAvailable == false
        filed.error == ""
        body.includes("Refit timing") && body.includes("We can ship the refit in March.")
        stranger.error.includes("RECORD_UNAVAILABLE")
        summary.error.includes("TRANSCRIPT_UNAVAILABLE")
    }
})
