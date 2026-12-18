// Mantle's inventory datasets beside the inventory dataset, granted to the Insights groups (Big-Reviews1 E:D-5): stock by
// expiry over the same asset document. It waits for the steward's Admit, as the inventory dataset does; once admitted a reader
// reads their own organization's rows only; an app user with no Insights group reads none. Stock by expiry is the dataset of the expiring-stock alert template (report/boss-warehouse-stock-expiring.json).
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
