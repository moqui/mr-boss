// Manufacturing's subcontracting (impl-manufacturing P14; design-manufacturing §7 SubcontractDetail), the checks of its fixed
// findings on the demo's ordered subcontract (demo/44Warehouse.xml BOSS_WH_SUB on BOSS_WH_SUB_PO): a buyer, who is offered
// neither the custody facility nor the lead time, saves the price basis and the planner's custody facility stays (da9ca546);
// SubcontractDetail of an operation on a purchase line with no agreement names the order (168e0651). P14's "usable when" is
// the acceptance ManufacturingSubcontractingUsable; the rules are mr-mantle's ProductionSubcontract.
// Run: ./moq test mr-boss --spec ManufacturingSubcontracting
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, system, invoke, page} = lib
const P = "mantle.work.ProductionServices."
const SUBCONTRACT = "mantle.work.production.ProductionSubcontract"
const one = (entity, conditions) => ec.entity.find(entity).condition(conditions).disableAuthz().one()
// a transition as its form posts it, as the user with artifact authorization on: its error messages, "" when it succeeds
function post(user, path, parameters) {
    return asUser(user, () => {
        const result = ec.screen
            .makeTest()
            .rootScreen("component://mr-boss/screen/Manufacturing.xml")
            .render(path, parameters, "post")
        const errors = Array.from(result.errorMessages || []).join(" | ")
        ec.message.clearErrors()
        return errors
    })
}

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("a buyer saves the price basis of an ordered subcontract, and the planner's custody facility stays", {
    when() {
        const agreement = one(SUBCONTRACT, {operationWorkEffortId: ids.operationId})
        const note = agreement.priceBasisNote
        try {
            // the form as a buyer posts it: SubcontractDetail hides the custody facility, the lead time and the reason from one
            const errors = post(users.buyer, "Subcontracting/SubcontractDetail/storeSubcontract", {
                workEffortId: ids.operationId,
                productionSubcontractId: agreement.productionSubcontractId,
                expectedRevision: agreement.revision,
                operationKey: "spec-p14-buyer-price-basis-" + Date.now(),
                canEditAgreement: "N",
                canEditPrice: "Y",
                priceBasisNote: "Per coated unit"
            })
            const saved = one(SUBCONTRACT, {operationWorkEffortId: ids.operationId})
            return {errors, note: saved.priceBasisNote, vendorFacilityId: saved.vendorFacilityId}
        } finally {
            system(() =>
                invoke("update#" + SUBCONTRACT, {
                    productionSubcontractId: agreement.productionSubcontractId,
                    priceBasisNote: note
                })
            )
        }
    },
    then({errors, note, vendorFacilityId}) {
        errors == ""
        note == "Per coated unit"
        vendorFacilityId == ids.vendorFacilityId
    }
})

feature("SubcontractDetail of an operation on a purchase line with no agreement names the order", {
    when() {
        // an operation of a released run of the demo method, with no agreement, linked to the demo's purchase line
        const operationId = asUser(
            users.plan,
            () => {
                const created = invoke(P + "create#ProductionOrder", {
                    operationKey: "spec-p14-unagreed-" + Date.now(),
                    organizationPartyId: "ORG_ZIZI_RETAIL",
                    productId: ids.productId,
                    productBomId: ids.methodId,
                    quantity: 1,
                    facilityId: ids.plantId,
                    workEffortName: "Spec unagreed operation"
                })
                return invoke(P + "release#ProductionOrder", {
                    operationKey: "spec-p14-unagreed-release-" + Date.now(),
                    workEffortId: created.workEffortId
                }).result.operationWorkEffortIds[0]
            },
            false
        )
        const link = {orderId: ids.serviceOrderId, orderItemSeqId: "01", workEffortId: operationId}
        system(() => invoke("create#mantle.order.OrderItemWorkEffort", link))
        try {
            return asUser(users.plan, () => page("Subcontracting/SubcontractDetail", {workEffortId: operationId}, "html"))
        } finally {
            system(() => invoke("delete#mantle.order.OrderItemWorkEffort", link))
        }
    },
    then(detail) {
        detail.errors.length == 0
        detail.output.includes(
            "No outside-processing agreement is recorded for this operation; it is on purchase order " + ids.serviceOrderId
        )
        !detail.output.includes("No outside processing has been asked")
    }
})
