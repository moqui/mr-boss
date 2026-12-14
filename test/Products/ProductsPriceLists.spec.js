const S = "ironstone.products.PriceListServices.",
    M = "mantle.product.PriceServices.",
    P = "mantle.product."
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
        login("john.doe")
        ec.artifactExecution.disableAuthz()
    },
    cleanup() {
        ec.message.clearErrors()
        ec.artifactExecution.enableAuthz()
    }
})
feature("shared list and explanation services enforce direction owner and trace grants without relying on artifact checks", {
    when() {
        return {
            sales: as("catalog.price.read", () => call(S + "find#ProductPriceLists", {includeHistory: true})),
            supplier: as("catalog.supplier.price.read", () => call(S + "find#ProductPriceLists", {includeHistory: true})),
            reader: as("catalog.reader", () =>
                invoke(S + "get#PriceExplanation", {
                    productId: "BOSS_PRD_OWN",
                    organizationPartyId: "ORG_ZIZI_SERVICES",
                    direction: "sales"
                })
            ),
            hidden: as("catalog.price.read", () =>
                invoke(S + "get#PriceExplanation", {
                    productId: "BOSS_PRD_OTHER",
                    organizationPartyId: "ORG_ZIZI_RETAIL",
                    direction: "sales"
                })
            ),
            // as of a fixed date: the demo's next price (BOSS_PRICE_NEXT) starts relative to the load
            explained: as("catalog.price.read", () =>
                call(S + "get#PriceExplanation", {
                    productId: "BOSS_PRD_OWN",
                    organizationPartyId: "ORG_ZIZI_SERVICES",
                    direction: "sales",
                    validDate: "2026-06-01 00:00:00"
                })
            ),
            // load#ScheduledPriceDemo moved the 2099 placeholders: the switch is the first of the month after next, ahead of the load
            scheduled: (() => {
                const at = productPriceId =>
                    ec.entity.find("mantle.product.ProductPrice").condition({productPriceId}).disableAuthz().one()
                const millis = value => ec.user.timestampMillis(value)
                return {
                    now: millis(ec.user.nowTimestamp),
                    salesThru: millis(at("BOSS_PRICE_SALES").thruDate),
                    nextFrom: millis(at("BOSS_PRICE_NEXT").fromDate)
                }
            })()
        }
    },
    then({sales, supplier, reader, hidden, explained, scheduled}) {
        scheduled.nextFrom == scheduled.salesThru
        scheduled.nextFrom > scheduled.now
        scheduled.nextFrom < scheduled.now + 63 * 86400000
        sales.priceListRows.some(r => r.priceListId === "BOSS_PRICE_LIST")
        supplier.priceListRows.length == 0
        reader.error.includes("authority")
        hidden.error.includes("not available")
        explained.priceResult.price == 13.5
        explained.priceResult.priceRuleId == "BOSS_PRICE_RULE"
        explained.traceRows.some(r => r.kind === "list-selected")
    }
})
feature("a reader cannot write rules through the native service the shared screens call", {
    when() {
        return as("catalog.price.read", () =>
            invoke(M + "store#ProductPriceRule", {
                priceListId: "BOSS_PRICE_LIST",
                sequenceNum: 20,
                selector: "all",
                baseType: "fixed",
                fixedPrice: 1,
                changeReason: "Not permitted"
            })
        )
    },
    then(native) {
        native.error.includes("not available")
    }
})
// One render per mode, and a second mode only where the screen has its own template: PriceLists has qvt and tui
// sections, PricingSettings none. PriceListDetail and PriceExplain are rendered in each of their modes by ProductsFinish.
const cases = [
    ["Prices/PriceLists", {}, ["qvt", "tui"]],
    ["Settings/PricingSettings", {organizationPartyId: "ORG_ZIZI_SERVICES"}, ["qvt"]]
]
feature("price-list screen #path renders its populated data in #mode", {
    where: cases.flatMap(([path, parameters, modes]) => modes.map(mode => ({path, parameters, mode}))),
    expect({path, parameters, mode}) {
        const result = as("john.doe", () =>
            ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode(mode)
                .withStaticData()
                .render(path, Object.assign({lastStandalone: "-2"}, parameters), null)
        )
        if (result.errorMessages.length) log.warn(result.errorMessages.join(" | "))
        result.status == 200
        result.errorMessages.length == 0
        !/Error rendering|Exception in render/.test(result.output)
        result.output.length > 100
    }
})
feature("a newly saved fixed rule renders in the shared detail projection", {
    when() {
        return as("catalog.price.edit", () => {
            const saved = call(M + "store#ProductPriceList", {
                listName: "Fixed display regression",
                organizationPartyId: "ORG_ZIZI_SERVICES",
                direction: "sales",
                priceUomId: "USD",
                changeReason: "Regression policy"
            })
            call(M + "store#ProductPriceRule", {
                priceListId: saved.priceListId,
                sequenceNum: 10,
                selector: "product",
                productId: "BOSS_PRD_OWN",
                baseType: "fixed",
                fixedPrice: "12.50",
                changeReason: "Fixed amount"
            })
            return call(S + "get#PriceListDetail", {priceListId: saved.priceListId})
        })
    },
    then({priceRuleRows}) {
        priceRuleRows.length == 1
        priceRuleRows[0].calculation.startsWith("Fixed 12.5")
    }
})
feature("a legacy cost row without parties still requires the product owner in the native resolver", {
    when() {
        as("john.doe", () =>
            call("create#" + P + "ProductPrice", {
                productPriceId: "B5B_HIDDEN_COST",
                productId: "BOSS_PRD_OTHER",
                priceTypeEnumId: "PptAverage",
                priceUomId: "USD",
                price: 867.25,
                fromDate: new Date(Date.now() - 1000).toISOString()
            })
        )
        return as("catalog.cost.read", () =>
            invoke(M + "get#ProductPriceByType", {productId: "BOSS_PRD_OTHER", priceTypeEnumId: "PptAverage"})
        )
    },
    then({price, priceAvailable}) {
        price == null
        priceAvailable == false
    }
})
feature("a Products administrator configures pricing and reads its rules while retaining owner scope", {
    when() {
        return as("catalog.admin", () => {
            const options = call(S + "get#PriceListOptions"),
                before = call("mantle.product.PriceServices.get#PricingSettings", {
                    organizationPartyId: "ORG_ZIZI_SERVICES"
                }),
                saved = invoke("mantle.product.PriceServices.store#PricingSettings", {
                    organizationPartyId: "ORG_ZIZI_SERVICES",
                    productPricingSettingId: before.productPricingSettingId, expectedRevision: before.expectedRevision, scheduleRevision: before.scheduleRevision,
                    defaultPriceListId: "BOSS_PRICE_LIST",
                    defaultCurrencyUomId: "USD",
                    defaultPurposeEnumId: "PppPurchase",
                    allowedPurposeIds: "PppPurchase,PppRecurring",
                    changeReason: "Catalog default list"
                }),
                rules = invoke(S + "get#PriceListDetail", {priceListId: "BOSS_PRICE_LIST"})
            return {options, saved, rules}
        })
    },
    then({options, saved, rules}) {
        options.pricingOptions.lists.some(r => r.value === "BOSS_PRICE_LIST")
        saved.error == ""
        saved.settings.defaultPriceListId == "BOSS_PRICE_LIST"
        rules.priceRuleRows.some(r => r.priceRuleId === "BOSS_PRICE_RULE")
    }
})
