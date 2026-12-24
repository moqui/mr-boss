// The sales order page's per-app registrations (Shared/OrderDetail and its dialogs, OrderPages.js): the app's context service, whose
// routes and capabilities apply, the services that read the order's record and its copy to print, the page's own first action, where
// each linked record opens, and the app's words.
//
// A registration is data, never authority: the services it names check the user and the order themselves, and what the user may do is
// the record's own can. An app with no registration has no order page here, and its answer is that of an order not found. choices is the
// app's own choice of products for a new line, none in Commerce, which edits no order.
// hemp: mr-boss:outline/OrderRecord
const L = text => ec.l10n.localize(text)
const M = "mantle.order.OrderRecordServices."
const C = "ironstone.customerservice.OrderServices."

// links: a route of the app (sharedLinks) with the name of its id, for each kind the app has a screen for
const apps = {
    CustomerService: {
        context: "ironstone.customerservice.AccessServices.get#SharedContext",
        record: C + "get#OrderRecord",
        print: C + "get#OrderPrint",
        choices: "ironstone.customerservice.AccessServices.get#Choices",
        primary: "newCase",
        // the PDF the customer was sent, which Customer Service's own check opens
        storedConfirmation: true,
        links: {
            order: ["Orders/OrderDetail", "orderId"],
            change: ["Orders/OrderChangeDetail", "requestId"],
            changes: ["Orders/OrderChanges", "orderId"],
            newCase: ["Cases/NewCase", "orderId"],
            newReturn: ["Returns/NewReturn", "orderId"]
        },
        words: {unavailable: L("it does not exist, or it is not a sales order of a customer you serve.")}
    },
    Sales: {
        context: "ironstone.sales.ContextServices.get#SharedContext",
        choices: "ironstone.sales.ContextServices.get#Choices",
        record: M + "get#OrderRecord",
        print: M + "get#OrderPrint",
        primary: "edit",
        links: {
            order: ["Orders/OrderDetail", "orderId"],
            customer: ["Accounts/Customer360", "customerPartyId"],
            shipment: ["Orders/ShipmentDetail", "shipmentId"],
            invoice: ["Orders/InvoiceDetail", "invoiceId"],
            change: ["Orders/OrderChangeDetail", "requestId"],
            changes: ["Orders/OrderChanges", "orderId"],
            opportunity: ["Pipeline/OpportunityDetail", "salesOpportunityId"],
            agreement: ["Agreements/AgreementDetail", "agreementId"],
            recurring: ["Agreements/RecurringOrders", "sourceOrderId"]
        },
        words: {unavailable: L("it does not exist, or it is not a quote or order you see in Sales.")}
    },
    Commerce: {
        context: "ironstone.commerce.ContextServices.get#SharedContext",
        record: M + "get#OrderRecord",
        print: M + "get#OrderPrint",
        primary: "reorder",
        links: {
            order: ["Orders/OrderDetail", "orderId"],
            customer: ["Customers/Customer360", "customerPartyId"],
            return: ["Orders/ReturnDetail", "returnId"],
            case: ["Customers/RequestDetail", "requestId"]
        },
        // the same record in the app that works it, for who may open that app's screen
        operations: "ironstone.commerce.ContextServices.get#OperationLinks",
        words: {unavailable: L("it does not exist, it is still an open cart, or it is not of a store you work.")}
    }
}
const appOf = appRoot => (Object.hasOwn(apps, String(appRoot || "")) ? apps[appRoot] : null)

// What stands against a proposed change (preview#OrderChange conflicts) as an app says it: whose the order is, is told in another app
// than its owner's, Sales.
const conflictsOf = (appRoot, conflicts) =>
    Array.from(conflicts || []).filter(row => appRoot !== "Sales" || row.code !== "FORBIDDEN")

;({appOf, conflictsOf})
