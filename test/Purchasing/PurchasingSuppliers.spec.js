// Purchasing's suppliers (impl-purchasing P2; design-purchasing Suppliers and Supplier360): the supplier list's buying
// profile columns and finds (find#Suppliers), and Supplier360's Purchasing branch in its one render (html: the supplier check
// of a blocked supplier, the buying profile with the finance fields read only, the category and the profile's history), and the
// supplier's Quotes tab in its one render, as a reader. The rules of the profile, policy, supplier check and a new supplier's
// duplicates are Mantle's (mr-mantle test/order/PurchasePolicy); the access cases are PurchasingAccess's.
// Run: ./moq test mr-boss --spec PurchasingSuppliers
const lib = ec.resource.script("component://mr-boss/test/Purchasing/PurchasingSpecLib.js")
const {ids, users, asUser, invoke} = lib
const supplierService = "ironstone.purchasing.SupplierServices."
const partyIds = result => Array.from(result.supplierRows || []).map(row => row.partyId)

spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("the supplier list shows each supplier's buying profile and finds by approval, block, category and name", {
    when() {
        return asUser(users.read, () => {
            const find = parameters => invoke(supplierService + "find#Suppliers", parameters)
            const all = find({pageSize: 50})
            return {
                pending: partyIds(find({approvalStatusId: "SupaPending"})),
                blocked: partyIds(find({blocked: "Y"})),
                packaging: partyIds(find({partyClassificationId: "BOSS_PUR_CAT_PACKAGING"})),
                named: partyIds(find({text: "halvorsen"})),
                blockedRow: all.supplierRows.find(row => row.partyId === ids.blockedSupplierId),
                pendingRow: all.supplierRows.find(row => row.partyId === ids.pendingSupplierId),
                organizationName: all.organizationName
            }
        })
    },
    then({pending, blocked, packaging, named, blockedRow, pendingRow, organizationName}) {
        // other specs add suppliers in the same database (a duplicate created anyway), so each find names the demo's
        pending.includes(ids.pendingSupplierId) && !pending.includes(ids.blockedSupplierId)
        blocked.includes(ids.blockedSupplierId) && !blocked.includes(ids.pendingSupplierId)
        packaging.includes(ids.pendingSupplierId) && !packaging.includes(ids.blockedSupplierId)
        named.includes(ids.blockedSupplierId) && !named.includes(ids.pendingSupplierId)
        blockedRow.blockText.includes("Quality hold")
        blockedRow.approvalText == "Approved"
        pendingRow.approvalText == "Pending approval"
        pendingRow.approvalColor == "warning"
        organizationName.includes("Biziwork Retail")
    }
})

feature(
    "Supplier360 in Purchasing shows a blocked supplier's check, its buying profile with the terms read only, and its history",
    {
        when() {
            return asUser(users.buyer, () =>
                lib.page("Suppliers/Supplier360/Buying", {vendorPartyId: ids.blockedSupplierId}, "html")
            )
        },
        then({status, errors, output}) {
            status == 200
            errors == []
            output.includes("Purchasing from Halvorsen Metals is blocked: Quality hold")
            output.includes("Buying profile of Biziwork Retail")
            output.includes("Change profile")
            output.includes("Invite to the Supplier app")
            // the supplier has no address or point: no View map (design-crosscut §3.32; MapLinks.js placeShown)
            !output.includes("View map")
            // P4: the header's Approval menu offers a buyer the suspension of a supplier not suspended
            output.includes("Suspend")
            output.includes("(set by finance)")
            output.includes("Raw metals")
            output.includes("Purchasing demo: blocked supplier")
        }
    }
)

// the contact record above every tab asks of each relationship whether the user may change it (check#StaffRelationship): a question,
// so a grant to view the supplier answers it as it answers the record's other reads
feature("a reader, whose grant is to view, opens a supplier that has relationships on its Quotes tab", {
    when() {
        const related = lib.system(() =>
            ec.entity
                .find("mantle.party.PartyRelationship")
                .condition({toPartyId: ids.supplierId})
                .conditionDate("fromDate", "thruDate", null)
                .count()
        )
        const page = asUser(users.read, () =>
            lib.page("Suppliers/Supplier360/PurchasingQuotes", {vendorPartyId: ids.supplierId}, "html")
        )
        return {related, page}
    },
    then({related, page}) {
        related > 0
        page.errors == []
        page.status == 200
    }
})

feature("the supplier offer workbook keeps unit price numeric and currency separate (PUR-UI-008)", {
    requires: ["xlsx"],
    when() {
        const workbook = asUser(users.buyer, () =>
            ec.screen.render({
                rootScreen: "component://webroot/screen/webroot.xml",
                screenPath: "apps/Purchasing/Suppliers/SupplierPrices",
                renderMode: "xlsx",
                parameters: {productId: "DEMO_1_1", vendorPartyId: ids.sharedSupplierId}
            })
        )
        const sheet = lib.system(() =>
            invoke("org.moqui.resource.SpreadsheetServices.read#Spreadsheet", {
                contentBytes: workbook.bytes,
                sheetName: "SupplierOffers"
            })
        )
        const offer = sheet.rowList.find(row => row["Priced product"] === "DEMO_1_1")
        return {price: offer["Unit price"], currency: offer.Currency}
    },
    then({price, currency}) {
        typeof price === "number"
        price === 9
        currency === "USD"
    }
})
