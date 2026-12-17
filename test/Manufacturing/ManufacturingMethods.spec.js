// Manufacturing's methods (impl-manufacturing P2), the checks of its fixed findings: a replayed demo standard keeps the
// routing's approval and its dependency at the release boundary (f7978c8e); Copy operations offers the operation templates
// (fd119ab1); New BOM is shown to a reader disabled with the access it needs, with no dialog (edd77f0b). P2's "usable when"
// is the acceptance ManufacturingMethodsUsable; the rules are mr-mantle's, the refusals ManufacturingAccess's.
// Run: ./moq test mr-boss --spec ManufacturingMethods
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, system, invoke, page} = lib
const access = "ironstone.manufacturing.AccessServices.",
    R = "mantle.work.RoutingServices."
const find = (entity, conditions) =>
    Array.from(ec.entity.find(entity).condition(conditions).disableAuthz().list()).map(row => row.getMap())
// the screens' service calls inherit their screen's authorization: artifact authorization is off and each service's own
// permission check refuses
const as = (user, action) => asUser(user, action, false)
spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("replaying a demo standard preserves the routing approval and its dependency at the release boundary", {
    when() {
        const standard = "mantle.work.method.RoutingOperationStandard"
        const date = system(() => {
            const row = find(standard, {routingOperationStandardId: "BOSS_MFG_STD_A_10"})[0]
            invoke("store#" + standard, row)
            return row.fromDate
        })
        return as(users.method, () => {
            const detail = asOfDate => invoke(R + "get#RoutingDetail", {workEffortId: ids.routingId, asOfDate})
            return {before: detail(new Date(Number(date) - 1)), at: detail(date)}
        })
    },
    then({before, at}) {
        before.releasedOperationRows.length == 0
        at.releasedOperationRows.length == 2
        at.releasedOperationRows[0].routingOperationStandardId == "BOSS_MFG_STD_A_10"
        at.releasedOperationRows[1].routingOperationStandardId == "BOSS_MFG_STD_A_20"
        at.releasedOperationRows[1].predecessorWorkEffortIds == at.releasedOperationRows[0].workEffortId
        at.releasedOperationRows[0].workEffortName == "Assemble"
    }
})

feature("Copy operations offers the operation templates for a new routing", {
    when() {
        return as(users.method, () => {
            const routing = invoke(R + "store#Routing", {
                organizationPartyId: "ORG_ZIZI_RETAIL",
                workEffortName: "Spec copy choices routing",
                changeReason: "Spec routing"
            }).routing
            const options = invoke(access + "get#Choices", {
                choice: "operationSources",
                workEffortId: routing.workEffortId
            }).options
            return {sources: options.map(row => row.value)}
        })
    },
    then({sources}) {
        ids.templateIds.every(id => sources.includes(id))
    }
})

feature("New BOM is shown to a reader disabled with the access it needs, with no dialog", {
    when() {
        return asUser(users.read, () => page("BillsOfMaterials", {}, "qvt"))
    },
    then(list) {
        list.status == 200
        list.errors.length == 0
        !list.output.includes('id="NewBomDialog"')
        list.output.includes("New BOM: Needs")
    }
})
