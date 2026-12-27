// The messages held for review (ironstone.customerservice.ChannelServices find#HeldRequests and find#ServiceRoutes' held rows,
// Channels.js heldRows; screen/CustomerService/Cases/HeldRequests.xml): a case worker finds those of their queues with the count
// Cases shows, reads one as text and dismisses it on the page (its one render, qvt), and who may not change cases has neither the
// list nor its tab; what waits in the restricted Privacy queue is its team's to read and decide, and Channel routing tells a
// manager outside the team only that it waits, since when, for whom and what to do when nobody can decide it. Who may accept or
// dismiss is Mantle's SupportChannels. Run: ./moq test mr-boss --spec CustomerServiceHeld
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page} = lib
const C = "ironstone.customerservice.ChannelServices."
const run = String(Date.now()).slice(-7)
const made = {}

// a message as an intake files one it holds: Submitted in the queue, from a sender who is no customer, with why
function hold(key, requestCategoryId, description) {
    system(() => {
        const {partyId} = invoke("mantle.party.PartyServices.create#Person", {firstName: "Hester", lastName: key + run})
        const {requestId} = invoke("mantle.request.RequestServices.create#Request", {
            requestName: "HELD " + key + " " + run,
            description,
            statusId: "ReqSubmitted",
            requestTypeEnumId: "RqtSupport",
            requestCategoryId,
            salesChannelEnumId: "ScEmail",
            filedByPartyId: partyId
        })
        ec.resource
            .script("component://mr-mantle/service/mantle/request/Channels.js")
            .noteHeld(requestId, "an unknown sender, hester@example.net")
        made[key] = requestId
    })
}
const list = (user, parameters = {}) =>
    asUser(user, () => invoke(C + "find#HeldRequests", {appRoot: "CustomerService", ...parameters}), false)
const routed = user =>
    asUser(
        user,
        () =>
            Array.from(
                invoke(C + "find#ServiceRoutes", {appRoot: "CustomerService", organizationPartyId: ids.organizationId}).routing
                    .held
            ),
        false
    )
const idsOf = rows => Array.from(rows).map(row => row.requestId)
const queueRow = () =>
    ec.entity.find("mantle.request.support.ServiceQueue").condition("requestCategoryId", ids.privacyQueueId).disableAuthz()

spec({
    setupSpec() {
        login("john.doe")
        hold("support", ids.supportQueueId, 'Is this <b>free</b>?\n<img src="https://tracker.example.net/seen.png">')
        hold("privacy", ids.privacyQueueId, "Erase what you hold on me")
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature(
    "a case worker finds what is held in their queues, reads it as text and dismisses it; who may not change cases has no list",
    {
        when() {
            const {held, heldCount} = list(users.agent)
            const counted = list(users.agent, {countOnly: true})
            const drawn = asUser(users.agent, () => page("Cases/HeldRequests", {madeCaseId: "HELD_MADE"}))
            const refused = asUser(users.read, () => refusal(C + "find#HeldRequests", {appRoot: "CustomerService"}), false)
            const absent = asUser(users.read, () => page("Cases/HeldRequests"))
            const dismissed = asUser(users.agent, () =>
                page("Cases/HeldRequests/reviewHeld", {requestId: made.support, decision: "dismiss", reason: "Spam"})
            )
            // one that is decided already is no refusal: the list is drawn again without it
            const again = asUser(users.agent, () =>
                page("Cases/HeldRequests/reviewHeld", {requestId: made.support, decision: "accept"})
            )
            return {
                again,
                row: Array.from(held).find(row => row.requestId === made.support),
                listed: idsOf(held),
                heldCount,
                counted,
                drawn,
                refused,
                absent,
                dismissed,
                left: list(users.agent, {countOnly: true}).heldCount
            }
        },
        then(r) {
            r.row.canDecide === true && r.row.queueText === "Support" && r.row.waitText === ""
            r.row.fromText.includes("Hester") && r.row.reasonText.includes("unknown sender")
            !r.listed.includes(made.privacy)
            r.heldCount === r.listed.length
            r.counted.heldCount === r.heldCount && r.counted.held.length === 0
            r.drawn.errors == []
            r.drawn.output.includes("HELD support " + run)
            // the case made of one before it, to open
            /CaseDetail\?[^"']*requestId=HELD_MADE/.test(r.drawn.output)
            // its text, never its markup
            !/<img[^>]*tracker\.example\.net/.test(r.drawn.output)
            r.refused.includes("SUPPORT_CASE_EDIT is required")
            !r.absent.output.includes("HELD support")
            r.dismissed.errors == []
            r.again.errors == []
            r.left === r.heldCount - 1
        }
    }
)

feature(
    "what is held in a restricted queue is its team's; Channel routing tells a manager outside it only that it waits, and for whom",
    {
        when() {
            const team = list(users.admin).held
            const [ofTeam, ofManager] = [routed(users.admin), routed(users.manager)]
            const waiting = () => routed(users.manager).filter(row => row.waitText)
            const out = {
                team: Array.from(team).find(row => row.requestId === made.privacy),
                manager: idsOf(list(users.manager).held),
                routedTeam: ofTeam.find(row => row.requestId === made.privacy),
                routedManager: ofManager.filter(row => row.waitText),
                all: JSON.stringify(ofManager)
            }
            // nobody on the team can sign in, then the queue ended: what to do first
            const accounts = ec.entity.find("moqui.security.UserAccount").condition("userId", "BOSS_CS_ADMIN").disableAuthz()
            accounts.updateAll({disabled: "Y"})
            out.nobody = waiting()[0].waitText
            accounts.updateAll({disabled: "N"})
            queueRow().updateAll({thruDate: ec.user.nowTimestamp})
            out.ended = waiting()[0]?.waitText
            queueRow().updateAll({thruDate: null})
            return out
        },
        then(r) {
            r.team.canDecide === true && r.team.messageText === "Erase what you hold on me"
            !r.manager.includes(made.privacy)
            r.routedTeam.canDecide === true && r.routedTeam.requestName.includes("HELD privacy")
            r.routedManager.length === 1
            const [row] = r.routedManager
            row.waitText === "Waits for Retail privacy team, who alone read and decide it"
            row.queueText === "Privacy" && row.channelText !== "" && row.dateText !== ""
            row.canDecide === false
            ;[row.requestId, row.requestName, row.fromText, row.reasonText] == ["", "", "", ""]
            ;[made.privacy, "HELD privacy", "Hester", "Erase"].every(text => !r.all.includes(text))
            r.nobody.includes("add someone in Agent teams")
            r.ended.includes("start it again in Queues, restricted and with its team Retail privacy team")
        }
    }
)
