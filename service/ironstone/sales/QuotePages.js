// What a quote's page says beside its lines (template/SalesOrderDetail.xml): the facts and stages of the header, what stands out, the
// details at the side and the totals. All of it is what get#Quote and get#QuoteIssues answered the user. CC0 plus patent grant.
// hemp: mr-boss:outline/QuoteInSales
const headers = () => ec.resource.script("component://mr-boss/service/ironstone/shared/OrderHeaders.js")
const L = text => ec.l10n.localize(text)
const joined = (parts, by = " · ") => parts.filter(Boolean).join(by)
const openStatuses = ["OrderOpen", "OrderBeingChanged", "OrderProposed"]

// quote and approval of get#Quote, found of get#QuoteIssues.
function page({quote, approval}, found) {
    const issues = Array.from(found?.issues || [])
    const last = issues.find(issue => issue.issueId === found?.standingIssueId) || issues[0]
    const open = openStatuses.includes(quote.statusId)
    // an issue whose mail is still to go out is not sent
    const sent = last?.recipients?.length ? last : null
    return {
        facts: headers().factRows([
            // one that ended has its lines cancelled: what was offered
            open || !last?.totalText
                ? {label: "Total", text: quote.totalText, main: true}
                : {label: "Offered", text: last.totalText, main: true},
            {label: "Valid through", text: quote.validThruText, main: true},
            {
                label: sent ? "Sent" : "Issued##Quote",
                text: last && last.issuedText + ", " + L("revision") + " " + last.orderRevision,
                main: true
            },
            {label: "Customer reference", text: quote.otherPartyOrderId},
            {label: "Owner", text: quote.ownerName},
            {label: "Revision", text: String(quote.orderRevision)}
        ]),
        stages: headers().stagesOf({...quote, placed: issues.length > 0}, "salesQuote"),
        alerts: open ? openAlerts(quote, approval, found, last) : endAlerts(last),
        details: headers().factRows([
            {label: "Customer", text: quote.customerName},
            {label: "Contact", text: quote.contactName},
            {label: "Seller", text: quote.organizationName},
            {label: "Store", text: quote.storeless ? L("None: taxed through the seller") : quote.storeName},
            {label: "Owner", text: quote.ownerName},
            {label: "Team", text: quote.teamName},
            {label: "Opportunity", text: quote.opportunityName},
            {label: "Entered", text: quote.entryText},
            {label: "Ship to", text: quote.addressText},
            {label: "Ships from", text: quote.facilityName},
            {label: "Currency", text: quote.currencyUomId},
            {label: "Valid from", text: quote.validFromText},
            {label: "Valid through", text: quote.validThruText || L("No end set")},
            {label: "Customer reference", text: quote.otherPartyOrderId}
        ]),
        totalRows: [
            ["Products", quote.productsText],
            ["Shipping", quote.shippingText],
            ["Tax", quote.taxTotalText],
            ["Total", quote.totalText]
        ].map(([label, text]) => ({label: L(label), text}))
    }
}
// What waits for something on a quote still open: {level, text, note, action}.
function openAlerts(quote, approval, found, last) {
    const alerts = []
    const add = (level, text, note = "", action = null) => alerts.push({level, text, note, action})
    if (quote.expired) add("warning", L("This quote has expired."), L("Valid through") + " " + quote.validThruText)
    if (approval?.needsApproval && !approval.approved) {
        const text = approval.refused
            ? "Its approval was refused"
            : approval.requested
              ? "Waiting for approval"
              : "Approval needed"
        const waiting = Array.from(approval.requirements || []).filter(row => row.state !== "approved")
        add(
            approval.requested && !approval.refused ? "info" : "warning",
            L(text),
            joined([...new Set(waiting.map(row => row.ruleText))]),
            approval.canRequest ? "ask" : null
        )
    }
    if (last?.state === "current" && last.failedCount)
        add("warning", last.failedCount + " " + L("failed: send again to retry them"), last.recipientsText)
    if (found?.quoteFound && !found.commercialRevisionOn && quote.canEdit)
        add(
            "warning",
            L(
                "This seller does not count commercial changes only, so its quotes cannot be issued; an administrator turns it on under Sales settings › Defaults."
            )
        )
    return alerts
}
// How a quote that is no longer open ended, when the customer declined it or it was withdrawn once issued.
function endAlerts(last) {
    const {contactName, respondedText, reason} = last?.response || {}
    if (last?.state === "declined")
        return [
            {level: "warning", text: L("The customer declined"), note: joined([contactName, respondedText, reason]), action: null}
        ]
    if (last?.state === "withdrawn") return [{level: "info", text: L("Withdrawn"), note: last.endText, action: null}]
    return []
}
;({page})
