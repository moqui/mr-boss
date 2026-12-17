// The evaluation task of Assist on the calendar (mr-moqui docs/ai/Assist.md "Calendars"): an hour that three people have free is
// found and the meeting is made in it. The day is a Monday far off, with events of each, so the first hour is always 12:00. Run with a model, or with the
// replies in replay/ and no model:
//   moqui test mr-boss --agents --spec calendar --llm-profile claude-sonnet --runs 3
//   moqui test mr-boss --agents --spec calendar --replay runtime/components/addon/mr-boss/test/agent/replay

const TITLE = "Printer rollout review", BUSY = "Agent evaluation busy", DAY = "2031-06-02", THREE = ["EX_JOHN_DOE", "ORG_ZIZI_JD", "ORG_ZIZI_BD"]
const service_ = (name, parameters) => {
    const out = ec.service.sync().name(name).parameters(parameters || {}).disableAuthz().call() || {}
    if (ec.message.hasError()) { const why = ec.message.errorsString; ec.message.clearErrors(); throw Error(name + ": " + why) }
    return out
}
// the harness sets up and checks with no user
const asUser = (work) => {
    ec.user.internalLoginUser("john.doe")
    const was = ec.artifactExecution.disableAuthz()
    try { return work() } finally { if (!was) ec.artifactExecution.enableAuthz(); ec.user.logoutUser() }
}
const named = (name) => ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortName", name).list()

agentSpec({
    agent: "assist",
    surface: "drawer",
    user: "john.doe",
    setup() {
        asUser(() => {
            const at = (time) => ec.l10n.parseTimestamp(`${DAY} ${time}:00.000`, "yyyy-MM-dd HH:mm:ss.SSS", null, "US/Central")
            for (const [partyId, from, thru] of [["ORG_ZIZI_JD", "09:00", "10:30"], ["EX_JOHN_DOE", "10:00", "12:00"], ["ORG_ZIZI_BD", "13:00", "14:30"]])
                service_("mantle.work.EventServices.create#Event", { workEffortName: BUSY, ownerPartyId: partyId, assignToPartyId: partyId, estimatedStartDate: at(from), estimatedCompletionDate: at(thru) })
        })
    },
    cleanup() { asUser(() => { for (const event of named(BUSY)) service_("update#mantle.work.effort.WorkEffort", { workEffortId: event.workEffortId, statusId: "WeCancelled" }) }) },
    tasks: [
        {
            name: "find a free hour for three people",
            start: "/apps/Commons/Calendar",
            say: `Joe Developer, Bob Developer and I need an hour together on Monday, June 2, 2031, in working hours. Find the first one we all have free and make the meeting "${TITLE}" in it, with both of them invited.`,
            approvals: ["approve"],
            cleanup() { asUser(() => { for (const event of named(TITLE)) service_("mantle.work.EventServices.cancel#EventOccurrence", { workEffortId: event.workEffortId }) }) },
            expect: {
                called: [{ tool: "run_tool", args: { name: "calendar_free" } }, { tool: "run_tool", args: { name: "event_create" } }],
                held: 1,
                maxWrongCalls: 1,
            },
            verify() {
                asUser(() => {
                    const [event, ...more] = named(TITLE).filter((one) => one.statusId !== "WeCancelled")
                    assert(event && !more.length, "one meeting was asked for")
                    const from = Number(String(event.estimatedStartDate)), thru = Number(String(event.estimatedCompletionDate))
                    assert(thru - from === 3600000, "it is not an hour long")
                    const people = ec.entity.find("mantle.work.effort.WorkEffortParty").condition("workEffortId", event.workEffortId).list().map((one) => one.partyId)
                    assert(THREE.every((id) => people.includes(id)), "on it are " + people.join())
                    assert(ec.l10n.format(event.estimatedStartDate, "yyyy-MM-dd HH:mm") === DAY + " 12:00", "it starts at " + ec.l10n.format(event.estimatedStartDate, "yyyy-MM-dd HH:mm"))
                })
            },
        },
    ],
})
