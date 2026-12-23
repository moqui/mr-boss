// Writes held to the entity filters (write-filters="refuse" of the conf, set for this spec only): the records an application's
// ordinary user makes with their own grant are stored, those of the filters that list the user's rows by id (a sale, a project's
// item, a confidential case) through the filter's writeMap (mantle.AreaFilters, mantle.request.RequestScope). Each write is the
// form a user posts, with artifact authorization on and nothing of it granted by the spec.
// Run: ./moq test mr-boss --spec EntityFilterWrites
const writeFilters = "artifact-execution-facade/artifact-execution[AT_ENTITY]@write-filters"
const marker = "BOSS_TEST filtered write"
const {ids, users} = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const post = (user, root, path, parameters) => {
    login(user)
    ec.artifactExecution.enableAuthz()
    try {
        const result = ec.screen.makeTest().rootScreen("component://mr-boss/screen/" + root + ".xml").render(path, parameters, "POST")
        return Array.from(result.errorMessages || []).join(" | ")
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}
const stored = (entityName, criteria) => Array.from(ec.entity.find(entityName).condition(criteria).disableAuthz().useCache(false).list())

spec({
    setupSpec() {
        login("john.doe")
        setConf(writeFilters, "refuse")
    }
})

feature("a sales representative's new opportunity and order are stored, each their organization's", {
    when() {
        const errors = [
            post(users.rep, "Sales", "Pipeline/Opportunities/createOpportunity", {
                opportunityName: marker,
                typeEnumId: "SotOpportunity",
                organizationPartyId: ids.organizationId,
                accountPartyId: ids.accounts.wingtip
            }),
            post(users.rep, "Sales", "Orders/Orders/createSalesOrder", {
                orderName: marker,
                organizationPartyId: ids.organizationId,
                customerPartyId: ids.accounts.wingtip
            })
        ]
        return {
            errors,
            opportunities: stored("mantle.sales.opportunity.SalesOpportunity", {opportunityName: marker}),
            orders: stored("mantle.order.OrderHeader", {orderName: marker})
        }
    },
    then({errors, opportunities, orders}) {
        errors == ["", ""]
        opportunities.map(row => row.organizationPartyId) == [ids.organizationId]
        orders.length == 1
    }
})

feature("a project member's new work item is stored in the project they work on", {
    when() {
        const errors = post("joe.developer", "Projects", "WorkItems/List/quickAdd", {
            workEffortName: marker,
            projectId: "IRON",
            purposeEnumId: "WepFix",
            keep: "{}"
        })
        return {errors, items: stored("mantle.work.effort.WorkEffort", {workEffortName: marker})}
    },
    then({errors, items}) {
        errors == ""
        items.map(row => row.rootWorkEffortId) == ["IRON"]
    }
})

feature("an employee's confidential case is stored as filed by them", {
    when() {
        const errors = post("people.employee", "People", "Employees/Grievances/fileCase", {
            subject: marker,
            details: "Spec details",
            incidentDate: "2026-11-02"
        })
        const requestIds = stored("mantle.request.PeopleCase", {subject: marker}).map(row => row.requestId)
        return {errors, filedBy: requestIds.map(requestId => stored("mantle.request.Request", {requestId})[0]?.filedByPartyId)}
    },
    then({errors, filedBy}) {
        errors == ""
        filedBy == ["BOSS_PPL_TOMAS"]
    }
})
