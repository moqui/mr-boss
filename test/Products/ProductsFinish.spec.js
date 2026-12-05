const ROOT = "component://mr-boss/screen/Products.xml"
function as(user, on, run) {
    login(user)
    if (on) ec.artifactExecution.enableAuthz()
    else ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        ec.message.clearErrors()
        ec.artifactExecution.disableAuthz()
        login("john.doe")
    }
}
function render(path, params, mode = "html") {
    return ec.screen
        .makeTest()
        .rootScreen(ROOT)
        .renderMode(mode)
        .withStaticData()
        .render(path, Object.assign({lastStandalone: "-2"}, params), null)
}
function denied(name, params) {
    try {
        call(name, params)
        return ec.message.hasError()
    } catch (e) {
        return true
    } finally {
        ec.message.clearErrors()
    }
}
spec({
    cleanup() {
        ec.message.clearErrors()
        ec.artifactExecution.enableAuthz()
    }
})
feature("product and taxonomy CSV exports contain the same owner-scoped rows as the catalog", {
    when() {
        return as("catalog.reader", true, () => ({
            products: render("Products/List", {text: "catalog sample"}, "csv"),
            categories: render("Categories/List", {}, "csv"),
            features: render("Features/List", {}, "csv")
        }))
    },
    then({products, categories, features}) {
        for (const r of [products, categories, features]) {
            r.status == 200
            r.errorMessages.length == 0
            !r.output.includes("Retail catalog sample")
        }
        products.output.includes("BOSS_PRD_OWN")
        !products.output.includes("BOSS_PRD_OTHER")
    }
})
feature("resolved price output and supplier exports keep direction and owner scope", {
    when() {
        return as("catalog.price.read", true, () => ({
            prices: render(
                "Prices/PriceLists/PriceListDetail",
                {
                    priceListId: "BOSS_PRICE_LIST",
                    productIds: "BOSS_PRD_OWN,BOSS_PRD_OTHER",
                    quantity: 2,
                    runEffectivePrices: true
                },
                "csv"
            ),
            supplierDenied: denied("mantle.product.PriceServices.get#EffectivePriceList", {
                priceListId: "BOSS_PRICE_LIST",
                productIds: ["BOSS_PRD_OWN"],
                vendorPartyId: "BOSS_PRD_SUPPLIER"
            })
        }))
    },
    then({prices, supplierDenied}) {
        prices.errorMessages.length == 0
        prices.output.includes("BOSS_PRD_OWN")
        !prices.output.includes("BOSS_PRD_OTHER")
        !prices.output.includes("SERV-SUPPLY-01")
        prices.output.includes("13.5")
        supplierDenied == true
    }
})
feature("dated price and supplier exports retain interval state and omit action controls", {
    when() {
        return {
            prices: as("catalog.price.read", true, () => render("Prices/List", {productId: "BOSS_PRD_OWN"}, "csv")),
            suppliers: as("catalog.supplier.price.read", true, () =>
                render("SupplierPrices/List", {productId: "BOSS_PRD_OWN", organizationPartyId: "ORG_ZIZI_SERVICES"}, "csv")
            )
        }
    },
    then({prices, suppliers}) {
        ;[prices, suppliers].every(result => result.status === 200 && result.errorMessages.length === 0)
        ;[prices, suppliers].every(result => result.output.includes("Effective"))
        ;[prices, suppliers].every(result => !result.output.split("\n")[0].includes("Row Actions"))
        !prices.output.split("\n")[0].includes("History")
        !suppliers.output.includes("SERV-RETAIL-01")
    }
})
feature("Products alone refuses financial outputs, posting and unsupported contexts", {
    when() {
        return as("catalog.reader", true, () => {
            const context = call("ironstone.products.CatalogServices.get#ProductDetail", {productId: "BOSS_PRD_OWN"}).detail,
                connections = call("ironstone.products.CatalogServices.get#ProductConnections", {productId: "BOSS_PRD_OWN"}),
                cost = call("ironstone.products.CostServices.get#CostContext", {productId: "BOSS_PRD_OWN"}),
                failures = []
            for (const [name, args] of [
                ["mantle.product.PriceServices.get#EffectivePriceList", {priceListId: "BOSS_PRICE_LIST"}],
                ["mantle.product.CostServices.get#ProductStandardCost", {productStandardCostId: "BOSS_COST_SAMPLE"}],
                [
                    "mantle.ledger.AssetBookServices.post#Revaluation",
                    {productId: "BOSS_PRD_OWN", productStandardCostId: "BOSS_COST_SAMPLE", operationKey: "DENIED"}
                ],
                ["ironstone.products.ImportServices.get#ImportContext", {appRoot: "Accounting"}]
            ])
                if (!denied(name, args)) failures.push(name)
            return {
                context,
                connections,
                cost,
                failures,
                search: call("ironstone.products.CatalogServices.search#Catalog", {text: "BOSS-OTHER-CODE"})
            }
        })
    },
    then({context, connections, cost, failures, search}) {
        connections.connectionRows == []
        context.priceRows == null
        cost.costAccess.read == false
        cost.standardCostRows == []
        failures == []
        search.rows == []
    }
})
// An effective scoped price list prints without its editing controls: john.doe can edit BOSS_PRICE_LIST, so its html
// render has them, and its html-print render has its rules and none of them; the printable trace has no edit forms.
const controls = ["Publish reviewed list", "End price list", "Print effective list", "RuleSuccessor"]
feature("an effective scoped price list prints without its editing controls, and its trace without edit forms", {
    when() {
        const list = mode =>
            render(
                "Prices/PriceLists/PriceListDetail",
                {priceListId: "BOSS_PRICE_LIST", productIds: "BOSS_PRD_OWN", runEffectivePrices: true},
                mode
            )
        return {
            ...as("john.doe", true, () => ({html: list("html"), print: list("html-print")})),
            trace: as("catalog.price.read", true, () =>
                render("Prices/PriceExplain", {productId: "BOSS_PRD_OWN", organizationPartyId: "ORG_ZIZI_SERVICES"}, "html-print")
            )
        }
    },
    then({html, print, trace}) {
        html.status == 200
        controls.filter(c => html.output.includes(c)) == controls
        print.status == 200
        print.errorMessages.length == 0
        !/Error rendering|Exception in render/.test(print.output)
        print.output.includes("Services catalog policy")
        print.output.includes("BOSS_PRD_OWN")
        controls.filter(c => print.output.includes(c)) == []
        trace.errorMessages.length == 0
        !trace.output.includes("SERV-SUPPLY-01")
        !trace.output.includes("ExplainContextControls")
    }
})
// PRD-UI-037: Sales mounts the shared price list under Agreements, so its effective list's output link is under that mount, and
// it answers there (it pointed at Products' Prices path, which Sales does not have)
feature("an effective price list's output link under Sales is its own mount's and answers", {
    when() {
        return as("john.doe", true, () => {
            const page = ec.screen
                .makeTest()
                .rootScreen("component://webroot/screen/webroot.xml")
                .renderMode("html")
                .withStaticData()
                .render(
                    "apps/Sales/Agreements/PriceLists/PriceListDetail",
                    {lastStandalone: "true", priceListId: "BOSS_PRICE_LIST", productIds: "BOSS_PRD_OWN", runEffectivePrices: true},
                    null
                )
            const href = (/href="([^"]*effectiveOutput[^"]*)"/.exec(String(page.output)) || [])[1] || ""
            const url = href.replace(/&amp;/g, "&")
            const parameters = {}
            for (const pair of url.substring(url.indexOf("?") + 1).split("&")) {
                const at = pair.indexOf("=")
                if (at > 0) parameters[decodeURIComponent(pair.substring(0, at))] = decodeURIComponent(pair.substring(at + 1))
            }
            const output = ec.screen
                .makeTest()
                .rootScreen("component://webroot/screen/webroot.xml")
                .render(url.substring(1, url.indexOf("?")), parameters, null)
            return {href, status: output.status, errors: output.errorMessages.join(" | "), text: String(output.output || "")}
        })
    },
    then({href, status, errors, text}) {
        href.startsWith("/apps/Sales/Agreements/PriceLists/PriceListDetail/effectiveOutput?")
        href.includes("priceListId=BOSS_PRICE_LIST")
        status == 200
        errors == ""
        text.includes("BOSS_PRD_OWN")
    }
})
feature("resolved list and explanation output render in #mode", {
    where: [{mode: "tui"}, {mode: "qvt"}],
    when({mode}) {
        return as("catalog.price.read", true, () => ({
            list: render(
                "Prices/PriceLists/PriceListDetail",
                {priceListId: "BOSS_PRICE_LIST", productIds: "BOSS_PRD_OWN", runEffectivePrices: true},
                mode
            ),
            // qvt: the shared screen itself, not the wrapper's subscreens placeholder that a fragment of its level is
            trace: render(
                "Prices/PriceExplain",
                Object.assign(
                    {productId: "BOSS_PRD_OWN", organizationPartyId: "ORG_ZIZI_SERVICES"},
                    mode === "qvt" ? {lastStandalone: "true"} : {}
                ),
                mode
            )
        }))
    },
    then({list, trace, mode}) {
        list.errorMessages.length == 0
        trace.errorMessages.length == 0
        if (mode !== "qvt") list.output.includes("BOSS_PRD_OWN")
        !trace.output.includes("SERV-SUPPLY-01")
        // COM-UI-006: the trace's CSV export is offered in qvt too, as html offers it
        mode !== "qvt" || /renderMode=csv/.test(trace.output)
    }
})
