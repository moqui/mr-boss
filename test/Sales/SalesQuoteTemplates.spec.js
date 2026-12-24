// Sales' quote template screens (impl-sales P12; design-sales §5 QuoteTemplates and QuoteTemplateDetail): QuoteTemplateDetail's one qvt
// render as the manager (the record header with the published state, Start successor and New quote, the lines with their pricing: One-
// Two's fixed bundle rate and its reason, the overview, the preview priced for Wingtip with its total, the history), and Quote templates'
// one html render as the rep (the published template listed, the manager's draft not, no New template). The rules are Mantle's
// SalesQuoteTemplates. Demo data: data/demo/70Sales.xml (P12 block).
// Run: ./moq test mr-boss --spec SalesQuoteTemplates
const lib = ec.resource.script("component://mr-boss/test/Sales/SalesSpecLib.js")
const {ids, users, asUser, page} = lib
const {templates} = ids

feature("QuoteTemplateDetail shows a published template to its manager with its preview; Quote templates lists it to a rep", {
    when() {
        return {
            detail: asUser(users.manager, () =>
                page("Quotes/QuoteTemplateDetail", {orderId: templates.refit, previewCustomerPartyId: ids.accounts.wingtip})
            ),
            list: asUser(users.rep, () => page("Quotes/QuoteTemplates", {}, "html"))
        }
    },
    then({detail, list}) {
        detail.errors.length == 0
        detail.output.includes("Store refit starter")
        detail.output.includes("Published")
        detail.output.includes("Start successor")
        detail.output.includes("New quote")
        detail.output.includes("Demo Product One-Two")
        detail.output.includes("Refit bundle rate")
        detail.output.includes("Priced on the quote's date")
        detail.output.includes("Installation and delivery")
        detail.output.includes("45 days")
        // the preview prices One-One at Wingtip's own price and keeps One-Two's fixed rate
        detail.output.includes("Wingtip Traders")
        detail.output.includes("Example total")
        // a published template is not changed in place: no line editing
        !detail.output.includes("Add shipping charge")
        list.errors.length == 0
        list.output.includes("Quote templates")
        list.output.includes("Store refit starter")
        !list.output.includes("Yearly service visit")
        // New template is shown disabled with the reason, no dialog
        !list.output.includes('id="NewTemplateDialog"')
        list.output.includes("New template: Needs quote editing")
    }
})

// Retail has no books of its own: its currency is its parent's, an organization the manager has no part in
feature("a template started with no currency chosen is in the organization's own, which its books' parent sets", {
    when() {
        const orderName = "SQTSPEC in the organization's currency"
        const made = asUser(users.manager, () =>
            page("Quotes/QuoteTemplates/createQuoteTemplate", {organizationPartyId: ids.organizationId, orderName})
        )
        const find = (entity, values) => Array.from(ec.entity.find(entity).condition(values).disableAuthz().list())
        return {
            errors: made.errors,
            ownBooks: find("mantle.ledger.config.PartyAcctgPreference", {organizationPartyId: ids.organizationId}).length,
            currencies: find("mantle.order.OrderHeader", {orderName}).map(order => order.currencyUomId)
        }
    },
    then(r) {
        r.ownBooks == 0
        r.errors == []
        r.currencies == ["USD"]
    }
})

// The copy's lines are totalled with the rep's own reads, limited to the orders assigned to them or their team.
feature("a rep makes a quote from the published template with its lines, which is theirs", {
    when() {
        const made = asUser(users.rep, () =>
            page("Quotes/QuoteTemplateDetail/createQuote", {
                customerPartyId: ids.accounts.wingtip,
                templateOrderId: templates.refit,
                orderName: "SQTSPEC from the template"
            })
        )
        const find = (entity, values) => Array.from(ec.entity.find(entity).condition(values).disableAuthz().list())
        const quoteId = find("mantle.order.OrderHeader", {parentOrderId: templates.refit})[0]?.orderId || "NONE"
        const products = orderId =>
            find("mantle.order.OrderItem", {orderId, itemTypeEnumId: "ItemProduct"})
                .map(line => line.productId)
                .sort()
        return {
            errors: made.errors,
            products: products(quoteId),
            templateProducts: products(templates.refit),
            owners: find("mantle.order.OrderPartParty", {orderId: quoteId, roleTypeId: "SalesRepresentative"}).length,
            total: find("mantle.order.OrderPart", {orderId: quoteId})[0]?.partTotal.toNumber()
        }
    },
    then(r) {
        r.errors == []
        r.products.length > 0 && r.products == r.templateProducts
        r.owners == 1
        r.total > 0
    }
})

// P12 review: a template is never another app's order. Customer Service's order lookup (its palette and OrderDetail read the same
// record kind) finds neither the demo template's id nor its name for an agent of Retail.
feature("Customer Service's order lookup never finds a quote template", {
    when() {
        const cs = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
        const find = term =>
            cs.asUser(cs.users.agent, () =>
                cs.invoke("ironstone.customerservice.CaseServices.find#ServiceOrders", {term}).orders.map(row => row.orderId)
            )
        return {byId: find(templates.refit), byName: find("Store refit starter")}
    },
    then({byId, byName}) {
        byId.length == 0
        !byName.includes(templates.refit)
    }
})
