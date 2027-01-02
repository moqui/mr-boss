// Manufacturing's subcontracting (impl-manufacturing P14; design-manufacturing §7 SubcontractDetail), the checks of its fixed
// findings on the demo's ordered subcontract (demo/44Warehouse.xml BOSS_WH_SUB on BOSS_WH_SUB_PO): a buyer saves the price
// basis, and the planner's custody facility and lead time the post also carries stay as they were (da9ca546);
// SubcontractDetail of an operation on a purchase line with no agreement names the order (168e0651). P14's "usable when" is
// the acceptance ManufacturingSubcontractingUsable; the rules are mr-mantle's ProductionSubcontract.
// Run: ./moq test mr-boss --spec ManufacturingSubcontracting
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, system, invoke, page} = lib
const P = "mantle.work.ProductionServices."
const SUBCONTRACT = "mantle.work.production.ProductionSubcontract",
    WORK = "mantle.work.effort.WorkEffort"
const days = value => (value == null ? null : toDecimal(value).toNumber())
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

feature("a buyer saves the price basis of an ordered subcontract; the planner's custody facility and lead time stay", {
    when() {
        const agreement = one(SUBCONTRACT, {operationWorkEffortId: ids.operationId})
        const before = {
            priceBasisNote: agreement.priceBasisNote,
            lastChangedByUserId: agreement.lastChangedByUserId,
            vendorFacilityId: agreement.vendorFacilityId,
            leadTimeDays: agreement.leadTimeDays
        }
        try {
            // the buyer's post carries the planner's fields too, another facility and lead time among them: the transition
            // passes them on only for a planner (template/ManufacturingSubcontractParts.xml storeSubcontract), so a buyer's
            // save neither changes them nor is refused for them
            const errors = post(users.buyer, "Subcontracting/SubcontractDetail/storeSubcontract", {
                workEffortId: ids.operationId,
                productionSubcontractId: agreement.productionSubcontractId,
                expectedRevision: agreement.revision,
                operationKey: "spec-p14-buyer-price-basis-" + Date.now(),
                canEditAgreement: "N",
                canEditPrice: "Y",
                vendorFacilityId: ids.plantId,
                leadTimeDays: "9",
                changeReason: "Buyer's price basis",
                priceBasisNote: "Per coated unit"
            })
            const saved = one(SUBCONTRACT, {operationWorkEffortId: ids.operationId})
            return {
                errors,
                note: saved.priceBasisNote,
                vendorFacilityId: saved.vendorFacilityId,
                leadTimeDays: days(saved.leadTimeDays),
                leadTimeBefore: days(before.leadTimeDays)
            }
        } finally {
            system(() =>
                invoke(
                    "update#" + SUBCONTRACT,
                    Object.assign({productionSubcontractId: agreement.productionSubcontractId}, before)
                )
            )
        }
    },
    then({errors, note, vendorFacilityId, leadTimeDays, leadTimeBefore}) {
        errors == ""
        note == "Per coated unit"
        vendorFacilityId == ids.vendorFacilityId
        leadTimeDays == leadTimeBefore
    }
})

feature("Supplier360 in Manufacturing and in Warehouse opens a shared supplier, and none of another organization", {
    when() {
        const supplierId = system(() => {
            const partyId = invoke("create#mantle.party.Party", {
                partyTypeEnumId: "PtyOrganization",
                ownerPartyId: "ORG_ZIZI_SERVICES"
            }).partyId
            invoke("create#mantle.party.Organization", {partyId, organizationName: "Spec supplier of Services"})
            invoke("create#mantle.party.PartyRole", {partyId, roleTypeId: "Supplier"})
            return partyId
        })
        const open = (username, service) =>
            ["ZiddlemanInc", supplierId].map(vendorPartyId => asUser(username, () => lib.refusal(service, {vendorPartyId})))
        return {
            making: open(users.plan, "ironstone.manufacturing.SubcontractServices.get#SupplierContext"),
            keeping: open("warehouse.read", "ironstone.warehouse.ReceiptServices.get#SupplierReceiving")
        }
    },
    then({making, keeping}) {
        making[0] == "" && making[1].includes("SUPPLIER_UNAVAILABLE")
        keeping[0] == "" && keeping[1].includes("SUPPLIER_UNAVAILABLE")
    }
})

feature("SubcontractDetail of an operation on a purchase line with no agreement names the order", {
    when() {
        // an operation of a released run of the demo method, with no agreement, linked to the demo's purchase line
        const run = asUser(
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
                const released = invoke(P + "release#ProductionOrder", {
                    operationKey: "spec-p14-unagreed-release-" + Date.now(),
                    workEffortId: created.workEffortId
                })
                return {runId: created.workEffortId, operationId: released.result.operationWorkEffortIds[0]}
            },
            false
        )
        const link = {orderId: ids.serviceOrderId, orderItemSeqId: "01", workEffortId: run.operationId}
        system(() => invoke("create#mantle.order.OrderItemWorkEffort", link))
        try {
            return asUser(users.plan, () => page("Subcontracting/SubcontractDetail", {workEffortId: run.operationId}, "html"))
        } finally {
            system(() => invoke("delete#mantle.order.OrderItemWorkEffort", link))
            // the run cancelled, so no released run of the spec's is left at the plant
            asUser(
                users.supervise,
                () =>
                    invoke(P + "transition#ProductionOrder", {
                        operationKey: "spec-p14-unagreed-cancel-" + Date.now(),
                        workEffortId: run.runId,
                        action: "cancel",
                        reason: "Spec run",
                        expectedRevision: Number(
                            one("mantle.work.production.WorkEffortAndProduction", {workEffortId: run.runId}).productionRevision ||
                                0
                        )
                    }),
                false
            )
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
