// The header of an order's page in any app (template/OrderPageParts.xml RecordFacts, a status-bar): its facts and its stages. An app
// gives what its own read answers, so its page shows no more than that. CC0 plus patent grant.
// hemp: mr-boss:outline/OrderRecord
const words = () => ec.resource.script("component://mr-mantle/service/mantle/other/StatusLabels.js")

// The facts as the header draws them: those with a text, {label, text, url, tracking, main}, the label in the user's language.
const factRows = rows =>
    rows
        .filter(row => row.text)
        .map(row => Object.assign({url: null, tracking: false, main: false}, row, {label: ec.l10n.localize(row.label)}))

// The stages for the status bar, {statusIds, labels}, in the words of the order's kind (StatusLabels.js: salesOrder, purchaseOrder,
// salesQuote). One that is held or ended stands after the last stage it reached. order: {orderId, statusId}, its statusText where
// the caller has read it, and what says how far it came: placed and approved.
const stagesOfKind = {
    salesOrder: ["OrderOpen", "OrderPlaced", "OrderApproved", "OrderCompleted"],
    purchaseOrder: ["OrderOpen", "OrderPlaced", "OrderApproved", "OrderCompleted"],
    salesQuote: ["OrderOpen", "OrderProposed", "OrderPlaced"]
}
function stagesOf(order, kind = "salesOrder") {
    const stages = stagesOfKind[kind].slice()
    const {statusId} = order
    if (!stages.includes(statusId)) {
        const reached = order.approved ? 3 : order.placed ? 2 : 1
        if (["OrderCancelled", "OrderRejected"].includes(statusId)) stages.splice(reached, stages.length, statusId)
        else if (["OrderBeingChanged", "OrderRequested", "OrderProposed"].includes(statusId)) stages.splice(0, 1, statusId)
        else stages.splice(statusId === "OrderSent" ? 3 : reached, 0, statusId)
    }
    return {
        statusIds: stages,
        labels: Object.assign(words().statusLabels(kind), {
            [statusId]: order.statusText || words().statusLabel(statusId, kind, {orderId: order.orderId})
        })
    }
}
;({factRows, stagesOf})
