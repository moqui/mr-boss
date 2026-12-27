// Commerce's reports (impl-commerce P11, COM-REPORTS; design-commerce §1.2 Home's period strip, §3 the Reports area;
// ReportingServices.xml): the report catalogue, OnlineSales, CartRecovery and PromotionUse, and Home's PeriodStrip. No
// Commerce analytics engine (F22): each reads its owner's query, filtered to the user's stores, and adds nothing to it.
//
// - The scope: the user's stores (Commerce.js; one asked for must be in it, RECORD_UNAVAILABLE otherwise), at most
//   storeLimit of them (the rest named as left out); the Reports area's grant for the reports (Home's strip is every
//   Commerce user's); the Mantle services check COMMERCE_VIEW and the store scope again.
// - The period: a calendar period (day, week, month, quarter, year) holding the chosen date (today by default), in the
//   user's time zone, against the one before; OnlineSales shows the last count periods. The as-of time is now: an order or
//   invoice is counted once the sales index has it.
// - Currency: amounts are never summed across currencies. Each store's rows, the totals and the top products are read per
//   currency (the stores' default currencies and those of their orders and invoices in the window), a row per currency; a
//   currency asked for narrows them.
// - Orders and net sales are the owners' metrics (X11): Sales' orders.placed is get#SalesOrderSummary (placed orders by
//   placed date; an open cart is never an order, and RecurringTemplate bases once Shop P7 marks them, F112) and
//   Accounting's revenue.invoicedNet is get#SalesInvoiceSummary's net sales (invoiced product lines less discounts); the
//   top products are get#SalesTopProduct's, each with productStoreIds (F21). Home's strip and OnlineSales' totals are one
//   function (totalsOf), so they agree.
// - CartRecovery and PromotionUse are Mantle's get#CartRecoverySummary and get#PromotionUseSummary for the period.
// - Each answer carries its as-of time, period, time zone, filters and what it left out; with output csv it is the same
//   rows, formula-like text guarded, and the export audited (org.moqui.report.ReportServices.audit#Export).
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const commerce = ec.resource.script("component://mr-boss/service/ironstone/commerce/Commerce.js")
const {find, one, denied, call, ms} = lib

const storeLimit = 25
const dayMs = 86400000
const placedStatuses = ["OrderPlaced", "OrderProcessing", "OrderApproved", "OrderSent", "OrderCompleted", "OrderHold"]
// the invoices Mantle's sales summaries count: issued or written off (Big-Reviews1 3.4)
const postedStatuses = ec.resource.script("component://mr-mantle/service/mantle/ledger/InvoiceBalances.js").postedStatuses
const intervals = {
    d: {period: "day", label: "Day", previous: "the day before"},
    w: {period: "week", label: "Week", previous: "the week before"},
    M: {period: "month", label: "Month", previous: "the month before"},
    q: {period: "quarter", label: "Quarter", previous: "the quarter before"},
    y: {period: "year", label: "Year", previous: "the year before"}
}
const {blank, unique} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const L = text => ec.l10n.localize(text)
const now = () => Number(ms(ec.user.nowTimestamp))
// a number from a decimal or number (a decimal refuses valueOf, so never Number() or + of one)
const num = value =>
    value == null || value === "" ? 0 : typeof value?.toNumber === "function" ? value.toNumber() : Number(value)
const dayOf = millis => ec.l10n.format(new Date(millis), "yyyy-MM-dd")
const dateText = millis => ec.l10n.format(new Date(millis), "d MMM yyyy")
const stampText = millis => ec.l10n.format(new Date(millis), "d MMM yyyy HH:mm")
const money = (value, currencyUomId) =>
    value == null ? "" : ec.l10n.formatCurrency(lib.money(String(value), currencyUomId), currencyUomId)
// an amount for the CSV, rounded to its currency's digits
const plain = (value, currencyUomId) => (value == null ? "" : String(num(lib.money(String(value), currencyUomId))))
const percentText = value => (value == null ? "" : ec.l10n.format(toDecimal(String(value)), "0.#") + "%")
const changeOf = (current, previous) => (previous ? Math.round((1000 * (current - previous)) / Math.abs(previous)) / 10 : null)
const storeName = productStoreId => one("mantle.product.store.ProductStore", {productStoreId})?.storeName || productStoreId || ""

// ===== scope and period =====
function scopeOf(p, options = {}) {
    const userScope = commerce.required()
    const can = userScope.capabilities
    if (options.reports && !can.reports) denied("PERMISSION_DENIED", L("Commerce reports are not available to you"))
    const omitted = []
    let stores
    if (!blank(p.productStoreId)) {
        const store = commerce.storeIn(userScope, String(p.productStoreId))
        if (!store) denied("RECORD_UNAVAILABLE", ec.resource.expand("Store ${productStoreId} is not available", "", {productStoreId: p.productStoreId}))
        stores = [store]
    } else {
        stores = Array.from(
            commerce
                .storeFind(userScope)
                .orderBy("storeName")
                .orderBy("productStoreId")
                .limit(storeLimit + 1)
                .list()
        )
        if (stores.length > storeLimit) {
            stores = stores.slice(0, storeLimit)
            omitted.push(ec.resource.expand("More than ${count} stores: choose one to read the others.", "", {count: storeLimit}))
        }
    }
    return {userScope, can, stores, storeIds: stores.map(store => store.productStoreId), omitted}
}
// The calendar period holding the chosen date and the ones before it: each {from, thru, key, text}, newest first.
function periodsOf(p, count) {
    const interval = Object.hasOwn(intervals, p.interval) ? p.interval : "M"
    let at = now()
    if (!blank(p.periodDate)) {
        const text = String(p.periodDate).trim()
        at = /^\d{4}-\d{2}-\d{2}/.test(text)
            ? Number(ms(ec.l10n.parseTimestamp(text.slice(0, 10), "yyyy-MM-dd"))) + 12 * 3600000
            : Number(ms(p.periodDate))
        if (!Number.isFinite(at)) denied("PERIOD_INVALID", L("Choose a valid date"))
        if (at > now()) at = now()
    }
    const periods = []
    for (let offset = 0; offset > -count - 1; offset--) {
        const range = ec.user.getPeriodRange(intervals[interval].period, String(offset), String(at))
        const from = Number(ms(range[0])),
            thru = Number(ms(range[1]))
        const text = interval === "d" ? dateText(from) : dateText(from) + " – " + dateText(Math.max(from, thru - dayMs))
        periods.push({from, thru, key: dayOf(from), text})
    }
    return {interval, label: intervals[interval].label, at, periods}
}
// The currencies of the stores' sales in [from, thru): their default currencies, their placed orders' and their issued or
// written-off invoices'; one asked for alone. No store, no currency: Mantle's summaries without productStoreIds would read the
// organizations' sales (or refuse a reader without ACCOUNTING_VIEW), not the stores'.
function currenciesOf(scope, p, from, thru) {
    if (!scope.storeIds.length) return []
    if (!blank(p.currencyUomId)) {
        const currencyUomId = String(p.currencyUomId)
        if (!one("moqui.basic.Uom", {uomId: currencyUomId})) denied("VALUE_INVALID", L("Choose a valid currency"))
        return [currencyUomId]
    }
    const found = scope.stores.map(store => store.defaultCurrencyUomId)
    const distinct = (entity, dateField, statuses, conditions = {}) =>
        Array.from(
            find(entity, conditions)
                .condition("productStoreId", "in", scope.storeIds)
                .condition("statusId", "in", statuses)
                .condition(dateField, ">=", new Date(from))
                .condition(dateField, "<", new Date(thru))
                .selectField("currencyUomId")
                .distinct(true)
                .limit(20)
                .list()
        ).map(row => row.currencyUomId)
    found.push(...distinct("mantle.order.OrderHeader", "placedDate", placedStatuses))
    found.push(...distinct("mantle.account.invoice.InvoiceAndOrganization", "invoiceDate", postedStatuses, {direction: "receivable"}))
    return unique(found).sort()
}
function frame(scope, periodInfo, filters, omitted) {
    const newest = periodInfo.periods[0]
    return {
        asOf: new Date(now()),
        asOfText: stampText(now()),
        periodText: ec.resource.expand("${range} against ${previous}", "", {range: newest.text, previous: L(intervals[periodInfo.interval].previous)}),
        timeZoneText: String(ec.user.timeZone?.getID?.() || ec.user.timeZone || ""),
        filtersText: [
            scope.stores.length
                ? ec.resource.expand("Stores: ${names}", "", {
                      names: scope.stores.map(store => store.storeName || store.productStoreId).join(", ")
                  })
                : L("Stores: none"),
            ...filters.filter(Boolean)
        ].join(" · "),
        omittedText: unique(omitted).join(" "),
        complete: !omitted.length
    }
}

// ===== the owners' metrics =====
// The summaries of one currency over the periods (newest first), for the stores: Sales' orders and Accounting's invoices
// by the period's key; a period without sales is zero. A summary that cannot be read (no search backend) is named.
function summariesOf(storeIds, currencyUomId, periodInfo, omitted) {
    const count = periodInfo.periods.length - 1
    const common = {
        interval: periodInfo.interval,
        intervalCount: count,
        thruDate: new Date(periodInfo.periods[0].thru - 1),
        dateFormat: "yyyy-MM-dd",
        productStoreIds: storeIds,
        currencyUomIds: [currencyUomId]
    }
    const orders = call("mantle.sales.SalesReportServices.get#SalesOrderSummary", common)
    const invoices = call("mantle.sales.SalesReportServices.get#SalesInvoiceSummary", common)
    if (orders.salesOrderSummaryList == null || invoices.salesInvoiceSummaryList == null)
        omitted.push(L("Sales are not indexed here (no search backend): orders and net sales are not shown."))
    const byKey = list =>
        Object.fromEntries(
            Array.from(list || [])
                .filter(line => /^\d{4}-\d{2}-\d{2}$/.test(line.dateKey))
                .map(line => [line.dateKey, line])
        )
    const orderLines = byKey(orders.salesOrderSummaryList)
    const invoiceLines = byKey(invoices.salesInvoiceSummaryList)
    return periodInfo.periods.map(period => {
        const order = orderLines[period.key] || {}
        const invoice = invoiceLines[period.key] || {}
        const orderCount = num(order.orderCount)
        const netSales = num(order.netSales)
        return {
            periodKey: period.key,
            periodText: period.text,
            currencyUomId,
            orderCount,
            itemCount: num(order.productQuantityTotal),
            grossSales: num(order.productSaleTotal),
            discountTotal: num(order.discountTotal),
            netSales,
            invoicedNet: num(invoice.netSales),
            averageOrder: orderCount ? netSales / orderCount : null
        }
    })
}
function topProductsOf(storeIds, currencyUomId, periodInfo) {
    const found = call("mantle.sales.SalesReportServices.get#SalesTopProduct", {
        interval: periodInfo.interval,
        poffset: 0,
        thruDate: new Date(periodInfo.periods[0].thru - 1),
        productStoreIds: storeIds,
        currencyUomIds: [currencyUomId],
        topLimit: 5
    })
    return Array.from(found.topProductList || []).map(line => {
        const product = one("mantle.product.Product", {productId: line.productId})
        return {
            currencyUomId,
            productId: line.productId,
            productName: product?.productName || line.productId,
            pseudoId: product?.pseudoId || line.productId,
            quantity: num(line.totalQuantity),
            sales: num(line.totalSales),
            salesText: money(num(line.totalSales), currencyUomId)
        }
    })
}
const shaped = row =>
    Object.assign(row, {
        grossText: money(row.grossSales, row.currencyUomId),
        discountText: money(row.discountTotal, row.currencyUomId),
        netText: money(row.netSales, row.currencyUomId),
        invoicedText: money(row.invoicedNet, row.currencyUomId),
        averageText: row.averageOrder == null ? "" : money(row.averageOrder, row.currencyUomId)
    })
// The totals of the stores in scope per currency over the periods: Home's strip and OnlineSales' totals both read it.
function totalsOf(scope, currencies, periodInfo, omitted) {
    const out = {}
    for (const currencyUomId of currencies) out[currencyUomId] = summariesOf(scope.storeIds, currencyUomId, periodInfo, omitted)
    return out
}

// ===== get#OnlineSales (design §3 OnlineSales) =====
const salesColumns = [
    {field: "storeName", title: "Store"},
    {field: "periodText", title: "Period"},
    {field: "currencyUomId", title: "Currency"},
    {field: "orderCount", title: "Orders", number: true},
    {field: "itemCount", title: "Items", number: true},
    {field: "grossCsv", title: "Gross", number: true},
    {field: "discountCsv", title: "Discounts", number: true},
    {field: "netCsv", title: "Net sales", number: true},
    {field: "invoicedCsv", title: "Net invoiced", number: true},
    {field: "averageCsv", title: "Average order", number: true}
]
const productColumns = [
    {field: "currencyUomId", title: "Currency"},
    {field: "pseudoId", title: "Product"},
    {field: "productName", title: "Name"},
    {field: "quantity", title: "Quantity", number: true},
    {field: "salesCsv", title: "Sales", number: true}
]
function onlineSales(p) {
    const scope = scopeOf(p, {reports: true})
    const count = Math.min(24, Math.max(1, Math.round(num(p.periodCount) || 6)))
    const periodInfo = periodsOf(p, count)
    const omitted = scope.omitted.slice()
    const oldest = periodInfo.periods[periodInfo.periods.length - 1]
    const currencies = currenciesOf(scope, p, oldest.from, periodInfo.periods[0].thru)
    const shown = periodInfo.periods.slice(0, count)
    const storeRows = []
    for (const store of scope.stores)
        for (const currencyUomId of currencies) {
            const lines =
                scope.stores.length === 1 ? null : summariesOf([store.productStoreId], currencyUomId, periodInfo, omitted)
            if (lines)
                for (const line of lines.slice(0, count))
                    if (line.orderCount || line.invoicedNet)
                        storeRows.push(
                            shaped(
                                Object.assign(line, {
                                    productStoreId: store.productStoreId,
                                    storeName: store.storeName || store.productStoreId
                                })
                            )
                        )
        }
    const totals = totalsOf(scope, currencies, periodInfo, omitted)
    const totalRows = []
    for (const currencyUomId of currencies) {
        const lines = totals[currencyUomId]
        lines.slice(0, count).forEach((line, index) => {
            const previous = lines[index + 1]
            totalRows.push(
                shaped(
                    Object.assign(line, {
                        productStoreId: null,
                        storeName:
                            scope.stores.length === 1
                                ? scope.stores[0].storeName || scope.stores[0].productStoreId
                                : L("All these stores"),
                        orderChange: changeOf(line.orderCount, previous.orderCount),
                        netChange: changeOf(line.invoicedNet, previous.invoicedNet)
                    })
                )
            )
        })
    }
    // one store: its totals are its rows
    const rows = scope.stores.length === 1 ? totalRows : storeRows
    const topProducts = currencies.flatMap(currencyUomId => topProductsOf(scope.storeIds, currencyUomId, periodInfo))
    const answer = Object.assign(
        frame(scope, periodInfo, [!blank(p.currencyUomId) ? L("Currency") + ": " + p.currencyUomId : null], omitted),
        {
            intervalLabel: L(periodInfo.label),
            periodCount: count,
            periodsText: shown[shown.length - 1].text.split(" – ")[0] + " – " + shown[0].text.split(" – ").pop(),
            currencies,
            severalStores: scope.stores.length > 1,
            rows,
            totalRows,
            topProducts
        }
    )
    for (const row of rows.concat(totalRows))
        Object.assign(row, {
            grossCsv: plain(row.grossSales, row.currencyUomId),
            discountCsv: plain(row.discountTotal, row.currencyUomId),
            netCsv: plain(row.netSales, row.currencyUomId),
            invoicedCsv: plain(row.invoicedNet, row.currencyUomId),
            averageCsv: row.averageOrder == null ? "" : plain(row.averageOrder, row.currencyUomId),
            orderChangeText: row.orderChange == null ? "" : percentText(row.orderChange),
            netChangeText: row.netChange == null ? "" : percentText(row.netChange)
        })
    for (const row of topProducts) row.salesCsv = plain(row.sales, row.currencyUomId)
    answer.trafficRows = trafficOf(scope, shown.slice(0, 6))
    const tables = [
        {columns: salesColumns, list: scope.stores.length === 1 ? totalRows : storeRows.concat(totalRows)},
        {columns: productColumns, list: topProducts}
    ]
    return exported(p, "OnlineSales", "Online sales", answer, tables)
}

// impl-marketing P20 (impl-commerce §7, F28; Marketing P15's finding): the visits of the stores' sites and the orders placed, with how
// many a campaign is the primary attribution of, per period (the latest six): Marketing's count#StoreVisits and count#StoreConversions
// after their own store check; none when no site of these stores has a Shop mount, or when Marketing is not there to count them.
function trafficOf(scope, periods) {
    if (!scope.storeIds.length) return []
    const rows = []
    for (const period of periods) {
        try {
            const window = {productStoreIds: scope.storeIds, fromDate: new Date(period.from), thruDate: new Date(period.thru)}
            const visits = lib.probe("mantle.marketing.TrackingServices.count#StoreVisits", window)
            if (!visits.siteCount) return []
            const orders = lib.probe("mantle.marketing.MarketingReportServices.count#StoreConversions", window)
            rows.push({
                periodText: period.text,
                visitCount: visits.visitCount,
                orderCount: orders.orderCount,
                attributedCount: orders.attributedCount,
                attributedText: orders.amountsText || "",
                conversionText: visits.visitCount ? percentText((orders.orderCount * 100) / visits.visitCount) : ""
            })
        } catch (error) {
            ec.logger.warn("Online sales' visits and campaign orders were not counted: " + error.message)
            return []
        }
    }
    return rows
}

// ===== Home's PeriodStrip (design §1.2, §3 Home) =====
// The chosen period's orders and net sales of the stores in scope against the one before, per currency, and its top
// product: the totals OnlineSales shows for the same stores and period (totalsOf).
function homePeriod(p) {
    const scope = scopeOf(p)
    const periodInfo = periodsOf(p, 1)
    const omitted = scope.omitted.slice()
    const current = periodInfo.periods[0]
    const currencies = currenciesOf(scope, p, periodInfo.periods[1].from, current.thru)
    const totals = totalsOf(scope, currencies, periodInfo, omitted)
    const cards = currencies.map(currencyUomId => {
        const [line, previous] = totals[currencyUomId]
        const top = topProductsOf(scope.storeIds, currencyUomId, periodInfo)[0] || null
        const orderChange = changeOf(line.orderCount, previous.orderCount)
        const netChange = changeOf(line.invoicedNet, previous.invoicedNet)
        return {
            currencyUomId,
            orderCount: line.orderCount,
            previousOrderCount: previous.orderCount,
            invoicedNet: line.invoicedNet,
            previousInvoicedNet: previous.invoicedNet,
            ordersText: String(line.orderCount),
            ordersDelta: orderChange == null ? "" : (orderChange >= 0 ? "+" : "") + percentText(orderChange),
            netText: money(line.invoicedNet, currencyUomId),
            netDelta: netChange == null ? "" : (netChange >= 0 ? "+" : "") + percentText(netChange),
            previousText: ec.resource.expand("Before (${period}): ${orders} orders, ${amount} net sales", "", {
                period: periodInfo.periods[1].text,
                orders: previous.orderCount,
                amount: money(previous.invoicedNet, currencyUomId)
            }),
            topProductText: top ? top.productName : L("None yet"),
            topProductDetail: top ? top.salesText : ""
        }
    })
    // impl-marketing P15 (impl-commerce §7, F28): the visits of the stores' sites, from Marketing's tracking events (none shown when no
    // site of these stores has a Shop mount); conversion follows with attribution (Marketing P20)
    const visitsIn = period => {
        if (!scope.storeIds.length) return null
        try {
            return lib.probe("mantle.marketing.TrackingServices.count#StoreVisits", {
                productStoreIds: scope.storeIds,
                fromDate: new Date(period.from),
                thruDate: new Date(period.thru)
            })
        } catch (error) {
            ec.logger.warn("Commerce Home's visits were not counted: " + error.message)
            return null
        }
    }
    const visitsNow = visitsIn(current)
    const visitsBefore = visitsNow?.siteCount ? visitsIn(periodInfo.periods[1]) : null
    const visitChange = visitsBefore ? changeOf(visitsNow.visitCount, visitsBefore.visitCount) : null
    const visits = visitsNow?.siteCount
        ? {
              visitCount: visitsNow.visitCount,
              visitsText: String(visitsNow.visitCount),
              visitsDelta: visitChange == null ? "" : (visitChange >= 0 ? "+" : "") + percentText(visitChange),
              previousText: ec.resource.expand("Before (${period}): ${count}", "", {period: periodInfo.periods[1].text, count: visitsBefore?.visitCount ?? 0})
          }
        : null
    return {
        periodText: current.text,
        previousText: periodInfo.periods[1].text,
        intervalLabel: L(periodInfo.label),
        currencies,
        cards,
        visits,
        omittedText: unique(omitted).join(" "),
        canReports: !!scope.can.reports
    }
}

// ===== get#CartRecovery and get#PromotionUse (design §3) =====
const recoveryColumns = [
    {field: "storeName", title: "Store"},
    {field: "currencyUomId", title: "Currency"},
    {field: "opened", title: "Carts opened", number: true},
    {field: "abandoned", title: "Abandoned", number: true},
    {field: "signedIn", title: "Signed in (could be reminded)", number: true},
    {field: "sends", title: "Recovery sends", number: true},
    {field: "delivered", title: "Delivered", number: true},
    {field: "recovered", title: "Recovered orders", number: true},
    {field: "recoveredCsv", title: "Recovered value", number: true},
    {field: "placed", title: "Placed", number: true}
]
function singlePeriod(p) {
    const periodInfo = periodsOf(p, 1)
    return {periodInfo, current: periodInfo.periods[0]}
}
function cartRecovery(p) {
    const scope = scopeOf(p, {reports: true})
    const {periodInfo, current} = singlePeriod(p)
    const omitted = scope.omitted.slice()
    const found = scope.storeIds.length
        ? call("mantle.order.StoreOperationsServices.get#CartRecoverySummary", {
              productStoreIds: scope.storeIds,
              fromDate: new Date(current.from),
              thruDate: new Date(current.thru)
          })
        : {rows: [], totals: []}
    if (found.truncated) omitted.push(L("More than 5000 carts in this period; the newest 5000 are counted."))
    const keep = row => blank(p.currencyUomId) || row.currencyUomId === String(p.currencyUomId)
    const shape = (row, name) =>
        Object.assign({}, row, {
            storeName: name,
            recoveredText: money(row.recoveredValue, row.currencyUomId),
            recoveredCsv: plain(row.recoveredValue, row.currencyUomId)
        })
    const rows = Array.from(found.rows || [])
        .filter(keep)
        .map(row => shape(row, row.storeName))
    const totalRows = Array.from(found.totals || [])
        .filter(keep)
        .map(row => shape(row, L("All these stores")))
    const answer = Object.assign(
        frame(scope, periodInfo, [!blank(p.currencyUomId) ? L("Currency") + ": " + p.currencyUomId : null], omitted),
        {
            periodText: current.text,
            rows,
            totalRows
        }
    )
    return exported(p, "CartRecovery", "Cart recovery", answer, [{columns: recoveryColumns, list: rows.concat(totalRows)}])
}
const promotionColumns = [
    {field: "storeName", title: "Store"},
    {field: "promotionName", title: "Promotion"},
    {field: "promoCode", title: "Code"},
    {field: "currencyUomId", title: "Currency"},
    {field: "orderCount", title: "Orders", number: true},
    {field: "useCount", title: "Uses", number: true},
    {field: "discountCsv", title: "Discount", number: true},
    {field: "netCsv", title: "Net sales of those orders", number: true},
    {field: "usesLeftText", title: "Uses left"}
]
function promotionUse(p) {
    const scope = scopeOf(p, {reports: true})
    const {periodInfo, current} = singlePeriod(p)
    const omitted = scope.omitted.slice()
    const found = scope.storeIds.length
        ? call("mantle.product.StorePromotionServices.get#PromotionUseSummary", {
              productStoreIds: scope.storeIds,
              storePromotionId: blank(p.storePromotionId) ? null : String(p.storePromotionId),
              fromDate: new Date(current.from),
              thruDate: new Date(current.thru)
          })
        : {rows: [], totals: []}
    if (found.truncated) omitted.push(L("More than 5000 promotion uses in this period; the first 5000 are counted."))
    const keep = row => blank(p.currencyUomId) || row.currencyUomId === String(p.currencyUomId)
    const left = row =>
        [
            row.promotionUsesLeft == null
                ? null
                : ec.resource.expand("promotion ${count}", "", {count: row.promotionUsesLeft}),
            row.codeUsesLeft == null ? null : ec.resource.expand("code ${count}", "", {count: row.codeUsesLeft})
        ]
            .filter(Boolean)
            .join(", ") || L("No limit")
    const shape = row =>
        Object.assign({}, row, {
            storeName: row.productStoreId ? storeName(row.productStoreId) : L("All these stores"),
            promoCode: row.promoCode || (row.productStoreId ? L("Automatic") : ""),
            discountText: money(row.discount, row.currencyUomId),
            netText: money(row.netSales, row.currencyUomId),
            discountCsv: plain(row.discount, row.currencyUomId),
            netCsv: plain(row.netSales, row.currencyUomId),
            usesLeftText: row.productStoreId ? left(row) : ""
        })
    const rows = Array.from(found.rows || [])
        .filter(keep)
        .map(shape)
    const totalRows = Array.from(found.totals || [])
        .filter(keep)
        .map(shape)
    const filters = [
        !blank(p.storePromotionId) ? L("Promotion") + ": " + p.storePromotionId : null,
        !blank(p.currencyUomId) ? L("Currency") + ": " + p.currencyUomId : null
    ]
    const answer = Object.assign(frame(scope, periodInfo, filters, omitted), {periodText: current.text, rows, totalRows})
    return exported(p, "PromotionUse", "Promotion use", answer, [{columns: promotionColumns, list: rows.concat(totalRows)}])
}

// ===== the export =====
// A cell for a spreadsheet: mr-mantle's CatalogCsv.js has the rule.
const {cell: csvCell} = ec.resource.script("component://mr-mantle/service/mantle/product/CatalogCsv.js")
function csvOf(title, answer, tables) {
    const lines = [
        [title],
        [L("Period"), answer.periodText + " (" + answer.timeZoneText + ")"],
        [L("Filters"), answer.filtersText],
        [L("As of"), answer.asOfText],
        [L("Left out"), answer.omittedText || L("Nothing##left out")]
    ].map(cells => cells.map(cell => csvCell(cell)).join(","))
    for (const {columns, list} of tables) {
        lines.push("")
        lines.push(columns.map(column => csvCell(L(column.title))).join(","))
        for (const row of list) lines.push(columns.map(column => csvCell(row[column.field])).join(","))
    }
    return lines.join("\r\n") + "\r\n"
}
// With output csv: the report's CSV and file name, the export audited with its row count.
function exported(p, reportId, title, answer, tables) {
    if (p.output !== "csv") return answer
    const rowCount = tables.reduce((sum, table) => sum + table.list.length, 0)
    ec.service
        .sync()
        .name("org.moqui.report.ReportServices.audit#Export")
        .parameters({kind: "commerce", format: "csv", definitionId: "Commerce." + reportId, rowCount})
        .call()
    return Object.assign(answer, {csvText: csvOf(L(title), answer, tables), fileName: reportId + "-" + dayOf(now()) + ".csv"})
}

// ===== get#ReportCatalogue (design §3; Insights' registration later, Z10) =====
// The reports Commerce owns, each in Insights' catalog contract (an entry id, its owner, title, description, route,
// parameters, export) for a user of the Reports area; ChannelHealth comes with P14. The registered definitions of report/
// (the store operations dashboard and the alert templates) are the framework's, opened from Insights.
const catalogueEntries = [
    {
        entryId: "Commerce.OnlineSales",
        title: "Online sales",
        description:
            "Orders, items, gross, discounts, net sales, net invoiced and average order by store, period and currency; top products.",
        path: "Reports/OnlineSales",
        parameters: "store, period, periods shown, currency"
    },
    {
        entryId: "Commerce.CartRecovery",
        title: "Cart recovery",
        description:
            "Carts opened, abandoned, signed in, recovery sends, delivered, recovered orders and their value, per currency.",
        path: "Reports/CartRecovery",
        parameters: "store, period, currency"
    },
    {
        entryId: "Commerce.PromotionUse",
        title: "Promotion use",
        description: "Orders, uses, discount and the net sales of those orders by promotion and code, with the uses left.",
        path: "Reports/PromotionUse",
        parameters: "store, promotion, period, currency"
    }
]
function catalogue() {
    const userScope = commerce.required()
    if (!userScope.capabilities.reports) return {reports: []}
    return {
        reports: catalogueEntries.filter(entry => !entry.capability || userScope.capabilities[entry.capability]).map(entry => ({
            entryId: entry.entryId,
            ownerApp: "Commerce",
            title: L(entry.title),
            description: L(entry.description),
            path: entry.path,
            url: "/qapps/Commerce/" + entry.path,
            parameters: L(entry.parameters),
            exports: true,
            exportText: L("CSV")
        }))
    }
}

const operations = {catalogue, onlineSales, homePeriod, cartRecovery, promotionUse}

// ===== P14: get#ChannelHealth (design §3 ChannelHealth) =====
// The channel operator's report: Mantle's get#ChannelHealth for the stores and period (COMMERCE_CHANNEL_OPERATE there), its
// message and feed rows as the screen and the CSV show them. Without a period it is of the last 30 days, those that Mantle takes
// with no first day, as the counts that open it have them (Home's Integration errors, Today, Insights); interval names them too.
const LAST_DAYS = "30d"
const messageColumns = [
    {field: "storeName", title: "Store"},
    {field: "remoteText", title: "Remote"},
    {field: "messageTypeText", title: "Message type"},
    {field: "received", title: "Received", number: true},
    {field: "processed", title: "Processed", number: true},
    {field: "errors", title: "Errors", number: true},
    {field: "retried", title: "Retried", number: true},
    {field: "lastSuccessText", title: "Last success"}
]
const feedColumns = [
    {field: "storeName", title: "Store"},
    {field: "feedName", title: "Feed"},
    {field: "formatText", title: "Format"},
    {field: "stateText", title: "State"},
    {field: "lastCompleteText", title: "Last complete build"},
    {field: "rowsText", title: "Products", number: true},
    {field: "skippedText", title: "Skipped", number: true},
    {field: "failures", title: "Failed builds", number: true}
]
function channelHealth(p) {
    const scope = scopeOf(p, {reports: true})
    if (!scope.can.channelOperate) denied("PERMISSION_DENIED", L("Channel health is the channel operator's report"))
    const isLastDays = blank(p.interval) || p.interval === LAST_DAYS
    // of the last days only the end is said: now, or the end of the day chosen
    const {periodInfo, current} = singlePeriod(isLastDays ? {...p, interval: "d"} : p)
    const found = scope.storeIds.length
        ? call("mantle.product.StoreChannelServices.get#ChannelHealth", {
              productStoreIds: scope.storeIds,
              fromDate: isLastDays ? null : new Date(current.from),
              thruDate: new Date(Math.min(current.thru, now()))
          })
        : {messages: [], feeds: [], totals: {}}
    const lastDaysText = () =>
        found.fromDate ? dateText(ms(found.fromDate)) + " – " + dateText(ms(found.thruDate) - 1) : L("Last 30 days")
    const omitted = scope.omitted.slice()
    if (found.truncated) omitted.push(L("More than 10000 messages in this period; the first 10000 are counted."))
    const messages = Array.from(found.messages || [])
    const feeds = Array.from(found.feeds || []).map(row =>
        Object.assign({}, row, {
            rowsText: row.rows == null ? "" : String(row.rows),
            skippedText: row.skipped == null ? "" : String(row.skipped),
            lastCompleteText: row.lastCompleteText || L("None yet")
        })
    )
    const answer = Object.assign(frame(scope, periodInfo, [], omitted), {
        periodText: isLastDays ? lastDaysText() : current.text,
        messages,
        feeds,
        totals: found.totals || {}
    })
    return exported(p, "ChannelHealth", "Channel health", answer, [
        {columns: messageColumns, list: messages},
        {columns: feedColumns, list: feeds}
    ])
}
catalogueEntries.push({
    entryId: "Commerce.ChannelHealth",
    title: "Channel health",
    description:
        "Channel messages received, processed, failed and retried by remote and type, and each feed's last complete build, skips and failures.",
    path: "Reports/ChannelHealth",
    parameters: "store, period",
    capability: "channelOperate"
})
operations.channelHealth = channelHealth
;({
    intervals,
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Commerce report operation " + op)
        return operations[op](parameters || {})
    }
})
