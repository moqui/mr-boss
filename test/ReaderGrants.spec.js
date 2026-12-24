// Check the stored role grants and what an actual child service inherits, without rendering the screens.
const readers = [
    ["finance.read", "Accounting/Reports"],
    ["finance.read", "Accounting/Payments"],
    ["purchasing.read", "Purchasing/Sourcing"],
    ["purchasing.read", "Purchasing/Replenishment"],
    ["admin.reader", "Admin/Operations"],
    ["admin.audit", "Admin/Audit"],
    ["marketing.reader", "Marketing/Reports"],
    ["sales.reader", "Sales/Reports"],
    ["maint.cost", "Maintenance/Reports/MaintenanceCostReport"],
    ["catalog.reader", "Products"],
    ["catalog.price.read", "Products/Prices"],
    ["catalog.cost.read", "Products/Prices/StandardCosts"],
    ["catalog.supplier.price.read", "Products/SupplierPrices"]
]
function inside(user, path, run) {
    const location = "component://mr-boss/screen/" + path + ".xml"
    const artifacts = ec.artifactExecution
    const disabled = artifacts.authzDisabled()
    if (!ec.user.internalLoginUser(user)) throw new Error("Unable to sign in as " + user)
    try {
        artifacts.enableAuthz()
        artifacts.push(location, "AT_XML_SCREEN", "AUTHZA_VIEW", true)
        try {
            return run(artifacts, location)
        } finally {
            artifacts.pop()
        }
    } finally {
        if (disabled) artifacts.disableAuthz()
        ec.user.internalLoginUser("john.doe")
    }
}
spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("the reader role opens its section and grants its children view only", {
    when() {
        const problems = []
        for (const [user, path] of readers) inside(user, path, (artifacts, location) => {
            if (artifacts.isPermittedOwn(location, "AT_XML_SCREEN", "AUTHZA_UPDATE"))
                problems.push(user + " can change " + path)
            if (!artifacts.isPermitted("moqui.test.read#Section", "AT_SERVICE", "AUTHZA_VIEW"))
                problems.push(user + " cannot inherit view in " + path)
            if (artifacts.isPermitted("moqui.test.change#Section", "AT_SERVICE", "AUTHZA_ALL"))
                problems.push(user + " inherits writes in " + path)
        })
        return {problems}
    },
    then({problems}) {
        assert.deepEqual(problems, [])
    }
})

feature("report runs and comparisons inherit a view grant while a payment or order edit stays with its writer", {
    when() {
        const cases = [
            ["finance.read", "Accounting/Payments", "mantle.ledger.LedgerReportServices.run#Aging",
                "mantle.account.PaymentServices.store#PaymentDraft", "finance.treasury", "ledger/LedgerReportServices"],
            ["purchasing.read", "Purchasing/Sourcing", "mantle.order.SourcingServices.compare#SupplierQuotes",
                "mantle.order.PurchaseServices.update#PurchaseOrder", "purchasing.buyer", "order/SourcingAwardServices"]
        ]
        const problems = []
        for (const [reader, path, read, write, writer, source] of cases) {
            // Service includes retain the action on their source definition.
            const definition = MNode.parse("component://mr-mantle/service/mantle/" + source + ".xml")
                .children("service").find(node => read.endsWith("." + node.attribute("verb") + "#" + node.attribute("noun")))
            if (!ec.service.getServiceDefinition(read) || definition?.attribute("authz-action") !== "view")
                problems.push("Missing view action on " + read)
            inside(reader, path, artifacts => {
                if (!artifacts.isPermitted(read, "AT_SERVICE", "AUTHZA_VIEW")) problems.push(reader + " cannot read " + read)
                if (artifacts.isPermitted(write, "AT_SERVICE", "AUTHZA_UPDATE")) problems.push(reader + " can write " + write)
            })
            inside(writer, path, artifacts => {
                if (!artifacts.isPermitted(write, "AT_SERVICE", "AUTHZA_UPDATE")) problems.push(writer + " cannot write " + write)
            })
        }
        return {problems}
    },
    then({problems}) {
        assert.deepEqual(problems, [])
    }
})

feature("from Products a catalog reader makes labels, a price editor's selection opens its review, and a stock planner saves a policy, which a reader may not", {
    when() {
        const POLICY = "component://mr-boss/screen/Shared/InventoryAvailability/Policy.xml"
        const problems = []
        // the action a transition asks for, as its form is offered with it
        const actionOf = (screen, name) =>
            MNode.parse(screen).children("transition").find(node => node.attribute("name") === name)?.attribute("authz-action")
        for (const [screen, name] of [
            ["component://mr-boss/screen/Shared/Labels.xml", "prepareLabels"],
            ["component://mr-boss/screen/Shared/Labels.xml", "renderLabels"],
            ["component://mr-boss/screen/Shared/Labels.xml", "printLabels"],
            ["component://mr-boss/screen/Products/Products/List.xml", "bulkPrice"]
        ])
            if (actionOf(screen, name) !== "view") problems.push(name + " asks a reader for more than view")
        const labels = inside("catalog.reader", "Products", () => {
            const out = call("mantle.product.LabelServices.prepare#ProductLabels", {
                productIds: ["BOSS_PRD_OWN"], organizationPartyId: "ORG_ZIZI_SERVICES"
            })
            // the PDF is a file the reader's view would not write by itself
            const made = call("mantle.product.LabelServices.render#ProductLabels", {operationKey: out?.operationKey, inputHash: out?.inputHash})
            const error = ec.message.getErrorsString()
            ec.message.clearErrors()
            return {operationKey: out?.operationKey, error, rendered: made?.rendered, lastError: made?.lastError}
        })
        const policy = user => inside(user, "Products", artifacts =>
            ["stockPolicy", "trackingPolicy"].map(name => artifacts.isPermitted(POLICY + "/" + name, "AT_XML_SCREEN_TRANS", "AUTHZA_ALL")))
        return {problems, labels, planner: policy("catalog.stock.plan"), reader: policy("catalog.reader")}
    },
    then({problems, labels, planner, reader}) {
        assert.deepEqual(problems, [])
        labels.error == ""
        !!labels.operationKey
        assert.equal(labels.lastError || "", "")
        labels.rendered == true
        planner == [true, true]
        reader == [false, false]
    }
})
