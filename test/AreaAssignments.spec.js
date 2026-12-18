// The grants used by each area on a find, independently of a service's own checks. A person works in several
// areas so the test catches an assignment or team rule leaking into another area.
const prefix = "SPEC_AREA_"
const org = prefix + "A", other = prefix + "B", team = prefix + "TEAM"
const worker = prefix + "WORKER", outside = prefix + "OTHER", admin = prefix + "ADMIN"
const work = "mantle.work.effort.WorkEffort"
const opportunity = "mantle.sales.opportunity.SalesOpportunity"
const forecast = "mantle.sales.forecast.SalesForecast"
const price = "mantle.product.ProductPrice"
const screen = "component://mr-boss/screen/"
const create = (entity, values) => call("create#" + entity, values)

function as(userId, area, run) {
    const disabled = ec.artifactExecution.authzDisabled()
    if (!ec.user.internalLoginUser(userId.toLowerCase())) throw new Error("Cannot log in as " + userId)
    try {
        ec.service.sync().name("mantle.party.PartyServices.setup#UserOrganizationInfo").disableAuthz().throwOnError(true).call()
        ec.artifactExecution.enableAuthz()
        ec.artifactExecution.push(screen + area + ".xml", "AT_XML_SCREEN", "AUTHZA_VIEW", true)
        try {
            return run()
        } finally {
            ec.artifactExecution.pop()
        }
    } finally {
        if (disabled) ec.artifactExecution.disableAuthz()
        ec.user.internalLoginUser("john.doe")
    }
}
function member(userId, userGroupId) {
    create("moqui.security.UserGroupMember", {userId, userGroupId, fromDate: 0})
}
function user(userId, groups) {
    create("mantle.party.Party", {partyId: userId, partyTypeEnumId: "PtyPerson"})
    create("mantle.party.Person", {partyId: userId, firstName: "Spec", lastName: userId})
    create("moqui.security.UserAccount", {userId, username: userId.toLowerCase(), partyId: userId,
        currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394", passwordHashType: "SHA"})
    create("mantle.party.PartyRelationship", {
        fromPartyId: userId, toPartyId: org, toRoleTypeId: "OrgInternal", relationshipTypeEnumId: "PrtAgent", fromDate: 0
    })
    for (const group of groups) member(userId, group)
}
function visible(entity, field, values) {
    const query = () => ec.entity.find(entity).useCache(false)
    const list = new Set(Array.from(query().condition(field, "in", values).selectField(field).list(), row => row[field]))
    return values.filter(id => {
        const single = !!query().condition(field, id).limit(1).list().length
        if (single !== list.has(id)) throw new Error("Different visibility by id and list for " + entity + " " + id)
        return single
    })
}

spec({
    setupSpec() {
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        for (const partyId of [org, other, team]) {
            create("mantle.party.Party", {partyId, partyTypeEnumId: "PtyOrganization"})
            create("mantle.party.Organization", {partyId, organizationName: partyId})
            create("mantle.party.PartyRole", {partyId, roleTypeId: partyId === team ? "SalesTeam" : "OrgInternal"})
        }
        user(worker, ["BOSS_PROJECT_TEAM", "BOSS_MAINTENANCE", "BOSS_MAINTENANCE_EXECUTE", "BOSS_MAINTENANCE_BOOKING_APPROVE",
            "BOSS_SALES", "BOSS_SALES_REP", "BOSS_PRODUCTS", "BOSS_PRODUCTS_PRICE_READ"])
        user(outside, ["BOSS_PROJECT_TEAM", "BOSS_MAINTENANCE", "BOSS_MAINTENANCE_EXECUTE", "BOSS_SALES", "BOSS_SALES_REP",
            "BOSS_PRODUCTS", "BOSS_PRODUCTS_SUPPLIER_PRICE_READ"])
        user(admin, ["BOSS_PROJECTS_ADMIN", "BOSS_SALES", "BOSS_SALES_MANAGER"])
    }
})

feature("maintenance work follows current personal assignments, and bookings the approved resource", {
    when() {
        const root = prefix + "ROOT", step = prefix + "STEP", unassigned = prefix + "UNASSIGNED"
        for (const workEffortId of [root, unassigned]) {
            create(work, {workEffortId, workEffortTypeEnumId: "WetTask", ownerPartyId: org, purposeEnumId: "WepMaintenance"})
            create("mantle.facility.Facility", {facilityId: workEffortId, ownerPartyId: org, facilityName: workEffortId})
            create(work + "Facility", {workEffortId, facilityId: workEffortId})
        }
        create(work, {workEffortId: step, workEffortTypeEnumId: "WetTask", rootWorkEffortId: root})
        create(work + "Party", {workEffortId: root, partyId: worker, roleTypeId: "Assignee", fromDate: 0})
        create("mantle.facility.FacilityParty", {facilityId: root, partyId: worker, roleTypeId: "BookingApprover", fromDate: 0})
        const read = who => as(who, "Maintenance", () => ({
            jobs: visible(work, "workEffortId", [root, step, unassigned]),
            resources: visible(work + "Facility", "facilityId", [root, unassigned])
        }))
        return {reader: read(worker), empty: read(outside), root, step}
    },
    then({reader, empty, root, step}) {
        reader.jobs == [root, step]
        reader.resources == [root]
        empty.jobs == []
        empty.resources == []
    }
})

feature("a reporter sees their own maintenance intake even when a different organization services it", {
    when() {
        const request = "mantle.request.Request"
        const key = prefix + "REPORT"
        const requester = prefix + "REQUESTER"
        user(requester, ["BOSS_MAINTENANCE", "BOSS_MAINTENANCE_REQUEST"])
        create(request, {requestId: key, requestTypeEnumId: "RqtMaintenance", organizationPartyId: other, filedByPartyId: worker})
        create(request + "Party", {requestId: key, partyId: requester, roleTypeId: "Assignee", fromDate: 0})
        const read = who => as(who, "Maintenance", () => visible(request, "requestId", [key]))
        return {own: read(worker), unrelated: read(outside), participant: read(requester), key}
    },
    then({own, unrelated, participant, key}) {
        own == [key]
        unrelated == []
        participant == []
    }
})

feature("sales team changes take effect immediately for deals, quotes and managed forecasts", {
    when() {
        const order = prefix + "QUOTE"
        create(opportunity, {salesOpportunityId: team, organizationPartyId: org, opportunityName: "Team opportunity"})
        create(opportunity + "Party", {salesOpportunityId: team, roleTypeId: "SalesTeam", partyId: team, fromDate: 0})
        create("mantle.order.OrderHeader", {orderId: order, orderPurposeEnumId: "OrpSalesQuote", statusId: "OrderOpen"})
        create("mantle.order.OrderPart", {orderId: order, orderPartSeqId: "01", vendorPartyId: org, customerPartyId: outside})
        create("mantle.order.OrderPartParty", {orderId: order, orderPartSeqId: "01", roleTypeId: "SalesTeam", partyId: team})
        for (const internalPartyId of [team, worker, outside]) create(forecast, {
            salesForecastId: internalPartyId, internalPartyId, organizationPartyId: org, currencyUomId: "USD"
        })
        const read = who => as(who, "Sales", () => ({
            deals: visible(opportunity, "salesOpportunityId", [team]),
            quotes: visible("mantle.order.OrderHeaderAndPart", "orderId", [order]),
            forecasts: visible(forecast, "salesForecastId", [team, worker, outside])
        }))
        const before = read(worker)
        create("mantle.party.PartyRelationship", {
            partyRelationshipId: team, relationshipTypeEnumId: "PrtSalesTeamMember", fromPartyId: worker,
            toPartyId: team, fromRoleTypeId: "Manager", fromDate: 0
        })
        const member = read(worker)
        call("update#mantle.party.PartyRelationship", {partyRelationshipId: team, thruDate: 1})
        return {before, member, after: read(worker), manager: read(admin), order}
    },
    then({before, member, after, manager, order}) {
        before.deals == []
        before.quotes == []
        before.forecasts == [worker]
        member.deals == [team]
        member.quotes == [order]
        member.forecasts == [team, worker]
        after == before
        manager.deals == [team]
        manager.forecasts == [team, worker, outside]
    }
})

feature("sales approval opens pending sales orders alone, excluding purchases and unplaced quotes", {
    when() {
        const sale = prefix + "SALE", purchase = prefix + "BUY", quote = prefix + "UNPLACED"
        member(worker, "BOSS_SALES_APPROVE")
        for (const orderId of [sale, purchase, quote]) {
            create("mantle.order.OrderHeader", {orderId, statusId: "OrderPlaced",
                orderPurposeEnumId: orderId === quote ? "OrpSalesQuote" : "OrpSalesOrder"})
            create("mantle.order.OrderPart", {orderId, orderPartSeqId: "01",
                vendorPartyId: orderId === purchase ? team : org, customerPartyId: orderId === purchase ? org : outside})
        }
        const orders = as(worker, "Sales", () => visible("mantle.order.OrderHeader", "orderId", [sale, purchase, quote]))
        return {orders, sale}
    },
    then({orders, sale}) {
        orders == [sale]
    }
})

feature("pricing grants combine directions and keep average costs separate", {
    when() {
        const productId = prefix + "PRODUCT"
        create("mantle.product.Product", {productId, ownerPartyId: org})
        for (const [productPriceId, vendorPartyId, customerPartyId] of [[worker, org, null], [outside, team, org],
            [org, null, null], [other, other, org], [team, org, null]]) create(price, {
            productPriceId, productId, vendorPartyId, customerPartyId,
            priceTypeEnumId: productPriceId === team ? "PptAverage" : "PptCurrent", fromDate: 0, price: 7, priceUomId: "USD"
        })
        // Enter through the Products launcher and verify the separate read-only price screen grant.
        const read = who => as(who, "Products", () => {
            const allowed = action => ec.artifactExecution.isPermittedOwn(screen + "Shared/Prices.xml", "AT_XML_SCREEN", action)
            if (!allowed("AUTHZA_VIEW") || allowed("AUTHZA_ALL")) throw new Error("Expected a read-only price grant")
            return visible(price, "productPriceId", [worker, outside, org, other, team])
        })
        const sales = read(worker), purchases = read(outside)
        member(worker, "BOSS_PRODUCTS_SUPPLIER_PRICE_READ")
        return {sales, purchases, both: read(worker)}
    },
    then({sales, purchases, both}) {
        sales == [worker, org]
        purchases == [outside]
        both == [worker, outside, org]
    }
})

feature("project membership opens the project across organizations while restricted tasks require a role", {
    when() {
        const task = prefix + "PRIVATE_TASK"
        for (const id of [org, other]) create(work, {
            workEffortId: id, ownerPartyId: id, workEffortTypeEnumId: "WetProject", visibilityEnumId: "WevRestricted"
        })
        create(work, {workEffortId: task, rootWorkEffortId: other, workEffortTypeEnumId: "WetTask", visibilityEnumId: "WevRestricted"})
        create(work + "Party", {workEffortId: other, partyId: worker, roleTypeId: "Worker", fromDate: 0})
        create(forecast, {salesForecastId: org, internalPartyId: worker, organizationPartyId: org, currencyUomId: "USD"})
        create(work + "Party", {workEffortId: org, partyId: admin, roleTypeId: "Worker", fromDate: 0})
        const read = who => as(who, "Projects", () => visible(work, "workEffortId", [org, other, task]))
        const member = read(worker), unrelated = read(outside)
        create(work + "Party", {workEffortId: task, partyId: worker, roleTypeId: "Assignee", fromDate: 0})
        const assigned = read(worker), both = read(admin)
        login(admin.toLowerCase())
        ec.user.setPreference("ACTIVE_ORGANIZATION", other)
        login("john.doe")
        try {
            const selected = read(admin)
            const settings = as(admin, "Projects", () => call("ironstone.projects.ProjectServices.get#SettingsOrganization", {}))
            const sales = as(admin, "Sales", () => visible(forecast, "salesForecastId", [org]))
            return {member, unrelated, assigned, both, selected, settings, sales, task}
        } finally {
            login(admin.toLowerCase())
            ec.user.setPreference("ACTIVE_ORGANIZATION", null)
            login("john.doe")
        }
    },
    then({member, unrelated, assigned, both, selected, settings, sales, task}) {
        member == [other]
        unrelated == []
        assigned == [other, task]
        both == [org, other, task]
        selected == [other, task]
        settings.organizationPartyId == other
        sales == [org]
    }
})

feature("shared project screens give the clone, template and conversion actions only to managers", {
    when() {
        const detail = screen + "Projects/Projects/ProjectDetail.xml/"
        const actions = who => as(who, "Projects", () => [
            ...["cloneProject", "saveAsTemplate"].map(action =>
                ec.artifactExecution.isPermitted(detail + action, "AT_XML_SCREEN_TRANS", "AUTHZA_ALL")),
            ...["ProjectServices.create#NewProject", "ProjectServices.save#ProjectAsTemplate",
                "ProjectRequestServices.convert#RequestToNewProject"].map(service =>
                ec.artifactExecution.isPermitted("ironstone.projects." + service, "AT_SERVICE", "AUTHZA_ALL"))
        ])
        return {team: actions(worker), manager: actions(admin)}
    },
    then({team, manager}) {
        team == [false, false, false, false, false]
        manager == [true, true, true, true, true]
    }
})

feature("a reporting line is specific to its employer and grants no payslip access", {
    when() {
        const shift = "mantle.humanres.schedule.ShiftAssignment", slip = "mantle.humanres.payroll.Payslip"
        const relationship = "mantle.party.PartyRelationship"
        const line = prefix + "LINE", remote = prefix + "REMOTE", draft = prefix + "DRAFT"
        member(worker, "BOSS_PEOPLE")
        member(worker, "BOSS_PEOPLE_SELF")
        member(outside, "BOSS_PEOPLE")
        member(outside, "BOSS_PEOPLE_MANAGER")
        for (const [partyId, employer] of [[worker, org], [worker, other], [outside, org]])
            create(relationship, {relationshipTypeEnumId: "PrtEmployee", fromPartyId: partyId, toPartyId: employer, fromDate: 0})
        create(relationship, {partyRelationshipId: line, relationshipTypeEnumId: "PrtManager",
            fromPartyId: outside, toPartyId: worker, fromDate: 0})
        for (const [id, partyId, employer] of [[worker, worker, org], [remote, worker, other], [draft, worker, org],
            [outside, outside, org]]) {
            create(shift, {shiftAssignmentId: id, partyId, organizationPartyId: employer,
                statusId: id === draft ? "ShsDraft" : "ShsPublished"})
            create(slip, {payslipId: id, partyId, organizationPartyId: employer,
                statusId: id === draft ? "PssPreview" : "PssIssued"})
        }
        const keys = [worker, remote, draft, outside]
        const read = who => as(who, "People", () => ({
            shifts: visible(shift, "shiftAssignmentId", keys),
            pay: visible(slip, "payslipId", keys)
        }))
        const own = read(worker), team = read(outside)
        call("update#" + relationship, {partyRelationshipId: line, thruDate: 1})
        return {own, team, after: read(outside), remote, draft}
    },
    then({own, team, after, remote, draft}) {
        own.shifts == [worker, remote]
        own.pay == [worker, remote]
        team.shifts == [worker, draft]
        team.pay == []
        after.shifts == []
        after.pay == []
    }
})
