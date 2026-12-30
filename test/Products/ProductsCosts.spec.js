const C = "ironstone.products.CostServices."
function as(user, fn) {
    login(user)
    ec.artifactExecution.disableAuthz()
    try {
        return fn()
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}
function invoke(n, p) {
    try {
        const out = call(n, p) || {},
            error = ec.message.getErrorsString()
        ec.message.clearErrors()
        return Object.assign({}, out, {error})
    } catch (e) {
        ec.message.clearErrors()
        return {error: String(e.message || e)}
    }
}
spec({
    setupSpec() {
        try {
            ec.resource.xslFoTransform("<html><body>Standard estimate approval</body></html>", null, null, "application/pdf")
        } catch (e) {
            if (String(e).includes("PDF is not available"))
                skip("Cost approval integration needs Chromium: configure screen-facade/pdf@chromium-path")
            throw e
        }
    },
    dependsOn: ["ProductsCostFixtures"],
    cleanup() {
        ec.message.clearErrors()
        ec.artifactExecution.enableAuthz()
    }
})
feature("the cost workspace separates cost, pricing, method and GL authority", {
    when() {
        return {
            plain: as("catalog.reader", () => call(C + "get#CostContext", {productId: "BOSS_PRD_OWN"})),
            read: as("catalog.cost.read", () => call(C + "get#CostContext", {productStandardCostId: "BOSS_COST_SAMPLE"})),
            admin: as("catalog.admin", () => call(C + "get#CostContext", {productId: "BOSS_PRD_OWN"})),
            denied: as("catalog.price.read", () =>
                invoke("mantle.product.CostServices.get#ProductStandardCost", {productStandardCostId: "BOSS_COST_SAMPLE"})
            ),
            foreign: as("catalog.cost.read", () => invoke(C + "get#CostContext", {productId: "BOSS_PRD_OTHER"}))
        }
    },
    then({plain, read, admin, denied, foreign}) {
        plain.standardCostRows.length == 0
        plain.costAccess.read == false
        read.standardCostRows.length > 0
        read.costAccess.edit == false
        admin.costAccess.edit == true
        admin.costAccess.glPost == false
        admin.costAccess.methodRead == false
        denied.error.includes("authority")
        foreign.error.includes("not available")
    }
})
// each screen once in qvt, and in tui the standard costs and the cost history, whose screens (Shared/StandardCosts.xml,
// Shared/CostHistory.xml) have tui templates of their own; the other html and tui renders are the acceptance ProductsCostScreens
feature("cost #path renders in #mode with an approved estimate and no other-app launcher", {
    where: ["Prices/StandardCosts", "Prices/CostRollup", "Prices/CostHistory", "Products/Product360/Costs"]
        .map(path => ({path, mode: "qvt"}))
        .concat(["Prices/StandardCosts", "Prices/CostHistory"].map(path => ({path, mode: "tui"}))),
    expect({path, mode}) {
        const parameters = {productId: "BOSS_PRD_OWN", productStandardCostId: "BOSS_COST_SAMPLE"}
        // the product's own tab with a draft, one of its components chosen to be changed
        const draft = path === "Products/Product360/Costs"
        const r = as("catalog.cost.estimate", () => {
            if (draft) {
                const sample = call(C + "get#CostContext", parameters)
                const made = call(C + "clone#StandardCost", {
                    productStandardCostId: parameters.productStandardCostId,
                    expectedRevision: sample.estimateRevision,
                    changeReason: "A draft to change"
                })
                parameters.productStandardCostId = made.standardCost.productStandardCostId
                parameters.lastStandalone = "true"
                parameters.selectedComponentId = made.componentRows[0].productStandardCostComponentId
            }
            return ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode(mode)
                .withStaticData()
                .render(path, parameters, null)
        })
        if (r.errorMessages.length) log.warn(r.errorMessages.join(" | "))
        // the component is saved: the page drawn in place no longer has it chosen
        const saved = !draft ? null : as("catalog.cost.estimate", () => {
            const now = call(C + "get#CostContext", {productId: parameters.productId, productStandardCostId: parameters.productStandardCostId})
            const row = now.componentRows[0]
            const answer = ec.screen.makeTest().rootScreen("component://mr-boss/screen/Products.xml").renderMode("tui").render(path + "/component", {
                ...parameters, expectedRevision: now.estimateRevision, productStandardCostComponentId: row.productStandardCostComponentId,
                componentTypeEnumId: row.componentTypeEnumId, description: "Changed", quantity: "1", quantityUomId: row.quantityUomId,
                rateAmount: "7", changeReason: "Spec"
            }, "post")
            return answer.errorMessages.length ? {errors: answer.errorMessages.join(" | ")} : JSON.parse(String(answer.output)).screenParameters
        })
        !draft || (!saved.errors && saved.productStandardCostId == parameters.productStandardCostId && saved.selectedComponentId === "")
        r.status == 200
        r.errorMessages.length == 0
        !/Error rendering|Exception in render/.test(r.output)
        // the change of a component names the estimate's product: the component's own productId is another field, and empty here
        const form = String(r.output).match(/'moquiFormName':'StandardCostComponent'[^}]*}/)
        !draft || (form !== null && form[0].includes("'productId':'BOSS_PRD_OWN'")
            && form[0].includes("'productStandardCostComponentId':'" + parameters.selectedComponentId + "'"))
    }
})
feature("roll-up saves and clones use native totals and preserve the reviewed source fingerprint", {
    when() {
        return as("catalog.cost.estimate", () => {
            const p = call(C + "preview#CostRollup", {
                    productId: "BOSS_PRD_OWN",
                    organizationPartyId: "ORG_ZIZI_SERVICES",
                    quantity: 4,
                    methodMode: "purchased"
                }),
                saved = call(C + "save#CostRollup", {
                    calculationId: p.calculationId,
                    inputHash: p.inputHash,
                    changeReason: "Reviewed four-unit estimate"
                }),
                clone = call(C + "clone#StandardCost", {
                    productStandardCostId: saved.productStandardCostId,
                    expectedRevision: saved.estimateRevision,
                    changeReason: "Separate cloned draft"
                })
            return {p, saved, clone}
        })
    },
    then({p, saved, clone}) {
        p.complete == true
        p.standardCost.totalCost == 25
        saved.standardCost.statusId == "PscDraft"
        clone.standardCost.productStandardCostId != saved.productStandardCostId
        clone.standardCost.unitCost == 6.25
        clone.componentRows.length == saved.componentRows.length
    }
})

feature("cost source links and history charts retain the capability and comparison boundaries", {
    when() {
        return {
            link: as("catalog.cost.read", () =>
                call("ironstone.commons.PaletteServices.get#RecordLink", {
                    recordEntityName: "mantle.product.cost.ProductStandardCost",
                    id: "BOSS_COST_SAMPLE"
                })
            ),
            hidden: as("catalog.reader", () =>
                call("ironstone.commons.PaletteServices.get#RecordLink", {
                    recordEntityName: "mantle.product.cost.ProductStandardCost",
                    id: "BOSS_COST_SAMPLE"
                })
            ),
            history: as("catalog.cost.read", () => call(C + "get#CostHistory", {productId: "BOSS_PRD_OWN"}))
        }
    },
    then({link, hidden, history}) {
        link.url.includes("/Prices/StandardCosts?")
        hidden.url == null
        history.costCharts.length == 1
        history.costCharts[0].title.includes("USD")
        history.costHistoryRows.every(r => !r.acctgTransId)
        history.costHistoryRows[0].dateText.includes("-")
    }
})

// PRD-UI-040: Pricing & costs offers its cost tabs only to a cost reader; a price reader, whom the cost screens refuse, sees none
feature("the cost tabs are a cost reader's: a price reader's Pricing & costs has none of them", {
    when() {
        const tabs = user => as(user, () => {
            const menu = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").render("menuData/apps/Products/Prices/List", {}, null)
            ec.message.clearErrors()
            const level = JSON.parse(menu.output).find(level => level.name === "Prices")
            return level ? level.subscreens.filter(item => item.menuInclude).map(item => item.name) : null
        })
        return {price: tabs("catalog.price.read"), cost: tabs("catalog.cost.read")}
    },
    then({price, cost}) {
        price.includes("List")
        !price.includes("StandardCosts") && !price.includes("CostRollup") && !price.includes("CostHistory")
        cost.includes("StandardCosts") && cost.includes("CostRollup") && cost.includes("CostHistory")
        // each once: the declared tabs take the place of the directory's
        new Set(cost).size == cost.length
    }
})
