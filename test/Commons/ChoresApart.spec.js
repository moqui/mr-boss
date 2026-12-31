// The lists of tasks that BOSS reads by itself leave a household's chores out (Mantle's WorkScope.js withoutOwnService): a contact's tasks in the household's
// own request, and in a business's request the work to put time on and what somebody hands on as they leave, where no other work of the household is either.
// Bob is in Jones Household and an administrator of the server. Run: ./moq test mr-boss --spec ChoresApart
const prefix = "CHA"
const HOME = prefix + "_HOME",
    BUSINESS = prefix + "_BUS"
const {id, system, make, organization, person, member, allow, as, grant} = ec.resource
    .script("component://mr-mantle/test/party/HouseholdFixture.js")
    .fixture({prefix, artifact: "ironstone.spec.ChoresApart", call, login})
const chores = ec.resource.script("component://mr-mantle/service/mantle/work/ChoreAccess.js")
const WORK = "mantle.work.effort.WorkEffort"
const run = (household, service, parameters) => as("BOB", household, () => call(service, parameters))
function task(name, organizationPartyId, more = {}) {
    make(WORK, {
        workEffortId: id(name),
        workEffortTypeEnumId: "WetTask",
        purposeEnumId: "WepTask",
        statusId: "WeInPlanning",
        workEffortName: name,
        organizationPartyId,
        ownerPartyId: organizationPartyId,
        ...more
    })
    make(WORK + "Party", {
        workEffortId: id(name),
        partyId: id("BOB"),
        roleTypeId: "Assignee",
        fromDate: 0,
        statusId: "WeptAssigned"
    })
}

spec({
    setupSpec() {
        system(() => {
            organization(HOME, "Jones Household", true)
            organization(BUSINESS, "Bob Jones Consulting", false)
            make("moqui.security.UserGroup", {userGroupId: prefix + "_USERS", description: "Chores apart users"})
            grant(prefix, prefix + "_USERS", ["MANTLE_USER_ORG", "MANTLE_PRIVATE_CONTACT"])
            person("BOB", HOME, [BUSINESS, HOME], ["ADMIN"])
            member("BOB", HOME, "HmkMember")
            allow("BOB", HOME, "CHORE_VIEW")
            task("REPORT", BUSINESS)
            task("SHOPPING", HOME)
            chores.own(() => task("DISHES", HOME, {purposeEnumId: chores.PURPOSE, statusFlowId: chores.FLOW}))
        })
    }
})

feature("a contact's tasks, the work to put time on and what is handed on have no chore", {
    when() {
        const items = term =>
            Array.from(
                run(undefined, "ironstone.projects.TimeServices.search#TimeItems", {term}).optionList,
                row => row.value
            ).filter(value => value.startsWith(prefix))
        const {taskList} = run(HOME, "ironstone.commons.ContactServices.get#ContactActivity", {partyId: id("BOB"), tab: "tasks"})
        const {resourceList} = run(undefined, "ironstone.admin.LifecycleServices.find#Assignments", {userId: id("BOB")})
        const tasks = Array.from(resourceList).find(row => row.resourceId === "tasks")
        return {
            contact: Array.from(taskList, row => row.workEffortName),
            assigned: items(null),
            found: items(prefix + "_"),
            handedOn: tasks?.resourceName
        }
    },
    then({contact, assigned, found, handedOn}) {
        contact == ["SHOPPING"]
        assigned == [prefix + "_REPORT"]
        found == [prefix + "_REPORT"]
        handedOn.match(/\b1\b/) != null
    }
})
