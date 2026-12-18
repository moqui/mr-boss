// Mantle's inventory datasets beside the inventory dataset, granted to the Insights groups (Big-Reviews1 E:D-5, D-7): stock by
// expiry over the same asset document, and order item demand, production material use and output over the other documents
// of its feed. Each waits for the steward's Admit, as the inventory dataset does; once admitted a reader reads their own
// organization's rows only, through Insights and, being business operations, over MCP; an app user with no Insights group
// reads none. Stock by expiry is the dataset of the expiring-stock alert template (report/boss-warehouse-stock-expiring.json).
// The engine's admission and row filter are InsightsDatasets'.
// Run: ./moq test mr-boss --spec InsightsInventoryDatasets
const lib = ec.resource.script("component://mr-boss/test/Insights/InsightsSpecLib.js")
const {ids, users, asUser, system, refusal, invoke} = lib
const R = "org.moqui.report.ReportServices."
const A = "ironstone.insights.AssistServices."
const prefix = "INS_INV_"
const dayText = days => ec.l10n.format(new Date(Date.now() + days * 86400000), "yyyy-MM-dd")

function make(entityName, fields) {
    const row = ec.entity.makeValue(entityName)
    row.setFields(fields, true, null, null)
    row.create()
}
// the ids of this spec's rows a user reads in a dataset over the range, by the field that names them
function idsOf(user, datasetId, field, range) {
    return asUser(user, () => {
        const out = invoke(R + "query#Documents", Object.assign({datasetId, pageSize: 200}, range))
        return Array.from(out.hits || [])
            .map(hit => hit.body?.[field])
            .filter(id => String(id || "").startsWith(prefix))
            .sort()
            .join(",")
    })
}
const admit = datasetId =>
    asUser(users.steward, () => invoke(R + "store#BusinessDataset", {datasetId, admit: true}).dataset?.status)

spec({
    stepwise: true,
    setupSpec() {
        login(users.system)
        system(() => {
            const asset = (assetId, ownerPartyId, days) => {
                make("mantle.product.asset.Asset", {
                    assetId,
                    assetTypeEnumId: "AstTpInventory",
                    statusId: "AstAvailable",
                    ownerPartyId,
                    hasQuantity: "Y",
                    quantityOnHandTotal: 5,
                    availableToPromiseTotal: 5,
                    expectedEndOfLife: dayText(days)
                })
                ec.search.indexDocuments(ec.entity.getDataDocuments("MantleInventoryAsset", {assetId}))
            }
            asset(prefix + "SOON", ids.organizationId, 10)
            asset(prefix + "LATER", ids.organizationId, 60)
            asset(prefix + "OTHER", ids.otherOrganizationId, 10)
        })
    }
})

feature(
    "stock by expiry waits for the steward; then each reader reads their own stock expiring within 30 days, an app user none",
    {
        when() {
            const datasetId = "mantle-inventory-expiring"
            const range = {from: "now", thru: "now+30d"}
            const before = asUser(users.reader, () => refusal(R + "query#Documents", Object.assign({datasetId}, range)))
            const status = admit(datasetId)
            return {
                before,
                status,
                retail: idsOf(users.reader, datasetId, "assetId", range),
                services: idsOf(users.services, datasetId, "assetId", range),
                otherApp: asUser(users.otherApp, () => refusal(R + "query#Documents", Object.assign({datasetId}, range)))
            }
        },
        then({before, status, retail, services, otherApp}) {
            before.includes("not admitted")
            status == "admitted"
            retail == prefix + "SOON"
            services == prefix + "OTHER"
            otherApp.includes("is not authorized")
        }
    }
)

// the expiring-stock alert template's filters (report/boss-warehouse-stock-expiring.json): stock available or on hold with
// some on hand, so a depleted asset the index keeps is left out
feature("the Stock expiring template's filters leave out an expiring asset with nothing on hand", {
    when() {
        system(() => {
            make("mantle.product.asset.Asset", {
                assetId: prefix + "EMPTY",
                assetTypeEnumId: "AstTpInventory",
                statusId: "AstAvailable",
                ownerPartyId: ids.organizationId,
                hasQuantity: "Y",
                quantityOnHandTotal: 0,
                availableToPromiseTotal: 0,
                expectedEndOfLife: dayText(10)
            })
            ec.search.indexDocuments(ec.entity.getDataDocuments("MantleInventoryAsset", {assetId: prefix + "EMPTY"}))
        })
        // the shipped definition as its file has it
        const template = JSON.parse(
            String(ec.resource.getLocationReference("component://mr-boss/report/boss-warehouse-stock-expiring.json").getText())
        )
        const {datasetId, from, thru, filters} = template.body.query
        return {
            all: idsOf(users.reader, datasetId, "assetId", {from, thru}),
            alerted: idsOf(users.reader, datasetId, "assetId", {from, thru, filters})
        }
    },
    then({all, alerted}) {
        all == prefix + "EMPTY," + prefix + "SOON"
        alerted == prefix + "SOON"
    }
})

feature("order item demand, material use and output wait for the steward; then each reader reads their own, over MCP too", {
    when() {
        system(() => {
            make("mantle.product.Product", {productId: prefix + "PRD", productName: "Insights inventory spec product"})
            for (const [key, organizationPartyId] of [
                ["R", ids.organizationId],
                ["S", ids.otherOrganizationId]
            ]) {
                const orderId = prefix + "SO_" + key
                make("mantle.order.OrderHeader", {
                    orderId,
                    statusId: "OrderApproved",
                    currencyUomId: "USD",
                    placedDate: ec.user.nowTimestamp
                })
                make("mantle.order.OrderPart", {
                    orderId,
                    orderPartSeqId: "01",
                    vendorPartyId: organizationPartyId,
                    statusId: "OrderApproved"
                })
                make("mantle.order.OrderItem", {
                    orderId,
                    orderItemSeqId: "01",
                    orderPartSeqId: "01",
                    productId: prefix + "PRD",
                    quantity: 2,
                    unitAmount: 10
                })
                ec.search.indexDocuments(ec.entity.getDataDocuments("MantleInventoryOrderItem", {orderId}))
                const workEffortId = prefix + "RUN_" + key
                make("mantle.work.effort.WorkEffort", {
                    workEffortId,
                    workEffortTypeEnumId: "WetTask",
                    statusId: "WeApproved",
                    ownerPartyId: organizationPartyId,
                    estimatedStartDate: ec.user.nowTimestamp
                })
                for (const typeEnumId of ["WeptConsume", "WeptProduce"])
                    make("mantle.work.effort.WorkEffortProduct", {
                        workEffortProductId: workEffortId + "_" + typeEnumId,
                        workEffortId,
                        productId: prefix + "PRD",
                        typeEnumId,
                        estimatedQuantity: 3,
                        fromDate: ec.user.nowTimestamp
                    })
                for (const documentId of ["MantleInventoryRunConsume", "MantleInventoryRunProduce"])
                    ec.search.indexDocuments(ec.entity.getDataDocuments(documentId, {workEffortId}))
            }
        })
        const range = {from: "now-1d", thru: "now+1d"}
        const sources = {
            "mantle-inventory-demand": "orderId",
            "mantle-inventory-consume": "workEffortId",
            "mantle-inventory-produce": "workEffortId"
        }
        const read = user => Object.entries(sources).map(([datasetId, field]) => idsOf(user, datasetId, field, range))
        const before = asUser(users.reader, () =>
            refusal(R + "query#Documents", Object.assign({datasetId: "mantle-inventory-demand"}, range))
        )
        const statuses = Object.keys(sources).map(admit)
        const mcp = orderId =>
            asUser(users.reader, () =>
                invoke(
                    A + "run#OperationsQuery",
                    Object.assign(
                        {datasetId: "mantle-inventory-demand", aggregate: "count", filterField: "orderId", filterValue: orderId},
                        range
                    )
                )
            )
        return {
            before,
            statuses,
            retail: read(users.reader),
            services: read(users.services),
            own: mcp(prefix + "SO_R"),
            other: mcp(prefix + "SO_S")
        }
    },
    then({before, statuses, retail, services, own, other}) {
        before.includes("not admitted")
        statuses == ["admitted", "admitted", "admitted"]
        retail == [prefix + "SO_R", prefix + "RUN_R", prefix + "RUN_R"]
        services == [prefix + "SO_S", prefix + "RUN_S", prefix + "RUN_S"]
        own.available && own.sourceCount == 1
        other.available && other.sourceCount == 0
    }
})
