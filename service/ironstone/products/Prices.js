// Price projections and reviewed changes. Every native/domain read is scoped before any value enters a response.
// Each invocation keeps its app route local (ProductsLib.forCall).
function run(op, parameters) {
    const lib = ec.resource.script("component://mr-boss/service/ironstone/products/ProductsLib.js"),
        local = lib.forCall(parameters.appRoot),
        {find, one, rows, rowsIn, ms, dateText, ids} = lib,
        {access: shared} = local
    const P = "mantle.product.",
        E = P + "ProductPrice",
        C = "ironstone.products.CatalogServices.",
        M = P + "PriceServices."
    const call = (name, p = {}, newTransaction = false) => local.call(name, p, {sys: true, strict: true, newTransaction})
    const domain = (op, p) => ec.resource.script("component://mr-mantle/service/mantle/product/PricePolicy.js").execute(op, p)
    const enumDescriptions = new Map()
    const enumDescription = enumId => {
        if (!enumDescriptions.has(enumId))
            enumDescriptions.set(enumId, one("moqui.basic.Enumeration", {enumId})?.description || enumId)
        return enumDescriptions.get(enumId)
    }
    // A purchase or customer agreement's price changes on its agreement (PricePolicy.js refuses any other write to it), so its
    // row offers no Schedule, Correct or End (PRD-UI-038). Each agreement is read once.
    const agreementTypes = new Map()
    const onAgreement = agreementId => {
        if (!agreementId) return false
        if (!agreementTypes.has(agreementId))
            agreementTypes.set(agreementId, one("mantle.party.agreement.Agreement", {agreementId})?.agreementTypeEnumId || null)
        return ["AgrPurchase", "AgrSales", "AgrProduct"].includes(agreementTypes.get(agreementId))
    }
    function access() {
        const context = shared()
        if (!context.capabilities.read) throw new Error(ec.l10n.localize("Catalog read authority is required"))
        return context
    }
    // Under Commerce, a store price of a store the user does not work is neither shown nor changed (impl-commerce F47, F51).
    const storeAllowed = productStoreId => {
        const storeIds = access().storeIds
        return !productStoreId || !storeIds || Array.from(storeIds).includes(productStoreId)
    }
    function product(productId) {
        const record = local.readableProduct(productId)
        if (!record) throw new Error(ec.l10n.localize("Product is not available"))
        return record
    }
    function row(productPriceId, write = false) {
        const price = one(E, {productPriceId})
        if (!price) throw new Error(ec.l10n.localize("Price record is not available"))
        product(price.productId)
        domain("access", price)
        if (write) {
            if (!storeAllowed(price.productStoreId)) throw new Error(ec.l10n.localize("Price record is not available"))
            const capabilities = access().capabilities,
                direction = domain("direction", price)
            if (!(
                capabilities.systemAdmin || (direction === "purchase" ? capabilities.supplierPriceEdit : capabilities.priceEdit)
            ))
                throw new Error(ec.l10n.localize("Price edit authority is required"))
        }
        return price
    }
    // A price row as the screens show it: names, state, whether it may be edited or corrected, and margin when allowed.
    function display(price) {
        const out = lib.map(price),
            context = access(),
            capabilities = context.capabilities,
            direction = domain("direction", price),
            now = ms(ec.user.nowTimestamp)
        out.direction = direction === "public" ? "sales" : direction
        out.productName = product(price.productId).productName
        out.priceType = enumDescription(price.priceTypeEnumId)
        out.onAgreement = onAgreement(price.agreementId)
        out.canEdit =
            !out.onAgreement &&
            price.priceTypeEnumId !== "PptAverage" &&
            (capabilities.systemAdmin || (direction === "purchase" ? capabilities.supplierPriceEdit : capabilities.priceEdit))
        for (const field of ["fromDate", "thruDate", "lastUpdatedStamp"]) out[field + "Text"] = dateText(price[field])
        out.canCorrect = out.canEdit && find("mantle.order.OrderItem", {productPriceId: price.productPriceId}).count() === 0
        if (
            capabilities.marginRead &&
            out.direction === "sales" &&
            price.priceTypeEnumId !== "PptAverage" &&
            price.pricePurposeEnumId === "PppPurchase" &&
            !price.termUomId
        )
            Object.assign(
                out,
                call("mantle.product.CostServices.get#ProductMargin", {
                    productId: price.productId,
                    organizationPartyId:
                        price.vendorPartyId || context.activeOrganizationPartyId || context.organizationPartyIds[0],
                    quantityUomId: price.quantityUomId,
                    priceUomId: price.priceUomId,
                    asOfDate: ec.user.nowTimestamp,
                    price: price.price
                })
            )
        out.state =
            ms(price.fromDate) > now
                ? "Scheduled"
                : ms(price.thruDate) != null && ms(price.thruDate) <= now
                  ? "Ended"
                  : "Effective"
        return out
    }
    // the most products whose price rows the list with no product chosen resolves (boss@price-list-product-limit, SEC-BAP-109)
    // (a value that is no whole number above zero is taken as 100); at most five times as many products, and 100 more, are
    // read for them
    function findPrices(p) {
        const configuredLimit = Math.floor(Number(ec.factory.getConfValue("boss@price-list-product-limit")))
        const productLimit = Number.isFinite(configuredLimit) && configuredLimit > 0 ? configuredLimit : 100
        const examineLimit = productLimit * 5 + 100
        const context = access(),
            capabilities = context.capabilities
        // A mounting app's context leaves out the rows its capabilities withhold (Commerce, Customer Service: supplier prices
        // and costs), whatever else the user holds; Mantle's find#ProductPrices answers by the user's own permissions.
        const withheld = price =>
            context.appRoot !== "Products" &&
            (price.priceTypeEnumId === "PptAverage"
                ? !capabilities.costRead
                : domain("direction", price) === "purchase"
                  ? !capabilities.supplierPriceRead
                  : !capabilities.priceRead)
        if (!capabilities.priceRead && !capabilities.supplierPriceRead && !capabilities.costRead)
            throw new Error(ec.l10n.localize("Price read authority is required"))
        if (p.productId) product(p.productId)
        // the products with price rows matching the filters the database can apply, read as one distinct column in product
        // order, then only those the user may read, and at most productLimit of them: the list with no product resolves a
        // bounded number of products' rows, not every price row of the catalog (SEC-BAP-109)
        let productIds = p.productId ? [p.productId] : []
        let productsLimited = false
        if (!p.productId) {
            const cf = ec.entity.conditionFactory
            let query = find(E, {}).selectField("productId").distinct(true).orderBy("productId")
            for (const field of ["priceUomId", "pricePurposeEnumId", "vendorPartyId", "customerPartyId", "productStoreId", "agreementId", "priceTypeEnumId"])
                if (p[field]) query = query.condition(field, p[field])
            if (p.organizationPartyId)
                query = query.condition(
                    cf.makeCondition(
                        [cf.makeCondition("vendorPartyId", "equals", p.organizationPartyId), cf.makeCondition("customerPartyId", "equals", p.organizationPartyId)],
                        "or"
                    )
                )
            const batchSize = 500
            for (let offset = 0; productIds.length <= examineLimit; offset += batchSize) {
                const batch = Array.from(query.offset(offset).limit(batchSize).list()).map(price => price.productId)
                productIds.push(...local.visibleProductIds(batch))
                if (batch.length < batchSize) break
            }
            if (productIds.length > examineLimit) {
                productIds = productIds.slice(0, examineLimit)
                productsLimited = true
            }
        }
        const matching = []
        // the limit counts the products whose rows are shown (after the dates, direction and the app's withheld rows), read
        // until productLimit of them have shown a row, or examineLimit products were read (SEC-BAP-109 review)
        let shownProducts = 0
        for (const productId of productIds) {
            if (!p.productId && shownProducts >= productLimit) {
                productsLimited = true
                break
            }
            const before = matching.length
            ec.message.pushErrors()
            try {
                const found = call(M + "find#ProductPrices", {
                    productId,
                    includeHistory: p.includeHistory,
                    asOfDate: p.asOfDate,
                    direction: p.direction || "all",
                    priceTypeEnumId: p.priceTypeEnumId
                })
                for (const price of found.productPriceList || []) {
                    if (
                        p.organizationPartyId &&
                        price.vendorPartyId !== p.organizationPartyId &&
                        price.customerPartyId !== p.organizationPartyId
                    )
                        continue
                    if (p.priceUomId && price.priceUomId !== p.priceUomId) continue
                    if (p.pricePurposeEnumId && price.pricePurposeEnumId !== p.pricePurposeEnumId) continue
                    if (p.vendorPartyId && price.vendorPartyId !== p.vendorPartyId) continue
                    if (p.customerPartyId && price.customerPartyId !== p.customerPartyId) continue
                    if (p.productStoreId && price.productStoreId !== p.productStoreId) continue
                    if (!storeAllowed(price.productStoreId)) continue
                    if (withheld(price)) continue
                    if (p.agreementId && price.agreementId !== p.agreementId) continue
                    matching.push(price)
                }
            } catch (e) {
                ec.logger.error("Price rows for product " + productId + " failed: " + e)
            } finally {
                ec.message.clearErrors()
                ec.message.popErrors()
            }
            if (matching.length > before) shownProducts++
        }
        matching.sort(
            (a, b) =>
                String(a.productId).localeCompare(String(b.productId)) ||
                ms(b.fromDate) - ms(a.fromDate) ||
                String(a.productPriceId).localeCompare(String(b.productPriceId))
        )
        // only the page shown is decorated: names, margins and order counts are read for these rows alone
        const shown = lib.page(matching, p)
        return {
            priceRows: shown.rows.map(display),
            priceRowsCount: shown.count,
            pageIndex: shown.pageIndex,
            pageSize: shown.pageSize,
            productsLimited
        }
    }
    function store(p) {
        access()
        if (p.productPriceId) {
            const old = row(p.productPriceId, true)
            if (p.productId && p.productId !== old.productId) throw new Error(ec.l10n.localize("Price is not on this product"))
        } else product(p.productId)
        if (!storeAllowed(p.productStoreId)) throw new Error(ec.l10n.localize("Store is not available"))
        return call(M + "store#ProductPrice", p)
    }
    function replace(p) {
        access()
        row(p.productPriceId, true)
        return call(M + "replace#ProductPrice", p)
    }
    function expire(p) {
        access()
        row(p.productPriceId, true)
        return call(M + "expire#ProductPrice", p)
    }
    // The organizations, suppliers and customers the user may price for: parties in those roles, read by role and then
    // by ID, with names from one query each.
    function options() {
        const context = access(),
            capabilities = context.capabilities,
            roleRows = find("mantle.party.PartyRole")
                .condition("roleTypeId", "in", ["OrgInternal", "Supplier", "Customer"])
                .list(),
            roles = {OrgInternal: new Set(), Supplier: new Set(), Customer: new Set()}
        for (const role of roleRows) roles[role.roleTypeId].add(role.partyId)
        const partyIds = [...roles.OrgInternal, ...roles.Supplier, ...roles.Customer],
            isBusinessParty = ec.resource
                .script("component://mr-mantle/service/mantle/party/Households.js")
                .isBusinessParty(),
            parties = rowsIn("mantle.party.Party", "partyId", partyIds).filter(
                party =>
                    isBusinessParty(party) &&
                    (!party.privateOwnerUserId || party.privateOwnerUserId === ec.user.userId) &&
                    (capabilities.systemAdmin ||
                        context.ownerPartyIds.includes(party.ownerPartyId) ||
                        context.organizationPartyIds.includes(party.partyId))
            ),
            names = new Map()
        for (const person of rowsIn("mantle.party.Person", "partyId", partyIds)) names.set(person.partyId, person.firstName)
        for (const org of rowsIn("mantle.party.Organization", "partyId", partyIds)) names.set(org.partyId, org.organizationName)
        const partyOption = party => ({
            value: party.partyId,
            label: (names.get(party.partyId) || party.partyId) + " (" + party.partyId + ")"
        })
        const defaultOrg = context.activeOrganizationPartyId || context.organizationPartyIds[0] || null,
            pricingDefaults =
                defaultOrg && (capabilities.priceRead || capabilities.supplierPriceRead || capabilities.catalogAdmin)
                    ? call(M + "get#PricingSettings", {organizationPartyId: defaultOrg}).settings
                    : {}
        return {
            pricingDefaults,
            priceOptions: {
                organizations: parties.filter(party => roles.OrgInternal.has(party.partyId)).map(partyOption),
                suppliers: parties
                    .filter(party => roles.Supplier.has(party.partyId) && !roles.OrgInternal.has(party.partyId))
                    .map(partyOption),
                customers: parties.filter(party => roles.Customer.has(party.partyId)).map(partyOption),
                types: lib
                    .enumOptions("ProductPriceType")
                    .filter(option => option.value !== "PptAverage" || capabilities.costRead),
                purposes: lib.enumOptions("ProductPricePurpose"),
                currencies: rows("moqui.basic.Uom", {uomTypeEnumId: "UT_CURRENCY_MEASURE"}).map(uom => ({
                    value: uom.uomId,
                    label: uom.uomId + " · " + uom.description
                })),
                units: rows("moqui.basic.Uom")
                    .filter(
                        uom =>
                            uom.uomTypeEnumId !== "UT_CURRENCY_MEASURE" &&
                            (uom.uomTypeEnumId !== "UT_OTHER_MEASURE" || ["OTH_ea", "OTH_ct", "OTH_pp"].includes(uom.uomId))
                    )
                    .map(uom => ({value: uom.uomId, label: uom.description + " (" + uom.uomId + ")"})),
                // under Commerce, the stores the user works (a store-limited staff member's own, F47)
                stores: rows(P + "store.ProductStore")
                    .filter(store => capabilities.systemAdmin || context.ownerPartyIds.includes(store.organizationPartyId))
                    .filter(store => !context.storeIds || context.storeIds.includes(store.productStoreId))
                    .map(store => ({value: store.productStoreId, label: store.storeName || store.productStoreId}))
            },
            defaultOrganizationPartyId: defaultOrg,
            canPriceEdit: capabilities.priceEdit,
            canSupplierPriceEdit: capabilities.supplierPriceEdit
        }
    }
    function audit(p) {
        access()
        product(p.productId)
        const allowed = call(M + "find#ProductPrices", {productId: p.productId, includeHistory: true}).productPriceList,
            changes = []
        let historyRestricted = false
        const labels = {
            price: "Unit price",
            minQuantity: "Minimum quantity",
            fromDate: "Effective from",
            thruDate: "Through",
            priceUomId: "Currency",
            quantityUomId: "Quantity unit",
            vendorPartyId: "Vendor",
            customerPartyId: "Customer",
            priceTypeEnumId: "Price type",
            pricePurposeEnumId: "Purpose",
            productId: "Product",
            productStoreId: "Store",
            agreementId: "Agreement",
            agreementItemSeqId: "Agreement item",
            changeReason: "Reason",
            otherPartyItemId: "Supplier item code",
            otherPartyItemName: "Supplier item name",
            standardLeadTimeDays: "Lead time in days",
            termUomId: "Term unit"
        }
        const text = (field, value) =>
            value == null
                ? ""
                : ["fromDate", "thruDate"].includes(field) && Number.isFinite(ms(value))
                  ? dateText(value)
                  : ["priceTypeEnumId", "pricePurposeEnumId"].includes(field)
                    ? enumDescription(value)
                    : String(value)
        for (const price of allowed) {
            if (p.productPriceId && price.productPriceId !== p.productPriceId) continue
            const direction = domain("direction", price),
                org = direction === "purchase" ? price.customerPartyId : price.vendorPartyId
            if (
                (p.direction && p.direction !== "all" && p.direction !== (direction === "public" ? "sales" : direction)) ||
                (p.organizationPartyId && p.organizationPartyId !== org) ||
                (p.priceUomId && p.priceUomId !== price.priceUomId)
            )
                continue
            // A legacy row's earlier amounts show only when each of its earlier scopes is readable (PricePolicy).
            if (!domain("earlierScopesVisible", {productPriceId: price.productPriceId}).visible) {
                historyRestricted = true
                continue
            }
            for (const log of rows("moqui.entity.EntityAuditLog", {changedEntityName: E, pkPrimaryValue: price.productPriceId})) {
                if ((p.fromDate && ms(log.changedDate) < ms(p.fromDate)) || (p.thruDate && ms(log.changedDate) >= ms(p.thruDate)))
                    continue
                changes.push({
                    productPriceId: price.productPriceId,
                    direction,
                    priceUomId: price.priceUomId,
                    changedFieldName: log.changedFieldName,
                    fieldLabel: labels[log.changedFieldName] || log.changedFieldName,
                    oldValueText: log.oldValueText,
                    newValueText: log.newValueText,
                    oldDisplay: text(log.changedFieldName, log.oldValueText),
                    newDisplay: text(log.changedFieldName, log.newValueText),
                    changeReason: log.changeReason || price.changeReason,
                    changedByUserId: log.changedByUserId,
                    changedDate: log.changedDate,
                    changedDateText: dateText(log.changedDate)
                })
            }
        }
        changes.sort((a, b) => ms(b.changedDate) - ms(a.changedDate))
        return {auditRows: changes.slice(0, 1000), historyRestricted}
    }
    // The organization's default price currency, else the user's.
    function defaultCurrency(organizationPartyId) {
        const settings = organizationPartyId ? call(M + "get#PricingSettings", {organizationPartyId}).settings || {} : {}
        return settings.defaultCurrencyUomId || ec.user.userAccount?.currencyUomId || null
    }
    function statistics(p) {
        const context = access(),
            capabilities = context.capabilities
        product(p.productId)
        const direction = p.direction || "sales",
            org = p.organizationPartyId || context.activeOrganizationPartyId || context.organizationPartyIds[0]
        if (
            !["sales", "purchase"].includes(direction) ||
            !(direction === "sales" ? capabilities.priceRead : capabilities.supplierPriceRead)
        )
            throw new Error(ec.l10n.localize("Price authority for this direction is required"))
        if (!org || (!capabilities.systemAdmin && !context.ownerPartyIds.includes(org)))
            throw new Error(ec.l10n.localize("Choose an available price organization"))
        const currency = p.priceUomId || defaultCurrency(org)
        if (one("moqui.basic.Uom", {uomId: currency})?.uomTypeEnumId !== "UT_CURRENCY_MEASURE")
            throw new Error(ec.l10n.localize("Choose a price currency"))
        const got = call(P + "InventoryReportServices.get#PriceHistoryInfo", {
            productIdList: [p.productId],
            vendorPartyId: direction === "sales" ? org : null,
            customerPartyId: direction === "purchase" ? org : null,
            direction,
            currencyUomId: currency,
            fromDate: p.fromDate,
            // thru is exclusive here; get#PriceHistoryInfo takes its thruDate in, so it gets the instant before
            thruDate: p.thruDate ? new Date(ms(p.thruDate) - 1) : ec.user.nowTimestamp
        })
        return {
            statisticsAvailable: got.searchAvailable,
            statisticsMessage: got.searchAvailable
                ? "Transacted order prices in " + currency + " for " + org + "."
                : "Search is unavailable; transaction price statistics cannot be calculated.",
            statisticsRows: Object.entries(got.infoByProductId || {}).map(([productId, data]) =>
                Object.assign({productId, direction, organizationPartyId: org, priceUomId: currency}, data)
            )
        }
    }
    const operations = {findPrices, store, replace, expire, options, audit, statistics}
    if (!operations[op]) throw new Error("Unknown price operation " + op)
    return operations[op](parameters)
}
;({execute: run})
