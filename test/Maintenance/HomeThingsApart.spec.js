// What a person does and has at home is nothing of an employer's in Maintenance: not in what they hand on as they leave (find#Assignments and transfer#Assignments,
// WorkOrders.js), for an administrator and for themselves at work, and not in the equipment that they hold (Resources.js assignedEquipment), where it takes no place either.
// Bob is in Jones Household, drives its car and has a repair there, and holds a drill and a repair of his work. Ned works there too. Run: ./moq test mr-boss --spec HomeThingsApart
const prefix = "MHA"
const HOME = prefix + "_HOME",
    BUSINESS = prefix + "_BUS"
const {id, system, make, organization, person, member, as, grant} = ec.resource
    .script("component://mr-mantle/test/party/HouseholdFixture.js")
    .fixture({prefix, artifact: "ironstone.spec.HomeThingsApart", call, login})
const ASSET = "mantle.product.asset.Asset"
const ASSIGNMENT = "mantle.product.asset.AssetPartyAssignment"
const WORK = "mantle.work.effort.WorkEffort"
const L = "ironstone.maintenance.LifecycleServices."
function thing(name, ownerPartyId, roleTypeId, fromDate = 0) {
    const assetId = id(name)
    make(ASSET, {...{assetId, assetName: name, ownerPartyId}, assetTypeEnumId: "AstTpEquipment", statusId: "AstInUse"})
    make(ASSIGNMENT, {assetId, partyId: id("BOB"), roleTypeId, fromDate})
}
function repair(name, organizationPartyId) {
    const workEffortId = id(name)
    const kind = {workEffortTypeEnumId: "WetTask", purposeEnumId: "WepMaintenance", statusId: "WeApproved"}
    make(WORK, {workEffortId, ...kind, workEffortName: name, organizationPartyId, ownerPartyId: organizationPartyId})
    make("mantle.work.maintenance.MaintenanceWorkOrder", {workEffortId, maintenanceKindEnumId: "MkCorrective", revision: 1})
    make(WORK + "Party", {workEffortId, partyId: id("BOB"), roleTypeId: "Assignee", fromDate: 0, statusId: "WeptAssigned"})
}
const holders = name =>
    Array.from(ec.entity.find(ASSIGNMENT).condition("assetId", id(name)).orderBy("fromDate").disableAuthz().list())
        .filter(row => !row.thruDate)
        .map(row => row.partyId)
        .join()

spec({
    setupSpec() {
        system(() => {
            organization(HOME, "Jones Household", true)
            organization(BUSINESS, "Bob Jones Consulting", false)
            make("moqui.security.UserGroup", {userGroupId: prefix + "_USERS", description: "Home things apart users"})
            grant(prefix, prefix + "_USERS", ["MANTLE_USER_ORG", "MANTLE_PRIVATE_CONTACT"])
            grant(prefix + "_ADMIN", "ADMIN", ["MANTLE_ACTIVE_ORG", "MANTLE_PRIVATE_CONTACT"], "AUTHZT_ALWAYS")
            person("BOB", BUSINESS, [BUSINESS, HOME])
            person("NED", BUSINESS, [BUSINESS])
            for (const name of ["BOB", "NED"])
                make("mantle.party.PartyRelationship", {
                    ...{fromPartyId: id(name), toPartyId: BUSINESS, relationshipTypeEnumId: "PrtEmployee"},
                    ...{fromRoleTypeId: "Employee", toRoleTypeId: "OrgInternal", fromDate: 0}
                })
            member("BOB", HOME, "HmkMember")
            thing("DRILL", BUSINESS, "Custodian")
            thing("CAR", HOME, "Operator")
            for (let i = 0; i < 101; i++) thing("TOY" + i, HOME, "Owner", 1000)
            repair("PUMP", BUSINESS)
            ec.resource.script("component://mr-mantle/service/mantle/work/RepairTasks.js").own(() => repair("SINK", HOME))
        })
    }
})

feature("an administrator, and Bob at work, are told of the drill and the pump, and never of the car and the sink", {
    when() {
        const listed = name =>
            as(name, undefined, () =>
                Array.from(call(L + "find#Assignments", {userId: id("BOB")}).resourceList, row =>
                    [row.resourceId, row.resourceName.replace(/^[^(]*\((\d+)\).*$/, "$1")].join(" ")
                ).join()
            )
        const {equipmentList} = as("john.doe", undefined, () =>
            call("ironstone.maintenance.EquipmentServices.get#AssignedEquipment", {partyId: id("BOB")})
        )
        return {
            admin: listed("john.doe"),
            self: listed("BOB"),
            held: Array.from(equipmentList, row => row.assetName)
        }
    },
    then({admin, self, held}) {
        admin == "workOrders 1,custody 1"
        self == admin
        held == ["DRILL"]
    }
})

feature("what he holds is handed on without the car, and nothing says that there is one", {
    when() {
        const out = as("john.doe", undefined, () => {
            try {
                call(L + "transfer#Assignments", {fromUserId: id("BOB"), toUserId: id("NED"), assignmentKind: "custody"})
                return ec.message.getErrorsString()
            } catch (error) {
                return String(error.message)
            } finally {
                ec.message.clearErrors()
            }
        })
        return {out, drill: holders("DRILL"), car: holders("CAR")}
    },
    then({out, drill, car}) {
        out == ""
        drill == id("NED")
        car == id("BOB")
    }
})
