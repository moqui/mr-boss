const helper = ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const {ids} = helper
const invoiceTabs = helper.invoiceTabs
const customerTabs = helper.customerTabs
const destinations = [
    {path: "Receivables/Invoices", text: "Invoices"},
    {path: "Receivables/Invoices", text: "Open receivables by customer", parameters: {summary: "table"}},
    {path: "Receivables/Invoices", text: "Open receivables by customer", parameters: {summary: "chart"}},
    {path: "Receivables/BillingQueue", text: "Billing queue"},
    {path: "Receivables/Statements", text: "Customer statements"},
    {path: "Receivables/StatementPrint", text: "Customer statement"},
    {path: "Receivables/InvoiceBatch", text: "Selected invoices", parameters: {invoiceIdList: [ids.invoiceId]}},
    ...invoiceTabs.map(([tab, text]) => ({
        path: "Receivables/InvoiceDetail/" + tab,
        text,
        parameters: {recordId: ids.invoiceId, lastStandalone: "true"}
    })),
    ...customerTabs.map(([tab, text]) => ({
        path: "Receivables/Customer360/" + tab,
        text,
        parameters: {customerPartyId: ids.customerPartyId, lastStandalone: "true"}
    }))
]

feature("receivables and customer screens render their real content in browser and terminal", {
    when() {
        return helper.asUser("finance.admin", () => {
            const failures = []
            for (const destination of destinations) {
                for (const mode of ["qvt", "tui"]) {
                    const result = helper.page(destination.path, destination.parameters || {}, mode)
                    if (result.status !== 200 || result.errors.length || !result.output.includes(destination.text)) {
                        failures.push(destination.path + " " + mode + ": " + result.status + " " + result.errors.join(" | "))
                    }
                    if (mode === "tui") {
                        try {
                            JSON.parse(result.output)
                        } catch (error) {
                            failures.push(destination.path + " invalid TUI document: " + error.message)
                        }
                    }
                    ec.message.clearErrors()
                }
            }
            return {failures}
        })
    },
    then({failures}) {
        failures == []
    }
})

feature("a reader sees the same invoice lines without the AR editing controls", {
    when() {
        const parameters = {recordId: ids.invoiceId}
        return {
            ar: helper.asUser("finance.ar", () => helper.page("Receivables/InvoiceDetail/Items", parameters, "html")),
            reader: helper.asUser("finance.read", () => helper.page("Receivables/InvoiceDetail/Items", parameters, "html"))
        }
    },
    then({ar, reader}) {
        ar.status == 200
        reader.status == 200
        ar.errors == []
        reader.errors == []
        ar.output.includes("Add line")
        !reader.output.includes("Add line")
        ar.output.includes("Accounting demo services")
        reader.output.includes("Accounting demo services")
    }
})

feature("optional invoice supporting files offer their reviewed versions and default to no selection", {
    when() {
        const parameters = {recordId: ids.finalizedInvoiceId}
        return {
            sender: helper.asUser("finance.ar", () => ({
                context: helper.call("ironstone.accounting.ReceivableServices.get#InvoiceContext", {
                    organizationPartyId: ids.organizationPartyId,
                    invoiceId: ids.finalizedInvoiceId
                }),
                page: helper.page("Receivables/InvoiceDetail", parameters, "html")
            })),
            reader: helper.asUser("finance.read", () => helper.page("Receivables/InvoiceDetail", parameters, "html"))
        }
    },
    then({sender, reader}) {
        sender.context.invoiceSendValue.reviewedAttachmentList == []
        sender.context.receivable.attachmentRows.some(
            row => row.invoiceContentId === "BOSS_ACCT_AR_SUPPORT" && row.fileName === "Scope.txt" && !!row.attachmentVersion
        )
        sender.page.status == 200
        sender.page.errors == []
        sender.page.output.includes("Supporting files")
        sender.page.output.includes("The invoice PDF is included")
        // the invoice has no address of its own: no View map (design-crosscut §3.32; MapLinks.js placeShown)
        !sender.page.output.includes("View map")
        reader.status == 200
        reader.errors == []
        // the reader is shown the invoice itself, not its "not available" state
        reader.output.includes(ids.finalizedInvoiceId)
        !reader.output.includes("Invoice not available")
        !reader.output.includes("Supporting files")
    }
})

feature("customer aging and latest receipt presentation uses the authorized currency summaries", {
    when() {
        return helper.asUser("finance.read", () => {
            const context = helper.call("ironstone.accounting.ReceivableServices.get#CustomerContext", {
                organizationPartyId: ids.organizationPartyId,
                customerPartyId: ids.customerPartyId
            })
            const rows = context.customerDetail.summaryRows
            const failures = []
            if (!rows.length) failures.push("The fixture requires an issued customer invoice summary")
            for (const mode of ["qvt", "tui"]) {
                const money = helper.page("Receivables/Customer360/Money", {customerPartyId: ids.customerPartyId}, mode)
                const header = helper.page("Receivables/Customer360", {customerPartyId: ids.customerPartyId}, mode)
                for (const title of ["Receivables aging", "Current", "1–30 days", "31–60 days", "61–90 days", "Over 90 days"])
                    if (!money.output.includes(title)) failures.push(mode + " missing " + title)
                if (!header.output.includes("Last payment")) failures.push(mode + " missing latest payment")
                if (money.status !== 200 || money.errors.length || header.status !== 200 || header.errors.length)
                    failures.push(mode + " failed rendering a customer summary")
            }
            const headerHtml = helper.page("Receivables/Customer360", {customerPartyId: ids.customerPartyId}, "html")
            for (const row of rows) {
                if (row.lastPaymentAmount == null) {
                    if (!headerHtml.output.includes("No payment received")) failures.push("Missing empty receipt state")
                } else if (!headerHtml.output.includes(ec.l10n.formatCurrency(row.lastPaymentAmount, row.currencyUomId)))
                    failures.push("Missing authorized latest receipt amount")
            }
            if (headerHtml.status !== 200 || headerHtml.errors.length) failures.push("Latest receipt HTML failed rendering")
            // the header's View map (design-crosscut §3.32)
            if (!headerHtml.output.includes("View map")) failures.push("Missing the customer's View map")
            return {failures}
        })
    },
    then({failures}) {
        failures == []
    }
})

feature("customer contact renders the billing address and telephone rather than blank subtype rows", {
    when() {
        return helper.asUser("finance.ar", () => {
            const failures = []
            for (const mode of ["html", "qvt", "tui"]) {
                const result = helper.page("Receivables/Customer360/Contact", {customerPartyId: ids.customerPartyId}, mode)
                if (result.status !== 200 || result.errors.length) failures.push(mode + " contact rendering failed")
                for (const value of ["1350 E. Flamingo Rd.", "1234", "Las Vegas", "Nevada", "89119-5263", "1 702 123-4567"])
                    if (!result.output.includes(value)) failures.push(mode + " missing contact value " + value)
            }
            return {failures}
        })
    },
    then({failures}) {
        failures == []
    }
})

feature("unavailable invoice and customer records render a usable state in both render modes", {
    when() {
        return helper.asUser("finance.ar", () => {
            const failures = []
            for (const [path, parameters, text] of [
                ["Receivables/InvoiceDetail", {recordId: "ACCOUNTING_NOT_AVAILABLE"}, "Invoice not available"],
                ["Receivables/Customer360", {customerPartyId: "ACCOUNTING_NOT_AVAILABLE"}, "Customer not available"]
            ]) {
                for (const mode of ["qvt", "tui"]) {
                    const result = helper.page(path, parameters, mode)
                    if (result.status !== 200 || result.errors.length || !result.output.includes(text))
                        failures.push(path + " " + mode + ": " + result.status + " " + result.errors.join(" | "))
                    ec.message.clearErrors()
                }
            }
            return {failures}
        })
    },
    then({failures}) {
        failures == []
    }
})

feature("batch review names an unavailable invoice without losing the other invoice or retaining its errors", {
    when() {
        return helper.asUser("finance.ar", () => {
            const result = helper.call("ironstone.accounting.ReceivableServices.get#InvoiceBatchContext", {
                organizationPartyId: ids.organizationPartyId,
                invoiceIdList: [ids.invoiceId, "ACCOUNTING_NOT_AVAILABLE"]
            })
            return {result, errors: ec.message.hasError()}
        })
    },
    then({result, errors}) {
        errors == false
        result.batchRows.length == 2
        result.batchRows[0].invoiceId == ids.invoiceId
        result.batchRows[0].available == true
        result.batchRows[1].available == false
        result.batchRows[1].reviewError.includes("not available")
    }
})

// ACC-UI-025: the export answered an empty file when its link carried the reviewed versions as a map's text
feature("the selected invoices export as CSV whether the reviewed versions come as JSON or as text that is not", {
    when() {
        return helper.asUser("finance.ar", () => {
            const exported = sourceVersions => {
                const out = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Accounting.xml")
                    .render(
                        "Receivables/InvoiceBatch/exportInvoices",
                        {organizationPartyId: ids.organizationPartyId, invoiceIdList: ids.invoiceId, sourceVersions},
                        null
                    )
                return String(out.output || "")
            }
            return {json: exported(JSON.stringify({[ids.invoiceId]: 1})), mapText: exported("[" + ids.invoiceId + ":1]")}
        })
    },
    then({json, mapText}) {
        json.startsWith('"Invoice","Customer"') && json.includes(ids.invoiceId)
        mapText.startsWith('"Invoice","Customer"') && mapText.includes(ids.invoiceId)
    }
})

// ACC-UI-026: a send with one bad address among good ones says what reached each recipient, not that the invoice failed
feature("a batch's alert names each recipient's outcome of a send", {
    when() {
        const failedOne = {recipient: "bad-address", status: "failed", errorMessage: "Invalid recipient address"}
        const messages = ec.resource.script("component://mr-boss/service/ironstone/accounting/Receivables.js").execute("batchMessages", {
            results: [
                {invoiceId: "A", success: false, result: {recipientResults: [{recipient: "c@example.com", status: "sent"}, failedOne]}},
                {invoiceId: "B", success: true, result: {recipientResults: [{recipient: "c@example.com", status: "queued"}]}},
                {invoiceId: "C", success: false, result: {recipientResults: [failedOne]}},
                {invoiceId: "D", success: false, errorMessage: "STALE_REVISION: Invoice changed"}
            ]
        })
        return {messages}
    },
    then({messages}) {
        messages[0].text == "A: sent to 1 of 2 recipients; bad-address: Invalid recipient address" && messages[0].warning
        messages[1].text == "B: sent to 1 of 1 recipient" && !messages[1].warning
        messages[2].text == "C: not sent; bad-address: Invalid recipient address"
        messages[3].text == "D: STALE_REVISION: Invoice changed" && messages[3].warning
    }
})

// ACC-UI-038: a print the batch did not make is refused with its reason (404 over HTTP), not an empty answer
feature("a batch's print of an invoice it did not print is refused with its reason", {
    when() {
        return helper.asUser("finance.ar", () => {
            const out = ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Accounting.xml")
                .render(
                    "Receivables/InvoiceBatch/downloadPrintedInvoice",
                    {organizationPartyId: ids.organizationPartyId, downloadInvoiceId: ids.invoiceId, operationKey: "batch-not-run"},
                    null
                )
            return {errors: Array.from(out.errorMessages || []).join(" "), output: String(out.output || "")}
        })
    },
    then({errors, output}) {
        errors.includes("The invoice output is not available")
        output == ""
    }
})

feature("customer context checks the organization even with artifact authorization disabled", {
    when() {
        return helper.asUser(
            "finance.ar",
            () => ({
                own: helper.call("ironstone.accounting.ReceivableServices.get#CustomerContext", {
                    organizationPartyId: ids.organizationPartyId,
                    customerPartyId: ids.customerPartyId
                }),
                foreign: helper.refusal("ironstone.accounting.ReceivableServices.get#CustomerContext", {
                    organizationPartyId: ids.foreignOrganizationPartyId,
                    customerPartyId: ids.customerPartyId
                })
            }),
            false
        )
    },
    then({own, foreign}) {
        own.customerFound == true
        own.customerDetail.customerPartyId == ids.customerPartyId
        own.customerDetail.paymentMethods == []
        own.customerDetail.taxRegistrations == []
        foreign.includes("organization")
    }
})

feature("worker billing amounts require payable view and a reader gets no billing edit actions", {
    when() {
        const parameters = {organizationPartyId: ids.organizationPartyId, direction: "payable"}
        return {
            ar: helper.asUser("finance.ar", () => ({
                customer: helper.call("ironstone.accounting.ReceivableServices.get#BillingQueue", {
                    organizationPartyId: ids.organizationPartyId,
                    direction: "receivable"
                }),
                workerRefusal: helper.refusal("ironstone.accounting.ReceivableServices.get#BillingQueue", parameters)
            })),
            reader: helper.asUser("finance.read", () =>
                helper.call("ironstone.accounting.ReceivableServices.get#BillingQueue", parameters)
            )
        }
    },
    then({ar, reader}) {
        ar.customer.direction == "receivable"
        !ar.customer.billingDirectionOptions.some(option => option.value === "payable")
        ar.workerRefusal.includes("PAYABLE_VIEW")
        reader.direction == "payable"
        reader.billingCanCreate == false
        reader.billingDirectionOptions.some(option => option.value === "payable")
    }
})

feature("a customer statement shows the open balance on its screen and its print", {
    when() {
        return helper.asUser("finance.ar", () => {
            const selection = {customerPartyId: ids.customerPartyId, includeZeroBalance: "Y"}
            const statements = helper.call("mantle.account.CollectionServices.get#Statements", {
                organizationPartyId: ids.organizationPartyId,
                customerPartyIdList: [ids.customerPartyId],
                includeZeroBalance: true
            })
            const balances = Array.from(statements.statementRows || []).map(
                row => "Balance due " + ec.l10n.formatCurrency(row.closingBalance, row.currencyUomId)
            )
            const screen = helper.page("Receivables/Statements", Object.assign({showStatements: "Y"}, selection), "html")
            const print = helper.page("Receivables/StatementPrint", selection, "html")
            return {balances, screen, print}
        })
    },
    then({balances, screen, print}) {
        balances.length > 0
        screen.status == 200
        screen.errors == []
        screen.output.includes("Statement preview")
        screen.output.includes("Print statements")
        print.status == 200
        print.errors == []
        balances.every(caption => screen.output.includes(caption) && print.output.includes(caption))
    }
})

// With the organization requiring approval, AR, who may not approve, sees the draft's Approve disabled with Mantle's reason
// (ACC-UI-045), and no Finalize.
feature("an invoice's header colors its status, links its print and leaves the way back out of its actions", {
    when() {
        const system = action => {
            const wasDisabled = ec.artifactExecution.disableAuthz()
            try {
                return action()
            } finally {
                if (!wasDisabled) ec.artifactExecution.enableAuthz()
            }
        }
        const preference = system(
            () =>
                helper.call("mantle.ledger.LedgerServices.find#PartyAcctgPreference", {
                    organizationPartyId: ids.organizationPartyId
                }).partyAcctgPreference
        )
        const setApproval = value =>
            system(() =>
                helper.call("update#mantle.ledger.config.PartyAcctgPreference", {
                    organizationPartyId: preference.organizationPartyId,
                    invoiceApprovalRequired: value
                })
            )
        setApproval("Y")
        try {
            return helper.asUser("finance.ar", () => {
                const finalized = helper.page("Receivables/InvoiceDetail", {recordId: ids.finalizedInvoiceId}, "qvt")
                const invoice = ec.entity.find("mantle.account.invoice.Invoice").condition("invoiceId", ids.invoiceId).disableAuthz().one()
                const asked = helper.page("Receivables/InvoiceDetail/requestApproval", {
                    invoiceId: ids.invoiceId,
                    lastUpdatedStamp: String(Number(invoice.lastUpdatedStamp))
                })
                return {
                    asked: asked.errors.concat(Array.from(ec.message.messageInfos || []).map(info => info.message)),
                    draft: helper.page("Receivables/InvoiceDetail", {recordId: ids.invoiceId}, "qvt"),
                    finalized,
                    finalizedColored: /m-tonal text-(primary|info|positive)/.test(finalized.output),
                    customer: helper.page("Receivables/Customer360", {customerPartyId: ids.customerPartyId}, "html")
                }
            })
        } finally {
            setApproval(preference.invoiceApprovalRequired ?? null)
        }
    },
    then({draft, asked, finalized, finalizedColored, customer}) {
        draft.errors == []
        finalized.errors == []
        draft.output.includes("m-tonal text-grey-7")
        draft.output.includes("Approve invoice")
        draft.output.includes("A finance approver must approve this invoice")
        !draft.output.includes("Finalize invoice")
        asked.join() == "Invoice " + ids.invoiceId + " sent for approval"
        draft.output.includes("Send for approval") && !finalized.output.includes("Send for approval")
        finalizedColored
        finalized.output.includes("/apps/Accounting/Receivables/InvoicePrint?invoiceId=" + ids.finalizedInvoiceId)
        finalized.output.includes("/fop/apps/Accounting/Receivables/InvoicePrint?invoiceId=" + ids.finalizedInvoiceId)
        !finalized.output.includes("Back to invoices")
        customer.errors == []
        customer.output.includes("Open receivable")
        customer.output.includes("Last payment")
    }
})

// InvoiceDetail's Credit runs ironstone.accounting.ReceivableServices.create#InvoiceCredit with artifact authorization on:
// AR, who edits receivables, makes a credit linked to the issued invoice; a reader makes none. Mantle's
// create#InvoiceCreditMemo is not granted to the finance groups, since its unlinked path has no finance check.
feature("AR credits an issued invoice from its detail with authorization on; a reader is refused", {
    when() {
        const credit = (user, description) =>
            helper.asUser(user, () => {
                const str = ec.screen
                    .makeTest()
                    .rootScreen("component://webroot/screen/webroot.xml")
                    .render(
                        "apps/Accounting/Receivables/InvoiceDetail/financeCreditInvoice",
                        {
                            organizationPartyId: ids.organizationPartyId,
                            invoiceId: ids.finalizedInvoiceId,
                            creditAmount: "1",
                            description,
                            operationKey: "credit-transition-" + ec.user.randomString(20)
                        },
                        "post"
                    )
                const errors = Array.from(str.errorMessages || []).join(" | ")
                ec.message.clearErrors()
                return errors
            })
        const made = description =>
            ec.entity
                .find("mantle.account.invoice.InvoiceAndOrganization").condition("organizationPartyId", ids.organizationPartyId)
                .condition("creditForInvoiceId", ids.finalizedInvoiceId)
                .condition("description", description)
                .disableAuthz()
                .list()
        const arDescription = "Transition credit " + ec.user.randomString(8),
            readerDescription = "Reader credit " + ec.user.randomString(8)
        return {
            arErrors: credit("finance.ar", arDescription),
            readerErrors: credit("finance.read", readerDescription),
            arCredits: made(arDescription),
            readerCredits: made(readerDescription)
        }
    },
    then({arErrors, readerErrors, arCredits, readerCredits}) {
        arErrors == ""
        arCredits.length == 1
        arCredits[0].invoiceTypeEnumId == "InvoiceCreditMemo"
        arCredits[0].financeDirection == "receivable"
        readerErrors != ""
        readerCredits.length == 0
    }
})

// Big-Reviews1 6.11 (Joins' Billing invitations): a customer's contact invited to Retail's Billing app (its published portal), as
// Supplier360 invites a supplier's; in the Accounting organization, which has no portal, the AR clerk passes the permission and
// meets the missing site, and a finance reader, without RECEIVABLE_EDIT, is refused for the permission
feature("a customer's contact is invited to the Billing app; a finance reader is refused for RECEIVABLE_EDIT", {
    when() {
        const invite = "ironstone.accounting.ReceivableServices.invite#BillingContact"
        const retail = {
            organizationPartyId: "ORG_ZIZI_RETAIL",
            customerPartyId: "JoeDist",
            emailAddress: "billing@joesdist.example.com"
        }
        const own = {
            organizationPartyId: ids.organizationPartyId,
            customerPartyId: ids.customerPartyId,
            emailAddress: "ap@acme.example.com"
        }
        return {
            // as Customer360 calls it, under its screen grant: the service checks RECEIVABLE_EDIT and the customer itself
            invited: helper.asUser("john.doe", () => helper.call(invite, retail), false, "ORG_ZIZI_RETAIL"),
            clerk: helper.asUser("finance.ar", () => helper.refusal(invite, own)),
            // a party that is no customer of the organization, with the clerk's own authority
            outside: helper.asUser("finance.ar", () =>
                helper.refusal(invite, Object.assign({}, own, {customerPartyId: "BOSS_CS_CUST_OTHER"}))
            ),
            reader: helper.asUser("finance.read", () => helper.refusal(invite, own))
        }
    },
    then({invited, clerk, outside, reader}) {
        outside.includes("RECORD_UNAVAILABLE")
        invited.invitationUrl.includes("/Invitation?token=")
        clerk.includes("SITE_UNAVAILABLE")
        reader.includes("PERMISSION_DENIED")
    }
})
