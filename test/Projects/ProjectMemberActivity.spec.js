// What a project's member reads through their organization's filters: the comments and changes on its Activity page, and the sums of
// a milestone. A view with no alias of a field that a filter reads finds nothing for such a user, and specs run with
// authorization off do not show it.
// Run: ./moq test mr-boss --spec ProjectMemberActivity
const PROJECT = "IRON",
    ITEM = "IRON-3",
    TEXT = "BOSS_TEST the member's activity"
// the demo's item as other specs read it, put back at the end
const before = {}
const system = run => {
    const was = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!was) ec.artifactExecution.enableAuthz()
    }
}
spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        login("john.doe")
        system(() => {
            call("update#mantle.work.effort.WorkEffort", {workEffortId: ITEM, ...before.item})
            ec.entity.find("mantle.work.effort.WorkEffortCommEvent").condition("communicationEventId", before.eventId).deleteAll()
        })
    }
})
feature("a member of a project sees the comments and changes on its Activity page, and the hours of its milestones", {
    when() {
        system(() => {
            const {priority, estimatedWorkTime} = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", ITEM).one()
            before.item = {priority, estimatedWorkTime}
            const {communicationEventId} = call("create#mantle.party.communication.CommunicationEvent", {
                communicationEventTypeId: "Comment",
                fromPartyId: ec.user.userAccount.partyId,
                entryDate: ec.user.nowTimestamp,
                subject: TEXT,
                body: TEXT
            })
            before.eventId = communicationEventId
            call("create#mantle.work.effort.WorkEffortCommEvent", {workEffortId: ITEM, communicationEventId})
            // the demo has the item in a milestone
            call("update#mantle.work.effort.WorkEffort", {workEffortId: ITEM, estimatedWorkTime: 12})
            call("update#mantle.work.effort.WorkEffort", {workEffortId: ITEM, priority: 7})
        })
        login("joe.developer")
        ec.artifactExecution.push("component://mr-boss/screen/Projects.xml", "AT_XML_SCREEN", "AUTHZA_VIEW", true)
        try {
            system(() => ec.resource.script("component://mr-mantle/service/mantle/Access.js").organizations())
            const out = call("mantle.work.ProjectServices.get#ProjectActivity", {workEffortId: PROJECT})
            const list = Array.from(out.activityList || [])
            const {milestoneStatsList} = call("mantle.work.ProjectServices.get#ProjectMilestoneSummary", {workEffortId: PROJECT})
            return {
                hours: Array.from(milestoneStatsList || []).reduce((sum, row) => sum + toDecimal(row.estimatedWorkTime ?? 0).toNumber(), 0),
                kinds: Array.from(new Set(list.map(row => row.kind))).sort(),
                comment: list.some(row => JSON.stringify(row).includes(TEXT)),
                failed: Array.from(out.failedSources || [])
            }
        } finally {
            ec.artifactExecution.pop()
        }
    },
    then({hours, kinds, comment, failed}) {
        hours >= 12
        failed.length == 0
        comment
        kinds.includes("comment") && kinds.includes("change")
    }
})
