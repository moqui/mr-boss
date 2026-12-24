// A team's working hours are the same for whoever asks: a calendar's work efforts name no organization, so the organization filters
// of an agent hide them, and a deadline is counted past those (mr-mantle BusinessTime.js).
// Run: ./moq test mr-boss --spec SupportHours
const {ids, users, asUser, system} = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const TEAM = "SHR_TEAM"
spec({
    setupSpec() {
        login("john.doe")
    }
})
feature("four hours from Friday 16:30 end on Monday at 12:30 for an agent, a manager and an administrator", {
    when() {
        system(() => {
            call("create#mantle.party.Party", {partyId: TEAM, partyTypeEnumId: "PtyOrganization", ownerPartyId: ids.organizationId})
            call("create#mantle.party.Organization", {partyId: TEAM, organizationName: "Hours team"})
            call("create#mantle.party.PartyRole", {partyId: TEAM, roleTypeId: "OrgTeam"})
            call("create#mantle.party.PartyRelationship", {
                fromPartyId: TEAM,
                toPartyId: ids.organizationId,
                relationshipTypeEnumId: "PrtOrgRollup",
                toRoleTypeId: "OrgInternal",
                fromDate: 0
            })
            call("mantle.work.CalendarServices.store#WorkingHours", {
                partyId: TEAM,
                workDays: "1,2,3,4,5",
                workStart: "09:00",
                workEnd: "17:00",
                timeZone: "America/Chicago"
            })
        })
        const due = () => {
            ec.artifactExecution.push("component://mr-boss/screen/CustomerService.xml", "AT_XML_SCREEN", "AUTHZA_VIEW", true)
            try {
                system(() => ec.resource.script("component://mr-mantle/service/mantle/Access.js").organizations())
                const out = call("mantle.work.CalendarServices.get#BusinessTimeDue", {
                    partyId: TEAM,
                    startDate: "2027-01-08T22:30:00Z",
                    minutes: 240
                })
                return [new Date(Number(out.dueDate)).toISOString(), out.configured]
            } finally {
                ec.artifactExecution.pop()
            }
        }
        return {told: [users.agent, users.manager, users.admin].map(username => asUser(username, due))}
    },
    then({told}) {
        told == Array(3).fill(["2027-01-11T18:30:00.000Z", true])
    }
})
