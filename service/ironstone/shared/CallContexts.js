/* This software is in the public domain under CC0 1.0 Universal plus a Grant of Patent License. */
// The call-context providers (org.moqui.comms.ProviderInterfaces.call#Context; Big-Reviews1 6.11, Easy-Wins D-10) of Accounting,
// People, Projects and Warehouse: who rings is found by CallerParties.js (the parties of the number and the organizations they
// speak for), and each app answers only through its own reader, called as the user with authorization on, so a caller id that is
// faked brings up nothing the user may not read anyway. A reader that refuses or fails answers nothing for that party; at most
// 20 records.
const callerParties = ec.resource.script("component://mr-boss/service/ironstone/shared/CallerParties.js")
const callRecordLimit = 20
const L = text => ec.l10n.localize(text)

// The app's own service as the user, in a transaction of its own: its result, or null when it refuses or fails (logged).
function asUser(app, name, parameters) {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(name).parameters(parameters).requireNewTransaction(true).call() || {}
        return ec.message.hasError() ? null : out
    } catch (error) {
        ec.logger.warn(app + " call context, " + name + ": " + (error?.message ?? error))
        return null
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
// Each caller party's records from read(partyId), at most the limit, as {title, status, url}.
function collect(p, read) {
    const recordList = []
    if (!ec.user.userId) return {contactList: [], recordList}
    for (const partyId of callerParties.callerParties(p.number, 10)) {
        if (recordList.length >= callRecordLimit) break
        for (const record of read(partyId)) {
            if (recordList.length >= callRecordLimit) break
            if (!recordList.some(row => row.url === record.url)) recordList.push(record)
        }
    }
    return {contactList: [], recordList}
}
const statusOf = row => row.statusDescription || row.statusText || row.statusId || ""

// Accounting: the caller's unpaid invoices as a customer and open bills as a supplier, in the user's active organization,
// through Accounting's own queues (find#Invoices, find#Bills), which refuse a user without the receivables or payables view
// (and a user with no active organization: nothing then).
function accounting(p) {
    const invoice = (kind, row) => ({
        title: ec.resource.expand(kind === "bill" ? "Bill ${id} · ${party}" : "Invoice ${id} · ${party}", "", {
            id: row.invoiceId,
            party: row.customerName || row.supplierName || row.fromName || row.toName || ""
        }),
        status: statusOf(row),
        url:
            "/qapps/Accounting/" +
            (kind === "bill" ? "Payables/BillDetail" : "Receivables/InvoiceDetail") +
            "?recordId=" +
            encodeURIComponent(row.invoiceId)
    })
    const open = row => !["InvoicePmtRecvd", "InvoiceCancelled", "InvoicePmtSent", "InvoiceWriteOff"].includes(row.statusId)
    return collect(p, partyId => [
        ...Array.from(
            asUser("Accounting", "ironstone.accounting.ReceivableServices.find#Invoices", {
                customerPartyId: partyId,
                queue: "unpaid",
                pageSize: 5
            })?.records || []
        ).map(row => invoice("invoice", row)),
        ...Array.from(
            asUser("Accounting", "ironstone.accounting.PayableScreenServices.find#Bills", {supplierPartyId: partyId, pageSize: 5})
                ?.records || []
        )
            .filter(open)
            .map(row => invoice("bill", row))
    ])
}

// People: the caller as a person People admits (its record-lookup's info: the public work identity, never pay or private
// detail), opening Employee360.
function people(p) {
    return collect(p, partyId =>
        Array.from(
            asUser("People", "ironstone.people.ContextServices.lookup#Records", {
                operation: "info",
                records: [{recordEntityName: "mantle.party.Party", recordId: partyId}]
            })?.recordList || []
        ).map(row => ({title: row.title, status: row.typeLabel || L("Employee"), url: row.url}))
    )
}

// Projects: the projects the caller is the client of, among those the user sees (find#Projects, active).
function projects(p) {
    return collect(p, partyId =>
        Array.from(
            asUser("Projects", "ironstone.projects.ProjectServices.find#Projects", {
                list: "active",
                clientPartyId: partyId,
                pageSize: 5,
                withCounts: false
            })?.rowList || []
        ).map(row => ({
            title: ec.resource.expand("Project ${name}", "", {name: row.workEffortName || row.workEffortId}),
            status: statusOf(row),
            url: row.url || "/qapps/Projects/Projects/ProjectDetail?workEffortId=" + encodeURIComponent(row.workEffortId)
        }))
    )
}

// Warehouse: the caller's open outgoing shipments as the customer and open receipts as the supplier, at the user's facilities
// (get#Shipments, get#Receipts), each opening its Warehouse screen.
function warehouse(p) {
    const shipment = (path, row) => ({
        title: ec.resource.expand("Shipment ${id}", "", {id: row.shipmentId}),
        status: statusOf(row),
        url: "/qapps/Warehouse/" + path + "?shipmentId=" + encodeURIComponent(row.shipmentId)
    })
    return collect(p, partyId => [
        ...Array.from(
            asUser("Warehouse", "ironstone.warehouse.PickingServices.get#Shipments", {customerPartyId: partyId, pageSize: 5})
                ?.shipmentRows || []
        ).map(row => shipment("Shipping/ShipmentDetail", row)),
        ...Array.from(
            asUser("Warehouse", "ironstone.warehouse.ReceiptServices.get#Receipts", {supplierPartyId: partyId, pageSize: 5})
                ?.receiptRows || []
        ).map(row => shipment("Receiving/ReceiptDetail", row))
    ])
}

const operations = {accounting, people, projects, warehouse}
;({
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown call context " + op)
        return operations[op](parameters || {})
    }
})
