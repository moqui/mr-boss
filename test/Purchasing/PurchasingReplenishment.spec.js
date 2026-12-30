// Purchasing's Replenishment (impl-purchasing P14a; design-purchasing §8): the shared SupplyPlanning with the Purchasing
// context (its one qvt render: the buying organization's warehouse, buy suggestions by default, the buyer's conversion
// action), the buyer's conversion through its transition into a draft purchase order, Home's shortfall count with the plan's
// date, ReorderRules' rule list (its one html render, with the stock planner's New rule and a snooze) and the Purchasing
// context of InventoryAvailability's Policy (its html render, with the snooze). The rules themselves are Mantle's
// (mr-mantle test/product/Replenishment); the facility's access rule is PurchasingRecordAccess's; the usable-when walk is the
// acceptance PurchasingReplenishmentWalk.
// Run: ./moq test mr-boss --spec PurchasingReplenishment
const lib = ec.resource.script("component://mr-boss/test/Purchasing/PurchasingSpecLib.js")
const {ids, users, asUser, system, invoke, page} = lib
const S = "mantle.product.SupplyPlanningServices."
const fixture = {
    productId: "BOSS_PUR_SPEC_RPL",
    productName: "Spec replenished part",
    orderId: "BOSS_PUR_SPEC_RPL_SO",
    quantity: 6,
    ruleProductId: "BOSS_PUR_SPEC_RULE",
    ruleProductName: "Spec reorder rule part"
}
const state = {}
const one = (entity, conditions) => ec.entity.find(entity).condition(conditions).disableAuthz().one()
const planOf = username =>
    asUser(username, () => invoke(S + "get#SupplyPlan", {facilityIds: [ids.facilityId], methodEnumId: "PsmBuy"}), false)
const suggestionOf = plan => (plan.suggestions || []).find(row => row.productId === fixture.productId) || {}

spec({
    setupSpec() {
        lib.replenishmentFixture(fixture)
        lib.replenishmentFixture({productId: fixture.ruleProductId, productName: fixture.ruleProductName})
        asUser(
            users.planner,
            () => invoke(S + "run#SupplyPlan", {facilityIds: [ids.facilityId], productIds: [fixture.productId]}),
            false
        )
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("the buyer's plan shows buy suggestions of the warehouse by default, and Home counts them with the plan's date", {
    when() {
        const plan = planOf(users.buyer)
        state.suggestionId = suggestionOf(plan).planningSuggestionId
        const home = asUser(users.buyer, () => invoke("ironstone.purchasing.BuyerServices.get#Home", {}))
        const screen = asUser(users.buyer, () => page("Replenishment/SupplyPlanning", {planFacilityId: ids.facilityId}))
        return {plan, home, screen}
    },
    then({plan, home, screen}) {
        suggestionOf(plan).methodEnumId == "PsmBuy"
        suggestionOf(plan).quantity == "6"
        suggestionOf(plan).canConvert == true
        home.counters.shortfallCount >= 1
        home.planRunText != null
        screen.status == 200
        screen.errors == []
        screen.output.includes("Spec replenished part")
        screen.output.includes("Make draft purchase orders")
        // the Purchasing context: the facility drop-down, not Manufacturing's plant
        !screen.output.includes("Choose a plant")
    }
})

feature("converting from the screen adds the suggestion to a draft purchase order of its supplier", {
    when() {
        const converted = asUser(users.buyer, () =>
            page("Replenishment/SupplyPlanning/convertSuggestions", {
                planFacilityId: ids.facilityId,
                planningSuggestionIdList: [state.suggestionId],
                operationKey: "spec-p14a-convert"
            })
        )
        const suggestion = suggestionOf(planOf(users.buyer))
        const orderId = suggestion.supplies?.[0]?.orderId || "_NA_"
        const part = system(() => ec.entity.find("mantle.order.OrderPart").condition("orderId", orderId).one())
        const header = system(() => ec.entity.find("mantle.order.OrderHeader").condition("orderId", orderId).one())
        return {converted, suggestion, part, header}
    },
    then({converted, suggestion, part, header}) {
        converted.errors == []
        suggestion.statusId == "PssConverted"
        suggestion.remainingQuantity == "0"
        header.statusId == "OrderOpen"
        part.vendorPartyId == ids.sharedSupplierId
        part.customerPartyId == ids.organizationId
        part.facilityId == ids.facilityId
    }
})

feature("ReorderRules lists a snoozed rule with the planner's actions, and Policy offers the snooze in the Purchasing context", {
    when() {
        const stored = asUser(
            users.planner,
            () =>
                invoke("mantle.facility.FacilityServices.store#ProductFacilityPolicy", {
                    productId: fixture.ruleProductId,
                    facilityId: ids.facilityId,
                    minimumStock: 4,
                    maximumStock: 12,
                    reorderMethodEnumId: "RdmUpToMaximum",
                    snoozeThruDate: new Date(Date.now() + 5 * 86400000),
                    snoozeReason: "Spec supplier holiday",
                    changeReason: "Spec rule"
                }),
            false
        )
        const rules = asUser(users.planner, () =>
            page("Replenishment/ReorderRules/Rules", {productId: fixture.ruleProductId}, "html")
        )
        const reader = asUser(users.read, () =>
            page("Replenishment/ReorderRules/Rules", {productId: fixture.ruleProductId}, "html")
        )
        const policy = asUser(users.planner, () =>
            page(
                "Replenishment/InventoryAvailability/Policy",
                {productId: fixture.ruleProductId, facilityId: ids.facilityId},
                "html"
            )
        )
        // saved from the list of one product: the page stays limited to it alone, and one of every product stays so
        const save = beside =>
            asUser(users.planner, () => {
                const {lastUpdatedStamp} = one("mantle.facility.ProductFacility", {productId: fixture.ruleProductId, facilityId: ids.facilityId})
                const answer = page(
                    "Replenishment/ReorderRules/Rules/storeRule",
                    {productId: fixture.ruleProductId, facilityId: ids.facilityId, minimumStock: "4", maximumStock: "12",
                        reorderMethodEnumId: "RdmUpToMaximum", changeReason: "Spec rule", expectedLastUpdatedStamp: Number(lastUpdatedStamp), ...beside},
                    "tui"
                )
                return answer.errors.length ? {errors: answer.errors} : JSON.parse(answer.output).screenParameters
            })
        const limited = save({pageProductId: fixture.ruleProductId})
        const every = save({pageProductId: "", pageFacilityId: ""})
        return {stored, rules, reader, policy, limited, every}
    },
    then({stored, rules, reader, policy, limited, every}) {
        !limited.errors && limited.productId == fixture.ruleProductId && !limited.facilityId
        !every.errors && !every.productId && !every.facilityId
        stored.facilityPolicy.snoozeReason == "Spec supplier holiday"
        rules.errors == []
        rules.output.includes("Spec reorder rule part")
        rules.output.includes("Spec supplier holiday")
        rules.output.includes("Snoozed")
        rules.output.includes("New rule")
        reader.errors == []
        reader.output.includes("Spec reorder rule part")
        !reader.output.includes("New rule")
        policy.errors == []
        policy.output.includes("Snooze reorder until")
        policy.output.includes("Save stock policy")
    }
})

feature(
    "PlanSchedule saves the schedule of the facility shown: another facility gets one of its own, and either is removed alone",
    {
        when() {
            const at = "Replenishment/ReorderRules/PlanSchedule"
            const other = "BOSS_PUR_SPEC_WH2"
            const schedules = facilityId =>
                asUser(users.planner, () => invoke(S + "get#SupplyPlan", {facilityIds: [facilityId]}), false)
            system(() =>
                call("create#mantle.facility.Facility", {
                    facilityId: other,
                    facilityTypeEnumId: "FcTpWarehouse",
                    facilityName: "Spec second warehouse",
                    ownerPartyId: one("mantle.facility.Facility", {facilityId: ids.facilityId}).ownerPartyId
                })
            )
            const save = (planFacilityId, values) =>
                asUser(users.planner, () => page(at + "/storeSchedule", Object.assign({planFacilityId, active: "N"}, values)))
            const first = save(ids.facilityId, {intervalHours: "24"})
            const second = save(other, {intervalHours: "12"})
            const mine = schedules(ids.facilityId).schedule
            const changed = save(ids.facilityId, {planScheduleId: mine.planScheduleId, intervalHours: "48"})
            const plans = {mine: schedules(ids.facilityId).schedule, other: schedules(other).schedule}
            const screen = asUser(users.planner, () => page(at, {planFacilityId: ids.facilityId}, "html"))
            const removed = asUser(users.planner, () =>
                page(at + "/removeSchedule", {planFacilityId: other, planScheduleId: plans.other.planScheduleId})
            )
            const left = schedules(other)
            // a facility under the one planned: shown with its schedule, then given one of its own
            const under = "BOSS_PUR_SPEC_WH3"
            system(() =>
                call("create#mantle.facility.Facility", {
                    facilityId: under,
                    facilityTypeEnumId: "FcTpWarehouse",
                    facilityName: "Spec inner warehouse",
                    parentFacilityId: ids.facilityId,
                    ownerPartyId: one("mantle.facility.Facility", {facilityId: ids.facilityId}).ownerPartyId
                })
            )
            const shared = asUser(users.planner, () => page(at, {planFacilityId: under}, "html"))
            const alone = save(under, {})
            const ofUnder = schedules(under).schedule
            const without = asUser(users.planner, () => page(at, {planFacilityId: ids.facilityId}, "html"))
            asUser(users.planner, () =>
                page(at + "/removeSchedule", {planFacilityId: under, planScheduleId: ofUnder.planScheduleId})
            )
            system(() => {
                call("mantle.product.SupplyPlanningServices.delete#PlanSchedule", {planScheduleId: mine.planScheduleId})
                call("delete#mantle.facility.Facility", {facilityId: other})
                call("delete#mantle.facility.Facility", {facilityId: under})
            })
            return {first, second, changed, plans, screen, removed, left, shared, alone, ofUnder, without}
        },
        then({first, second, changed, plans, screen, removed, left, shared, alone, ofUnder, without}) {
            first.errors == [] && second.errors == [] && changed.errors == []
            plans.mine.intervalHours == 48 && plans.mine.facilityIds == [ids.facilityId]
            plans.other.intervalHours == 12 && plans.other.facilityIds == ["BOSS_PUR_SPEC_WH2"]
            screen.output.includes("Other schedules") && screen.output.includes("Spec second warehouse")
            screen.output.includes("planScheduleId=" + plans.other.planScheduleId)
            removed.errors == []
            left.schedule.exists == false && left.schedules.length == 1
            shared.errors == [] && shared.output.includes("Schedule Spec inner warehouse on its own")
            alone.errors == [] && ofUnder.active == "N" && Array.from(ofUnder.facilityIds) == ["BOSS_PUR_SPEC_WH3"]
            without.output.includes("Without Spec inner warehouse, which another schedule plans.")
            !without.output.includes("on its own")
        }
    }
)

feature("PlanSchedule makes a schedule of the facilities no other names, and opens, pauses and removes it when none is left", {
    when() {
        const at = "Replenishment/ReorderRules/PlanSchedule"
        const planFacilityId = ids.facilityId
        const service = (name, parameters) => asUser(users.planner, () => invoke(S + name, parameters), false)
        const open = planScheduleId =>
            asUser(users.planner, () => page(at, Object.assign({planFacilityId}, planScheduleId ? {planScheduleId} : {}), "html"))
        const post = (transition, values, mode) =>
            asUser(users.planner, () => page(at + "/" + transition, Object.assign({planFacilityId}, values), mode))
        const blank = open()
        const made = post("storeSchedule", {scheduleScope: "rest", active: "Y", intervalHours: "24", horizonDays: "30"})
        const plan = service("get#SupplyPlan", {facilityIds: [planFacilityId]})
        const rest = plan.schedule
        // every one of its facilities put in a schedule of their own
        const named = service("store#PlanSchedule", {
            organizationPartyId: plan.organizationPartyId,
            facilityIds: Array.from(rest.facilityIds)
        })
        const {planScheduleId} = rest
        const empty = open(planScheduleId)
        const paused = post("storeSchedule", {planScheduleId, active: "N", intervalHours: "24", horizonDays: ""})
        const after = service("get#SupplyPlan", {planScheduleId}).schedule
        const removed = post("removeSchedule", {planScheduleId}, "tui")
        const gone = one("mantle.request.requirement.PlanSchedule", {planScheduleId})
        service("delete#PlanSchedule", {planScheduleId: named.planScheduleId})
        return {blank, made, rest, named, empty, paused, after, removed, gone}
    },
    then({blank, made, rest, named, empty, paused, after, removed, gone}) {
        blank.errors == [] && blank.output.includes("Every facility no other schedule names")
        made.errors == [] && rest.plansRest == true && rest.active == "Y" && rest.horizonDays == 30
        !!named.planScheduleId
        empty.errors == [] && empty.output.includes("No facility left: other schedules plan every warehouse and plant.")
        empty.output.includes("Save schedule") && empty.output.includes("Remove this plan schedule?")
        paused.errors == [] && after.active == "N" && after.horizonDays == null && after.plansRest == true
        removed.errors == [] && gone == null
        // the page drawn in place no longer asks for it
        JSON.parse(removed.output).screenParameters.planScheduleId === ""
    }
})

feature("Purchasing and Warehouse read a rule's stock alike: available to promise of the facility owner, on hand beside it", {
    when() {
        // Big-Reviews1 3.5: 12 on hand of which 8 reserved, 5 in quarantine and another owner's 20, against a minimum of 10
        const productId = "BOSS_PUR_SPEC_LOW"
        lib.replenishmentFixture({productId, productName: "Spec low part"})
        system(() => {
            call("create#mantle.facility.ProductFacility", {productId, facilityId: ids.facilityId, minimumStock: 10})
            for (const [ownerPartyId, statusId, onHand, available] of [
                [ids.organizationId, "AstAvailable", 12, 4],
                [ids.organizationId, "AstQuarantine", 5, 5],
                [ids.sharedSupplierId, "AstAvailable", 20, 20]
            ])
                call("create#mantle.product.asset.Asset", {
                    productId,
                    facilityId: ids.facilityId,
                    ownerPartyId,
                    assetTypeEnumId: "AstTpInventory",
                    statusId,
                    hasQuantity: "Y",
                    quantityOnHandTotal: onHand,
                    availableToPromiseTotal: available
                })
        })
        const rules = asUser(users.planner, () =>
            invoke("ironstone.purchasing.ReplenishmentServices.find#ReorderRules", {productId, belowMinimum: "Y"})
        )
        const levels = asUser("warehouse.read", () =>
            invoke("ironstone.warehouse.InventoryServices.get#ProductStock", {productId, part: "replenishment"})
        )
        return {
            rule: (rules.ruleList || [])[0] || {},
            level: (levels.levelRows || []).find(row => row.facilityId === ids.facilityId) || {}
        }
    },
    then({rule, level}) {
        rule.stateText == "Below minimum"
        rule.availableQuantity == "4"
        rule.quantityOnHand == "17"
        level.levelText == "Below minimum"
        level.availableToPromise == 4
        level.quantityOnHand == 17
    }
})
