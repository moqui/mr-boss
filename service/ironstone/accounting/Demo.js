// The Accounting demo records for BOSS_ACCT_ORG (demo/56Accounting.xml), made once by fixed ID: a draft invoice,
// bill and payment, a draft and a posted journal entry, the payables demo (a supplier on terms, a bill awaiting approval,
// a bill on hold, an approved purchase order), the matching demo (a match policy and two bills against a received order),
// a sale with a return waiting for settlement, the organization's adoption of the posting guard, dimensions, forward
// adjustments, receipt billing for self-billing suppliers only and project cost posting, last month's period with the two
// blockers the close walk resolves, the fixed assets demo (asset classes, a forklift in service, a van to capitalize and a
// printer without a cost) and the budgets demo (an approved and revised budget, its control policies and a purchase order
// commitment). It is
// not a Biziwork organization, so the adoption does not reach Mantle's demo
// flows, which post for ORG_ZIZI_RETAIL (rolled up to ORG_ZIZI_CORP) directly. The Billing and Supplier apps' demo is for
// ORG_ZIZI_RETAIL (portal(), demo/64AccountingPortal.xml), and the accounting setup demo is for BOSS_ACCT_NEWCO (setupDemo(),
// demo/71AccountingSetup.xml).
const policy = ec.resource.script("component://mr-mantle/service/mantle/ledger/AccountingPolicy.js")
const organizationPartyId = "BOSS_ACCT_ORG"

function createOnce(entity, key, values) {
    const fields = Object.assign({}, key, values)
    // a row of the six posting match tables through their one writer, which keeps one row per combination (K2)
    const configStore = ec.resource.script("component://mr-mantle/service/mantle/ledger/LedgerConfigStore.js")
    if (configStore.tableOf(entity)) {
        configStore.create(entity, fields, {keep: true})
        return
    }
    if (policy.one(entity, key)) return
    if (entity === "mantle.account.invoice.Invoice") createInvoice(fields)
    else policy.call("create#" + entity, fields)
}

function createInvoice({draftedByUserId, ...invoice}) {
    policy.call("create#mantle.account.invoice.Invoice", invoice)
    // the demo's drafter is the invoice's creator (its ApprovalContributor), in place of the user loading the demo
    if (draftedByUserId) ec.resource.script("component://mr-mantle/service/mantle/account/InvoiceApprovals.js")
        .setDrafter(invoice.invoiceId, draftedByUserId)
}

function demoBill(invoiceId) {
    const books = ec.resource.script("component://mr-mantle/service/mantle/account/InvoiceOrganizations.js")
    return books.project(policy.one("mantle.account.invoice.Invoice", {invoiceId}), books.side(invoiceId, organizationPartyId, "payable"))
}

function documents(currency) {
    const common = {
        statusId: "InvoiceInProcess",
        currencyUomId: currency,
        invoiceDate: ec.user.nowTimestamp,
        accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
    }
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId: "BOSS_ACCT_INVOICE"},
        Object.assign({invoiceTypeEnumId: "InvoiceSales", fromPartyId: organizationPartyId, toPartyId: "ORG_ACME"}, common, {
            description: "Accounting demo customer invoice"
        })
    )
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId: "BOSS_ACCT_BILL"},
        Object.assign({invoiceTypeEnumId: "InvoiceSales", fromPartyId: "ORG_ACME", toPartyId: organizationPartyId}, common, {
            description: "Accounting demo supplier bill"
        })
    )
    createOnce("mantle.party.PartyRole", {partyId: "ORG_ACME", roleTypeId: "Customer"}, {})
    for (const invoiceId of ["BOSS_ACCT_INVOICE", "BOSS_ACCT_BILL"]) {
        if (policy.one("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: "00001"})) continue
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId,
            invoiceItemSeqId: "00001",
            itemTypeEnumId: "ItemTimeEntry",
            description: "Accounting demo services",
            quantity: "1",
            amount: ec.l10n.roundCurrency(toDecimal("125"), currency)
        })
    }
    createOnce(
        "mantle.account.payment.Payment",
        {paymentId: "BOSS_ACCT_PAYMENT"},
        {
            paymentTypeEnumId: "PtDisbursement",
            paymentInstrumentEnumId: "PiOther",
            statusId: "PmntProposed",
            fromPartyId: organizationPartyId,
            toPartyId: "ORG_ACME",
            amountUomId: currency,
            amount: 125,
            comments: "Accounting demo proposed payment"
        }
    )
}

// An expense account to debit and an asset account to credit, by account code, so the demo is the same on every load.
function entryAccounts() {
    const conditions = ec.entity.conditionFactory
    const postable = conditions.makeCondition(
        [
            conditions.makeCondition("disallowPosting", "is-null", null),
            conditions.makeCondition("disallowPosting", "not-equals", "Y")
        ],
        "or"
    )
    const accounts = Array.from(
        policy
            .find("mantle.ledger.account.GlAccountAndOrganization", {organizationPartyId})
            .condition(postable)
            .orderBy("accountCode,glAccountId")
            .list()
    )
    const code = account => String(account.accountCode || account.glAccountId)
    const expense = accounts.find(account => code(account).startsWith("6"))
    const asset = accounts.find(account => code(account).startsWith("1"))
    if (!expense || !asset) throw new Error("The Accounting demo needs an expense and an asset posting account")
    return [expense.glAccountId, asset.glAccountId]
}

function journalEntries(currency) {
    const [debitAccountId, creditAccountId] = entryAccounts()
    for (const [acctgTransId, description] of [
        ["BOSS_ACCT_ENTRY", "Office expense review"],
        ["BOSS_ACCT_POSTED", "Posted office expense"]
    ]) {
        if (policy.one("mantle.ledger.transaction.AcctgTrans", {acctgTransId})) continue
        policy.call("create#mantle.ledger.transaction.AcctgTrans", {
            acctgTransId,
            organizationPartyId,
            acctgTransTypeEnumId: "AttInternal",
            amountUomId: currency,
            transactionDate: ec.user.nowTimestamp,
            isPosted: "N",
            glFiscalTypeEnumId: "GLFT_ACTUAL",
            description
        })
        for (const [glAccountId, debitCreditFlag] of [
            [debitAccountId, "D"],
            [creditAccountId, "C"]
        ])
            policy.call("mantle.ledger.LedgerServices.create#AcctgTransEntry", {
                acctgTransId,
                glAccountId,
                debitCreditFlag,
                amount: 125
            })
        if (acctgTransId === "BOSS_ACCT_POSTED") {
            const reviewed = policy.call("mantle.ledger.JournalServices.preview#Entry", {acctgTransId})
            policy.call(
                "mantle.ledger.JournalServices.post#Entry",
                Object.assign({}, reviewed, {
                    acctgTransId,
                    operationKey: "BOSS_ACCT_DEMO_POST",
                    changeReason: "Accounting demo posting"
                })
            )
        }
    }
}

// The organization's switches set as finance administration sets them (store#Preferences with the page's revision: the dated ones
// are its AccountingPolicy, R42), when one differs.
function storeSwitches(org, settings, changeReason) {
    const current = policy.call("mantle.ledger.SetupServices.get#Preferences", {organizationPartyId: org})
    if (Object.entries(settings).every(([field, value]) => String(current.settings[field] ?? "") === String(value ?? ""))) return
    policy.call("mantle.ledger.SetupServices.store#Preferences", {
        organizationPartyId: org,
        settings,
        changeReason,
        lastUpdatedStamp: current.settings.lastUpdatedStamp
    })
}
function configuration() {
    policy.call("mantle.ledger.LedgerServices.store#OrganizationSwitches", {
        organizationPartyId,
        settings: {postingGuardEnabled: "Y", requiredLedgerDimensionsEnabled: "Y", forwardIssuanceRepostEnabled: "Y"},
        changeReason: "Accounting demo controls"
    })
    createOnce("mantle.ledger.account.GlAccountOrganization", {organizationPartyId, glAccountId: "258300000"}, {fromDate: 0})
    for (const isPayable of ["Y", "N"])
        createOnce(
            "mantle.ledger.config.PaymentTypeGlAccount",
            {
                organizationPartyId,
                paymentTypeEnumId: "PtInternalTransfer",
                isApplied: "N",
                isPayable
            },
            {glAccountId: "258300000"}
        )
    createOnce(
        "mantle.ledger.account.GlAccountOrganization",
        {organizationPartyId, glAccountId: "BOSS_INVENTORY_REVALUATION"},
        {fromDate: 0}
    )
    const offset = policy.call("mantle.ledger.LedgerServices.get#DefaultGlAccountByType", {
        organizationPartyId,
        glAccountTypeEnumId: "GatInventoryRevaluation"
    })
    if (!offset.glAccountId)
        policy.call("create#mantle.ledger.config.GlAccountTypeDefault", {
            organizationPartyId,
            glAccountTypeEnumId: "GatInventoryRevaluation",
            glAccountId: "BOSS_INVENTORY_REVALUATION"
        })
    for (const paymentGatewayConfigId of ["TEST_APPROVE", "TEST_DECLINE"])
        createOnce(
            "mantle.account.method.PaymentGatewayOrganization",
            {organizationPartyId, paymentGatewayConfigId},
            {fromDate: 0, disabled: "N"}
        )
}

function finalizedReceivable(currency) {
    const invoiceId = "BOSS_ACCT_AR_FINALIZED"
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId},
        {
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceInProcess",
            fromPartyId: organizationPartyId,
            toPartyId: "ORG_ACME",
            invoiceDate: ec.user.nowTimestamp,
            accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
            currencyUomId: currency,
            description: "Customer services invoice",
            draftedByUserId: ec.user.userId
        }
    )
    if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: "00001"}))
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId,
            invoiceItemSeqId: "00001",
            itemTypeEnumId: "ItemTimeEntry",
            quantity: "1",
            amount: ec.l10n.roundCurrency(toDecimal("125"), currency),
            description: "Customer services"
        })
    const invoice = policy.one("mantle.account.invoice.Invoice", {invoiceId})
    if (invoice.statusId === "InvoiceInProcess")
        policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
            invoiceId,
            organizationPartyId,
            action: "finalize",
            lastUpdatedStamp: invoice.lastUpdatedStamp,
            operationKey: "BOSS_ACCT_DEMO_AR_FINAL",
            changeReason: "Accounting demo invoice posting"
        })
}

function storeReceivable(currency) {
    const productStoreId = "BOSS_ACCT_STORE"
    const invoiceId = "BOSS_ACCT_STORE_DRAFT"
    createOnce(
        "mantle.product.store.ProductStore",
        {productStoreId},
        {
            storeName: "Accounting consulting store",
            organizationPartyId
        }
    )
    createOnce(
        "moqui.basic.email.EmailTemplate",
        {emailTemplateId: "BOSS_ACCT_STORE_NOTICE"},
        {
            emailServerId: "BOSS_ACCOUNTING_DEMO",
            fromAddress: "accounting@example.test",
            subject: "Store invoice finalized",
            bodyScreenLocation: "component://framework/screen/ScreenRenderEmail.xml"
        }
    )
    createOnce(
        "mantle.product.store.ProductStoreEmail",
        {productStoreId, emailTypeEnumId: "PsetInvoiceFinalized", fromDate: "1970-01-01T00:00:00Z"},
        {
            emailTemplateId: "BOSS_ACCT_STORE_NOTICE"
        }
    )
    if (
        !policy
            .find("mantle.party.contact.PartyContactMechInfo", {partyId: "ORG_ACME", contactMechPurposeId: "EmailBilling"})
            .conditionDate("fromDate", "thruDate", null)
            .count()
    )
        policy.call("mantle.party.ContactServices.create#EmailAddress", {
            partyId: "ORG_ACME",
            emailAddress: "accounting.customer@example.test",
            contactMechPurposeId: "EmailBilling"
        })
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId},
        {
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceInProcess",
            fromPartyId: organizationPartyId,
            toPartyId: "ORG_ACME",
            invoiceDate: ec.user.nowTimestamp,
            accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
            currencyUomId: currency,
            productStoreId,
            description: "Store customer services",
            draftedByUserId: ec.user.userId
        }
    )
    if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: "00001"}))
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId,
            invoiceItemSeqId: "00001",
            itemTypeEnumId: "ItemTimeEntry",
            quantity: "1",
            amount: ec.l10n.roundCurrency(toDecimal("35"), currency),
            description: "Store consulting"
        })
}

function receivableSupport() {
    const invoiceId = "BOSS_ACCT_AR_FINALIZED"
    const invoiceContentId = "BOSS_ACCT_AR_SUPPORT"
    const contentLocation = "dbresource://mantle/content/invoice/" + invoiceId + "/content_" + invoiceContentId + "/Scope.txt"
    if (policy.one("mantle.record.RecordContent", {recordContentId: invoiceContentId})) return
    ec.resource
        .getLocationReference(contentLocation)
        .putText("Approved customer service scope and terms. Accounting supporting document.")
    policy.call("create#mantle.record.RecordContent", {
        recordContentId: invoiceContentId,
        recordEntityName: "mantle.account.invoice.Invoice",
        recordId: invoiceId,
        contentHash: ec.resource.digest(contentLocation),
        contentLocation,
        contentTypeEnumId: "IctInvoiceDocument",
        contentDate: ec.user.nowTimestamp,
        description: "Approved service scope"
    })
}

// Approved work belongs to the finance organization and needs no Projects launcher grant to bill it.
function approvedWork() {
    const workEffortId = "BOSS_ACCT_PROJECT"
    const timesheetId = "BOSS_ACCT_TIMESHEET"
    // yesterday's hour of work, in the current month: on a month's first day yesterday is in the demo's "Last month"
    // (BOSS_ACCT_CLOSE_PERIOD, periodClose()), whose project cost run the period close screens show with no results
    const monthStart = Number(
        ec.l10n.parseTimestamp(ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM") + "-01 00:00:00", "yyyy-MM-dd HH:mm:ss")
    )
    const fromDate = Math.max(Number(ec.user.nowTimestamp) - 86400000, monthStart)
    const thruDate = fromDate + 3600000
    createOnce(
        "mantle.work.effort.WorkEffort",
        {workEffortId},
        {
            workEffortTypeEnumId: "WetProject",
            ownerPartyId: organizationPartyId,
            workEffortName: "Accounting customer consulting"
        }
    )
    for (const [partyId, roleTypeId] of [
        [organizationPartyId, "Vendor"],
        ["ORG_ACME", "Customer"]
    ])
        createOnce(
            "mantle.work.effort.WorkEffortParty",
            {workEffortId, partyId, roleTypeId, fromDate: "1970-01-01T00:00:00Z"},
            {}
        )
    createOnce(
        "mantle.work.time.Timesheet",
        {timesheetId},
        {
            partyId: "EX_JOHN_DOE",
            statusId: "TmshApproved",
            fromDate,
            thruDate
        }
    )
    createOnce(
        "mantle.work.time.TimeEntry",
        {timeEntryId: "BOSS_ACCT_APPROVED_TIME"},
        {
            timesheetId,
            partyId: "EX_JOHN_DOE",
            vendorPartyId: organizationPartyId,
            clientPartyId: "ORG_ACME",
            workEffortId,
            fromDate,
            thruDate,
            hours: "1",
            clientHourRate: "85",
            vendorHourRate: "40",
            hasModifiedRates: "Y"
        }
    )
}

// Run by data loading (no user) or a system administrator.
// Separate issued settlement examples leave the receivables/Projects fixtures unchanged.
function settlementDocuments(currency) {
    const partyId = "BOSS_ACCT_STL_CUSTOMER"
    createOnce("mantle.party.Party", {partyId}, {partyTypeEnumId: "PtyOrganization"})
    createOnce("mantle.party.Organization", {partyId}, {organizationName: "Settlement customer"})
    createOnce("mantle.party.PartyRole", {partyId, roleTypeId: "Customer"}, {})
    const day = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
    const at = ec.user.nowTimestamp
    const sourceAccount = policy.call("mantle.ledger.InvoiceAutoPostServices.get#InvoiceItemGlAccount", {
        organizationPartyId,
        otherPartyId: partyId,
        itemTypeEnumId: "ItemTimeEntry",
        direction: "O"
    }).glAccountId
    if (!sourceAccount) throw new Error("The settlement demo needs a services revenue account")
    // the linked credit is drafted by the receivables clerk and issued by an approver who did not draft it (SEC-BOS-127)
    const clerkUserId = policy.one("moqui.security.UserAccount", {username: "finance.ar"})?.userId || null
    for (const [invoiceId, amount, description, creditForInvoiceId] of [
        ["BOSS_ACCT_STL_INV100", "100", "Settlement services invoice", null],
        ["BOSS_ACCT_STL_SPLIT100", "100", "Split receipt services invoice", null],
        ["BOSS_ACCT_STL_INV40", "40", "Split receipt second invoice", null],
        ["BOSS_ACCT_STL_ADJUST50", "50", "Settlement adjustment invoice", null],
        ["BOSS_ACCT_STL_CREDIT25", "25", "Available settlement credit", "BOSS_ACCT_STL_INV100"]
    ]) {
        if (policy.one("mantle.account.invoice.Invoice", {invoiceId})) continue
        createInvoice({
            invoiceId,
            invoiceTypeEnumId: creditForInvoiceId ? "InvoiceCreditMemo" : "InvoiceSales",
            fromPartyId: creditForInvoiceId ? partyId : organizationPartyId,
            toPartyId: creditForInvoiceId ? organizationPartyId : partyId,
            creditForInvoiceId,
            draftedByUserId: creditForInvoiceId ? clerkUserId : ec.user.userId,
            statusId: "InvoiceInProcess",
            invoiceDate: at,
            accountingDate: day,
            currencyUomId: currency,
            description
        })
        const addLine = () =>
            policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
                invoiceId,
                quantity: "1",
                amount,
                description,
                itemTypeEnumId: "ItemTimeEntry",
                overrideGlAccountId: sourceAccount
            })
        if (creditForInvoiceId) asClerk("finance.ar", addLine)
        else addLine()
        const invoice = policy.one("mantle.account.invoice.Invoice", {invoiceId})
        policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
            invoiceId,
            organizationPartyId,
            action: creditForInvoiceId ? "approve" : "finalize",
            lastUpdatedStamp: invoice.lastUpdatedStamp,
            operationKey: "demo-final-" + invoiceId
        })
    }
    const [, cashGlAccountId] = entryAccounts()
    createOnce(
        "mantle.account.method.PaymentMethod",
        {paymentMethodId: "BOSS_ACCT_STL_CASH"},
        {
            paymentMethodTypeEnumId: "PmtOther",
            ownerPartyId: organizationPartyId,
            currencyUomId: currency,
            fromDate: "1970-01-01T00:00:00Z",
            description: "Settlement demonstration cash",
            glAccountId: cashGlAccountId
        }
    )
    for (const [paymentId, amount] of [
        ["BOSS_ACCT_STL_RECEIPT60", "60"],
        ["BOSS_ACCT_STL_RECEIPT70", "70"]
    ]) {
        if (policy.one("mantle.account.payment.Payment", {paymentId})) continue
        policy.call("create#mantle.account.payment.Payment", {
            paymentId,
            fromPartyId: partyId,
            toPartyId: organizationPartyId,
            paymentTypeEnumId: "PtInvoicePayment",
            paymentInstrumentEnumId: "PiCash",
            toPaymentMethodId: "BOSS_ACCT_STL_CASH",
            amount,
            amountUomId: currency,
            statusId: "PmntPromised",
            effectiveDate: at,
            comments: "Available settlement receipt " + amount
        })
        policy.call("update#mantle.account.payment.Payment", {paymentId, statusId: "PmntDelivered"})
        const posted = policy
            .find("mantle.ledger.transaction.AcctgTrans", {paymentId, organizationPartyId, isPosted: "Y"})
            .count()
        if (!posted) throw new Error("The settlement receipt " + paymentId + " did not post")
    }
}

function paymentDocuments(currency) {
    const partyId = "BOSS_ACCT_PAY_CUSTOMER",
        methodId = "BOSS_ACCT_PAY_CASH",
        bankMethodId = "BOSS_ACCT_PAY_BANK",
        native = "mantle.account.PaymentServices.",
        day = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
        at = ec.user.nowTimestamp
    createOnce("mantle.party.Party", {partyId}, {partyTypeEnumId: "PtyOrganization"})
    createOnce("mantle.party.Organization", {partyId}, {organizationName: "Payment customer"})
    createOnce("mantle.party.PartyRole", {partyId, roleTypeId: "Customer"}, {})
    const [, glAccountId] = entryAccounts()
    createOnce(
        "mantle.account.method.PaymentMethod",
        {paymentMethodId: methodId},
        {
            paymentMethodTypeEnumId: "PmtOther",
            ownerPartyId: organizationPartyId,
            currencyUomId: currency,
            fromDate: "1970-01-01T00:00:00Z",
            description: "Accounting payment cash",
            glAccountId
        }
    )
    createOnce(
        "mantle.account.method.PaymentMethod",
        {paymentMethodId: bankMethodId},
        {
            paymentMethodTypeEnumId: "PmtBankAccount",
            ownerPartyId: organizationPartyId,
            currencyUomId: currency,
            fromDate: "1970-01-01T00:00:00Z",
            description: "Accounting demonstration bank",
            glAccountId
        }
    )
    createOnce(
        "mantle.account.method.BankAccount",
        {paymentMethodId: bankMethodId},
        {
            bankName: "Demonstration bank",
            typeEnumId: "BatChecking",
            routingNumber: "000000000",
            accountNumber: "000123456789",
            lastCheckNumber: 100
        }
    )
    const key = (action, id) => "demo-pay-" + action + "-" + policy.hash(id).slice(0, 20)
    for (const [paymentId, amount, deliver, outgoing, validate, cashOnly] of [
        ["BOSS_ACCT_PAY_DRAFT", "35", false],
        ["BOSS_ACCT_PAY_VALIDATED", "40", false, false, true],
        ["BOSS_ACCT_PAY_EVIDENCE_DRAFT", "45", false],
        ["BOSS_ACCT_PAY_DELIVERED", "55", true],
        ["BOSS_ACCT_PAY_APPLIED", "65", true],
        ["BOSS_ACCT_PAY_CHECK", "75", true, true],
        ["BOSS_ACCT_REFUND_RECEIPT", "100", true],
        ["BOSS_ACCT_REFUND_SUPPLIER", "90", true, true, false, true],
        ["BOSS_ACCT_REFUND_DRAFT", "20", false, true, false, true]
    ]) {
        const selectedMethodId = outgoing && !cashOnly ? bankMethodId : methodId,
            instrument = outgoing && !cashOnly ? "PiCompanyCheck" : "PiCash"
        // Fixed fixture IDs start as ordinary drafts, then store#PaymentDraft adopts them with their methods.
        createOnce(
            "mantle.account.payment.Payment",
            {paymentId},
            {
                paymentTypeEnumId: "PtInvoicePayment",
                paymentInstrumentEnumId: instrument,
                statusId: "PmntProposed",
                fromPartyId: outgoing ? organizationPartyId : partyId,
                toPartyId: outgoing ? partyId : organizationPartyId,
                paymentMethodId: outgoing ? selectedMethodId : null,
                toPaymentMethodId: outgoing ? null : selectedMethodId,
                amount,
                amountUomId: currency,
                effectiveDate: at,
                comments: "Payment customer receipt"
            }
        )
        let detail = policy.call(native + "get#PaymentFinanceDetail", {organizationPartyId, paymentId})
        const row = policy.one("mantle.account.payment.Payment", {paymentId})
        // A draft is adopted once store#PaymentDraft has given it its reference.
        if (row.paymentRefNum !== paymentId) {
            const method = policy
                .call(native + "find#PaymentMethods", {
                    organizationPartyId,
                    methodRole: "organization",
                    currencyUomId: currency,
                    effectiveDate: at,
                    selectedPaymentMethodIdList: [selectedMethodId],
                    pageSize: 1
                })
                .selectedRows.find(row => row.paymentMethodId === selectedMethodId)
            if (!method) throw new Error("The payment demo cash method is unavailable")
            policy.call(native + "store#PaymentDraft", {
                organizationPartyId,
                paymentId,
                sourceVersion: detail.sourceVersion,
                cashDirection: outgoing ? "outgoing" : "incoming",
                partyId,
                amount,
                currencyUomId: currency,
                effectiveDate: day,
                paymentInstrumentEnumId: instrument,
                organizationPaymentMethodId: selectedMethodId,
                organizationMethodVersion: method.version,
                referenceNumber: paymentId,
                comments: "Payment customer receipt",
                operationKey: key("adopt", paymentId)
            })
            detail = policy.call(native + "get#PaymentFinanceDetail", {organizationPartyId, paymentId})
        }
        if (
            (deliver || validate) &&
            ["PmntProposed", "PmntPromised"].includes(detail.payment.statusId) &&
            (deliver || detail.payment.statusId === "PmntProposed")
        ) {
            const preview = policy.call(native + "preview#PaymentState", {
                organizationPartyId,
                paymentId,
                sourceVersion: detail.sourceVersion,
                action: deliver ? "deliver" : "validate",
                referenceNumber: paymentId,
                reason: "Demonstration payment verified",
                settlementDate: day
            })
            policy.call(native + "change#PaymentState", {
                previewId: preview.previewId,
                inputHash: preview.inputHash,
                operationKey: key(deliver ? "deliver" : "validate", paymentId)
            })
        }
    }
    const evidenceId = "BOSS_ACCT_PAY_EVIDENCE",
        evidencePaymentId = "BOSS_ACCT_PAY_EVIDENCE_DRAFT",
        location = "dbresource://mantle/content/payment/" + evidencePaymentId + "/content_" + evidenceId + "/Receipt.txt"
    if (!policy.one("mantle.record.RecordContent", {recordContentId: evidenceId})) {
        ec.resource.getLocationReference(location).putText("Payment customer receipt: demonstration supporting evidence.\n")
        createOnce(
            "mantle.record.RecordContent",
            {recordContentId: evidenceId},
            {
                recordEntityName: "mantle.account.payment.Payment",
                recordId: evidencePaymentId,
                contentHash: ec.resource.digest(location, "sha256"),
                contentLocation: location,
                contentDate: at,
                userId: ec.user.userId,
                description: "Receipt identity and amount"
            }
        )
    }
    const invoiceId = "BOSS_ACCT_PAY_INVOICE",
        paymentId = "BOSS_ACCT_PAY_APPLIED"
    if (!policy.one("mantle.account.invoice.Invoice", {invoiceId})) {
        createInvoice({
            invoiceId,
            invoiceTypeEnumId: "InvoiceSales",
            fromPartyId: organizationPartyId,
            toPartyId: partyId,
            draftedByUserId: ec.user.userId,
            statusId: "InvoiceInProcess",
            invoiceDate: at,
            accountingDate: day,
            currencyUomId: currency,
            description: "Payment application example"
        })
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId,
            quantity: "1",
            amount: "100",
            itemTypeEnumId: "ItemTimeEntry",
            description: "Payment application example"
        })
        policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
            invoiceId,
            organizationPartyId,
            action: "finalize",
            lastUpdatedStamp: policy.one("mantle.account.invoice.Invoice", {invoiceId}).lastUpdatedStamp,
            operationKey: key("invoice", invoiceId)
        })
    }
    if (!policy.find("mantle.account.payment.PaymentApplication", {paymentId, invoiceId}).count()) {
        const sourceKey = "payment:" + paymentId,
            targetKey = "invoice:" + invoiceId,
            open = policy.call(native + "find#OpenItems", {
                organizationPartyId,
                partyId,
                direction: "receivable",
                currencyUomId: currency,
                selectedKeyList: [sourceKey, targetKey],
                pageSize: 1
            }),
            versions = Object.fromEntries(Array.from(open.selectedRows || []).map(row => [row.sourceKey, row.version]))
        const preview = policy.call(native + "preview#Settlement", {
            organizationPartyId,
            partyId,
            direction: "receivable",
            currencyUomId: currency,
            effectiveDate: day,
            allocations: [{sourceKey, targetKey, amount: "25"}],
            adjustments: [],
            sourceVersions: versions
        })
        policy.call(native + "apply#Settlement", {
            previewId: preview.previewId,
            inputHash: preview.inputHash,
            operationKey: key("apply", paymentId)
        })
    }
}

function gatewaySetup(currency) {
    const partyId = "BOSS_ACCT_PAY_CUSTOMER",
        gatewayId = "BOSS_ACCT_GW_TEST",
        orgMethodId = "BOSS_ACCT_GW_BANK",
        customerMethodId = "BOSS_ACCT_GW_CUSTOMER_BANK",
        [, glAccountId] = entryAccounts()
    // Mantle's test gateway services, which always approve and answer lookups
    const testServices = "mantle.account.PaymentTestServices."
    createOnce(
        "mantle.account.method.PaymentGatewayConfig",
        {paymentGatewayConfigId: gatewayId},
        {
            description: "Demonstration test gateway",
            paymentGatewayTypeEnumId: "PgtTest",
            authorizeServiceName: testServices + "alwaysApprove#PaymentAuthorization",
            captureServiceName: testServices + "alwaysApprove#PaymentCapture",
            releaseServiceName: testServices + "alwaysApprove#PaymentRelease",
            refundServiceName: testServices + "alwaysApprove#PaymentRefund",
            detailsServiceName: testServices + "alwaysApprove#PaymentDetails"
        }
    )
    createOnce(
        "mantle.account.method.PaymentGatewayOrganization",
        {organizationPartyId, paymentGatewayConfigId: gatewayId},
        {
            fromDate: "1970-01-01T00:00:00Z",
            disabled: "N"
        }
    )
    for (const [paymentMethodId, ownerPartyId, accountNumber] of [
        [orgMethodId, organizationPartyId, "000123456781"],
        [customerMethodId, partyId, "000123456782"]
    ]) {
        createOnce(
            "mantle.account.method.PaymentMethod",
            {paymentMethodId},
            {
                ownerPartyId,
                paymentMethodTypeEnumId: "PmtBankAccount",
                currencyUomId: currency,
                fromDate: "1970-01-01T00:00:00Z",
                glAccountId,
                description:
                    ownerPartyId === organizationPartyId ? "Demonstration gateway bank" : "Demonstration gateway customer bank",
                paymentGatewayConfigId: ownerPartyId === partyId ? gatewayId : null
            }
        )
        createOnce(
            "mantle.account.method.BankAccount",
            {paymentMethodId},
            {
                bankName: "Demonstration gateway bank",
                typeEnumId: "BatChecking",
                routingNumber: "000000000",
                accountNumber
            }
        )
    }
    return {complete: true}
}

function gatewayDrafts(currency) {
    policy.probe("ironstone.accounting.DemoServices.load#AccountingGatewaySetup", {})
    const errors = []
    for (const suffix of ["DRAFT", "AUTHORIZED", "PARTIAL", "PENDING", "UNCERTAIN", "RECOVER"]) {
        const paymentId = "BOSS_ACCT_GW_" + suffix
        try {
            policy.probe("ironstone.accounting.DemoServices.load#AccountingGatewayDraft", {paymentId, currencyUomId: currency})
        } catch (error) {
            ec.logger.error("Accounting gateway demonstration " + paymentId + ": " + error.message)
            errors.push({paymentId, message: error.message})
        }
    }
    return {complete: errors.length === 0, errors}
}

function gatewayDraft(parameters) {
    const paymentId = parameters.paymentId,
        currency = parameters.currencyUomId,
        native = "mantle.account.PaymentServices.",
        partyId = "BOSS_ACCT_PAY_CUSTOMER",
        orgMethodId = "BOSS_ACCT_GW_BANK",
        customerMethodId = "BOSS_ACCT_GW_CUSTOMER_BANK",
        day = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
        at = ec.user.nowTimestamp
    if (
        !["DRAFT", "AUTHORIZED", "PARTIAL", "PENDING", "UNCERTAIN", "RECOVER"].some(
            suffix => paymentId === "BOSS_ACCT_GW_" + suffix
        )
    )
        throw new Error("Unknown gateway demonstration record")
    // A fixed-ID clean manual draft is explicitly adopted through the same native service as the editor.
    // Provider calls occur only after load commits, from normal user actions or server test fixtures.
    createOnce(
        "mantle.account.payment.Payment",
        {paymentId},
        {
            fromPartyId: partyId,
            toPartyId: organizationPartyId,
            paymentTypeEnumId: "PtInvoicePayment",
            paymentInstrumentEnumId: "PiCash",
            amount: "60",
            amountUomId: currency,
            statusId: "PmntProposed",
            effectiveDate: at,
            toPaymentMethodId: orgMethodId,
            comments: "Demonstration provider instruction"
        }
    )
    // Adopted once store#PaymentDraft has given the draft its reference.
    if (policy.one("mantle.account.payment.Payment", {paymentId}).paymentRefNum === paymentId) return {complete: true}
    const versions = {}
    for (const [role, id] of [
        ["organization", orgMethodId],
        ["counterparty", customerMethodId]
    ]) {
        const result = policy.call(native + "find#PaymentMethods", {
                organizationPartyId,
                partyId,
                cashDirection: "incoming",
                currencyUomId: currency,
                effectiveDate: at,
                methodRole: role,
                selectedPaymentMethodIdList: [id],
                pageSize: 1
            }),
            method = Array.from(result.selectedRows || []).find(row => row.paymentMethodId === id)
        if (!method) throw new Error("The demonstration gateway method is unavailable: " + id)
        versions[role + "MethodVersion"] = method.version
    }
    const detail = policy.call(native + "get#PaymentFinanceDetail", {organizationPartyId, paymentId})
    policy.call(
        native + "store#PaymentDraft",
        Object.assign({}, versions, {
            organizationPartyId,
            paymentId,
            sourceVersion: detail.sourceVersion,
            cashDirection: "incoming",
            partyId,
            amount: "60",
            currencyUomId: currency,
            effectiveDate: at,
            paymentInstrumentEnumId: "PiAch",
            organizationPaymentMethodId: orgMethodId,
            counterpartyPaymentMethodId: customerMethodId,
            referenceNumber: paymentId,
            comments: "Demonstration provider instruction",
            operationKey: "demo-gw-draft-" + policy.hash(paymentId).slice(0, 20)
        })
    )
    return {complete: true}
}

// The payables demo: a supplier on 30-day terms, a bill it sent that awaits approval, a bill on hold, and an approved
// purchase order the payables walk bills from its order.
const supplierPartyId = "BOSS_ACCT_SUPPLIER"
// A clerk's part of a demo document another user approves: done as the clerk where the demo's users are loaded.
function asClerk(username, operation) {
    return policy.one("moqui.security.UserAccount", {username}) ? asDemoUser(username, operation) : operation()
}
function supplierBill(currency, invoiceId, referenceNumber, amount) {
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId},
        {
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceIncoming",
            fromPartyId: supplierPartyId,
            toPartyId: organizationPartyId,
            invoiceDate: ec.user.nowTimestamp,
            accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
            currencyUomId: currency,
            referenceNumber,
            description: "Supplies " + referenceNumber,
            draftedByUserId: "BOSS_ACCT_AP"
        }
    )
    if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: "00001"}))
        asClerk("finance.ap", () =>
            policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
                invoiceId,
                invoiceItemSeqId: "00001",
                itemTypeEnumId: "ItemExpense",
                quantity: "1",
                amount: ec.l10n.roundCurrency(toDecimal(amount), currency),
                description: "Office supplies"
            })
        )
    return demoBill(invoiceId)
}
function payables(currency) {
    // receipts bill themselves only for self-billing suppliers, set as finance administration sets it
    if (policy.one("mantle.ledger.config.PartyAcctgPreference", {organizationPartyId}))
        storeSwitches(organizationPartyId, {receiptInvoiceSelfBilledOnly: "Y"}, "Accounting demo: self-billing receipts only")
    createOnce("mantle.party.Party", {partyId: supplierPartyId}, {partyTypeEnumId: "PtyOrganization"})
    createOnce("mantle.party.Organization", {partyId: supplierPartyId}, {organizationName: "Accounting Demo Supplier"})
    createOnce("mantle.party.PartyRole", {partyId: supplierPartyId, roleTypeId: "Supplier"}, {})
    if (!policy.rows("mantle.party.supplier.SupplierProfile", {organizationPartyId, supplierPartyId}).length)
        policy.call("mantle.party.SupplierServices.store#SupplierProfile", {
            organizationPartyId,
            supplierPartyId,
            settlementTermId: "BOSS_ACCT_NET30",
            isSelfBilling: "N",
            fromDate: new Date(Number(ec.user.nowTimestamp) - 86400000),
            changeReason: "Agreed on onboarding"
        })
    const review = supplierBill(currency, "BOSS_ACCT_BILL_REVIEW", "SUPP-1001", "240")
    if (review.statusId === "InvoiceIncoming")
        policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
            invoiceId: review.invoiceId,
            organizationPartyId,
            action: "receive",
            lastUpdatedStamp: review.lastUpdatedStamp,
            changeReason: "Sent for approval"
        })
    supplierBill(currency, "BOSS_ACCT_BILL_HELD", "SUPP-1002", "90")
    if (!policy.rows("mantle.account.invoice.InvoiceHold", {invoiceId: "BOSS_ACCT_BILL_HELD"}).length)
        policy.call("mantle.account.InvoiceServices.hold#Invoice", {
            invoiceId: "BOSS_ACCT_BILL_HELD",
            organizationPartyId,
            holdReasonEnumId: "IhrSupplierDispute",
            holdComment: "Quantity short against the delivery note"
        })
    const orderId = "BOSS_ACCT_PO"
    createOnce(
        "mantle.order.OrderHeader",
        {orderId},
        {statusId: "OrderOpen", currencyUomId: currency, entryDate: ec.user.nowTimestamp}
    )
    createOnce(
        "mantle.order.OrderPart",
        {orderId, orderPartSeqId: "01"},
        {customerPartyId: organizationPartyId, vendorPartyId: supplierPartyId, statusId: "OrderOpen"}
    )
    if (!policy.rows("mantle.order.OrderItem", {orderId}).length) {
        policy.call("mantle.order.OrderServices.add#OrderProductQuantity", {
            orderId,
            orderPartSeqId: "01",
            productId: "BOSS_ACCT_SUPPLY",
            quantity: 5,
            unitAmount: 12,
            itemTypeEnumId: "ItemInventory"
        })
        policy.call("mantle.order.OrderServices.place#Order", {orderId})
        policy.call("mantle.order.OrderServices.approve#Order", {orderId})
    }
    deliveredReceipt(currency)
}
// A purchase order received into the demo warehouse, four accepted and one rejected, and delivered: with receipts billed
// for self-billing suppliers only, it waits for its bill (ShipmentDetail's Bill accepted receipts).
function deliveredReceipt(currency) {
    const orderId = "BOSS_ACCT_PO_RECEIVED"
    const facilityId = "BOSS_ACCT_WH"
    createOnce(
        "mantle.facility.Facility",
        {facilityId},
        {facilityTypeEnumId: "FcTpWarehouse", ownerPartyId: organizationPartyId, facilityName: "Accounting demo warehouse"}
    )
    createOnce(
        "mantle.order.OrderHeader",
        {orderId},
        {statusId: "OrderOpen", currencyUomId: currency, entryDate: ec.user.nowTimestamp}
    )
    createOnce(
        "mantle.order.OrderPart",
        {orderId, orderPartSeqId: "01"},
        {customerPartyId: organizationPartyId, vendorPartyId: supplierPartyId, statusId: "OrderOpen", facilityId}
    )
    if (policy.rows("mantle.order.OrderItem", {orderId}).length) return
    policy.call("mantle.order.OrderServices.add#OrderProductQuantity", {
        orderId,
        orderPartSeqId: "01",
        productId: "BOSS_ACCT_SUPPLY",
        quantity: 5,
        unitAmount: 12,
        itemTypeEnumId: "ItemInventory"
    })
    policy.call("mantle.order.OrderServices.place#Order", {orderId})
    policy.call("mantle.order.OrderServices.approve#Order", {orderId})
    const shipment = policy.call("mantle.shipment.ShipmentServices.create#OrderPartShipment", {
        orderId,
        orderPartSeqId: "01",
        destinationFacilityId: facilityId
    })
    policy.call("mantle.shipment.ShipmentServices.ship#Shipment", {shipmentId: shipment.shipmentId})
    policy.call("mantle.shipment.ShipmentServices.receive#ShipmentProduct", {
        shipmentId: shipment.shipmentId,
        productId: "BOSS_ACCT_SUPPLY",
        quantityAccepted: 4,
        quantityRejected: 1,
        facilityId
    })
    policy.call("mantle.shipment.ShipmentServices.deliver#Shipment", {shipmentId: shipment.shipmentId})
}
// Banking: an operating bank account with three receipts into it (two for a deposit slip, one its bank line matches),
// two open bank lines (the receipt and a bank fee) and a rule that suggests the payment customer's receipts.
function banking(currency) {
    const bankId = "BOSS_ACCT_BANK",
        partyId = "BOSS_ACCT_PAY_CUSTOMER",
        at = ec.user.nowTimestamp
    const [, glAccountId] = entryAccounts()
    createOnce(
        "mantle.account.method.PaymentMethod",
        {paymentMethodId: bankId},
        {
            paymentMethodTypeEnumId: "PmtBankAccount",
            ownerPartyId: organizationPartyId,
            currencyUomId: currency,
            fromDate: "1970-01-01T00:00:00Z",
            description: "Operating account",
            glAccountId
        }
    )
    createOnce(
        "mantle.account.method.BankAccount",
        {paymentMethodId: bankId},
        {
            bankName: "Demonstration bank",
            typeEnumId: "BatChecking",
            routingNumber: "021000021",
            accountNumber: "000987654321"
        }
    )
    for (const [paymentId, amount, reference] of [
        ["BOSS_ACCT_BANK_RCPT1", "120", "CHK-501"],
        ["BOSS_ACCT_BANK_RCPT2", "80", "CHK-502"],
        ["BOSS_ACCT_BANK_RCPT3", "250", "WIRE-77"]
    ]) {
        if (policy.one("mantle.account.payment.Payment", {paymentId})) continue
        policy.call("create#mantle.account.payment.Payment", {
            paymentId,
            fromPartyId: partyId,
            toPartyId: organizationPartyId,
            paymentTypeEnumId: "PtInvoicePayment",
            paymentInstrumentEnumId: "PiPersonalCheck",
            toPaymentMethodId: bankId,
            paymentRefNum: reference,
            amount,
            amountUomId: currency,
            statusId: "PmntPromised",
            effectiveDate: at,
            comments: "Banking demonstration receipt " + reference
        })
        policy.call("update#mantle.account.payment.Payment", {paymentId, statusId: "PmntDelivered"})
    }
    for (const [fitId, amount, transName, transType] of [
        ["BOSS-DEMO-WIRE", "250", "PAYMENT CUSTOMER WIRE", "PMTT_CREDIT"],
        ["BOSS-DEMO-FEE", "-15", "MONTHLY SERVICE FEE", "PMTT_SRVCHG"]
    ])
        createOnce(
            "mantle.account.method.PaymentMethodTrans",
            {paymentMethodId: bankId, fitId},
            {postedDate: at, transAmount: amount, transName, transType, transCode: transType}
        )
    // stored-value accounts post to their type's liability and their reason's clearing account (FinancialAccountTypeGlAccount,
    // FinancialAccountReasonGlAccount), which the posting guard needs assigned to the organization
    for (const glAccountId of ["251100000", "251200000", "251500000", "258100000", "258200000"])
        if (policy.one("mantle.ledger.account.GlAccount", {glAccountId}))
            createOnce("mantle.ledger.account.GlAccountOrganization", {organizationPartyId, glAccountId}, {fromDate: 0})
    createOnce(
        "mantle.account.method.BankMatchRule",
        {bankMatchRuleId: "BOSS_ACCT_RULE_CUSTOMER"},
        {
            organizationPartyId,
            description: "Payment customer receipts",
            sequenceNum: 10,
            matchText: "payment customer",
            directionEnumId: "BmdIncoming",
            partyId,
            autoApply: "N",
            fromDate: at
        }
    )
}

// Period close (P11): last month's fiscal period with an invoice still in draft and a bank account whose line no finished
// statement cleared, the two blockers the close walk resolves; and project cost posting turned on as finance
// administration turns it on.
// Base-currency posting (P20): the organization's rate provider is the European Central Bank, so Currencies offers Fetch
// rates; nothing is fetched while loading.
function rateProvider() {
    if (
        policy.one("mantle.ledger.config.PartyAcctgPreference", {organizationPartyId}) &&
        !policy.accountingPolicy(organizationPartyId).rateProviderServiceName
    )
        storeSwitches(
            organizationPartyId,
            {rateProviderServiceName: "mantle.ledger.CurrencyServices.get#EcbRates"},
            "Accounting demo: exchange rate provider"
        )
}
function periodClose(currency) {
    if (policy.one("mantle.ledger.config.PartyAcctgPreference", {organizationPartyId}))
        storeSwitches(organizationPartyId, {projectCostPostingEnabled: "Y"}, "Accounting demo: project cost posting")
    const [year, month] = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd").split("-").map(Number)
    const day = date =>
        [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, "0"), String(date.getUTCDate()).padStart(2, "0")].join(
            "-"
        )
    const fromDay = day(new Date(Date.UTC(year, month - 2, 1))),
        thruDay = day(new Date(Date.UTC(year, month - 1, 0)))
    const mid = ec.l10n.parseTimestamp(fromDay.slice(0, 8) + "15 12:00:00", "yyyy-MM-dd HH:mm:ss")
    const overlapping = policy
        .rows("mantle.party.time.TimePeriod", {partyId: organizationPartyId, timePeriodTypeId: "FiscalMonth"})
        .filter(row => policy.calendarDateText(row.fromDate) <= thruDay && policy.calendarDateText(row.thruDate) >= fromDay)
    if (!overlapping.length)
        createOnce(
            "mantle.party.time.TimePeriod",
            {timePeriodId: "BOSS_ACCT_CLOSE_PERIOD"},
            {
                partyId: organizationPartyId,
                timePeriodTypeId: "FiscalMonth",
                periodName: "Last month",
                fromDate: fromDay,
                thruDate: thruDay,
                isClosed: "N"
            }
        )
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId: "BOSS_ACCT_CLOSE_INVOICE"},
        {
            invoiceTypeEnumId: "InvoiceSales",
            fromPartyId: organizationPartyId,
            toPartyId: "ORG_ACME",
            statusId: "InvoiceInProcess",
            currencyUomId: currency,
            invoiceDate: mid,
            accountingDate: fromDay.slice(0, 8) + "15",
            description: "Last month's services, not yet finalized"
        }
    )
    if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId: "BOSS_ACCT_CLOSE_INVOICE", invoiceItemSeqId: "00001"}))
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId: "BOSS_ACCT_CLOSE_INVOICE",
            invoiceItemSeqId: "00001",
            itemTypeEnumId: "ItemTimeEntry",
            description: "Accounting demo services",
            quantity: "1",
            amount: ec.l10n.roundCurrency(toDecimal("125"), currency)
        })
    const [, glAccountId] = entryAccounts()
    createOnce(
        "mantle.account.method.PaymentMethod",
        {paymentMethodId: "BOSS_ACCT_CLOSE_BANK"},
        {
            paymentMethodTypeEnumId: "PmtBankAccount",
            ownerPartyId: organizationPartyId,
            currencyUomId: currency,
            fromDate: "1970-01-01T00:00:00Z",
            description: "Payroll account",
            glAccountId
        }
    )
    createOnce(
        "mantle.account.method.BankAccount",
        {paymentMethodId: "BOSS_ACCT_CLOSE_BANK"},
        {bankName: "Demonstration bank", typeEnumId: "BatChecking", routingNumber: "021000021", accountNumber: "000555777999"}
    )
    createOnce(
        "mantle.account.method.PaymentMethodTrans",
        {paymentMethodId: "BOSS_ACCT_CLOSE_BANK", fitId: "BOSS-CLOSE-FEE"},
        {postedDate: mid, transAmount: "-12", transName: "ACCOUNT FEE", transType: "PMTT_SRVCHG", transCode: "PMTT_SRVCHG"}
    )
}

// Fixed assets (P12): the organization's Trucks and Forklifts classes, a forklift in service since the first of this month,
// a delivery van recorded with its cost and not yet capitalized (the fixed assets walk capitalizes it from its class), and a
// label printer with a depreciation method but no cost, which a depreciation run names as failing.
function fixedAssets() {
    const books = "mantle.ledger.AssetBookServices."
    for (const [classEnumId, description, usefulLifeYears, salvagePercent] of [
        ["AsClsTruck", "Trucks", 5, "10"],
        ["AsClsForklift", "Forklifts", 8, "5"]
    ])
        if (!policy.rows("mantle.product.asset.FixedAssetClass", {organizationPartyId, classEnumId}).length)
            policy.call(books + "store#Class", {
                organizationPartyId,
                classEnumId,
                assetTypeEnumId: "AstTpEquipment",
                description,
                usefulLifeYears,
                salvagePercent,
                depreciationTypeEnumId: "DtpStraightLine",
                fromDate: "2020-01-01 00:00:00",
                changeReason: "Accounting demo asset classes"
            })
    for (const [assetId, assetName, classEnumId, values] of [
        ["BOSS_ACCT_FA_FORKLIFT", "Warehouse forklift", "AsClsForklift", {serialNumber: "FL-2026-0042"}],
        ["BOSS_ACCT_FA_VAN", "Delivery van", "AsClsTruck", {acquireCost: "36000", serialNumber: "VAN-7781"}],
        ["BOSS_ACCT_FA_PRINTER", "Label printer", null, {depreciationTypeEnumId: "DtpStraightLine"}]
    ])
        createOnce(
            "mantle.product.asset.Asset",
            {assetId},
            Object.assign(
                {
                    assetTypeEnumId: "AstTpEquipment",
                    classEnumId,
                    ownerPartyId: organizationPartyId,
                    statusId: "AstInUse",
                    assetName,
                    facilityId: "BOSS_ACCT_WH"
                },
                values
            )
        )
    const firstOfMonth = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd").slice(0, 8) + "01"
    policy.call(books + "capitalize#Asset", {
        assetId: "BOSS_ACCT_FA_FORKLIFT",
        classEnumId: "AsClsForklift",
        inServiceDate: firstOfMonth,
        acquireCost: "24000",
        changeReason: "Accounting demo forklift",
        operationKey: "boss-demo-fa-forklift"
    })
}

// The tax demo: Utah sales tax at 6.1% collected under the organization's registration and posted to Sales Tax
// Collected, the local gateway for its invoices without a store, a customer in Utah with a finalized product invoice
// taxed by that gateway, and two IRS-registered suppliers paid this year, one without a taxpayer number, for the 1099
// run. It runs before the gateway demo starts (AccountingDemo.secas.xml), which waits for this transaction.
function taxSetup() {
    const taxAuthorityId = "BOSS_ACCT_UT"
    createOnce("mantle.party.Party", {partyId: "BOSS_ACCT_UT_TAX"}, {partyTypeEnumId: "PtyOrganization"})
    createOnce("mantle.party.Organization", {partyId: "BOSS_ACCT_UT_TAX"}, {organizationName: "Utah State Tax Commission"})
    createOnce(
        "mantle.other.tax.TaxAuthority",
        {taxAuthorityId},
        {
            description: "Utah sales tax",
            taxAuthorityTypeEnumId: "TatState",
            taxAuthGeoId: "USA_UT",
            taxAuthPartyId: "BOSS_ACCT_UT_TAX"
        }
    )
    if (!policy.rows("mantle.other.tax.TaxAuthorityParty", {partyId: organizationPartyId, taxAuthorityId}).length)
        policy.call("create#mantle.other.tax.TaxAuthorityParty", {
            partyId: organizationPartyId,
            taxAuthorityId,
            fromDate: "1970-01-01T00:00:00Z",
            isNexus: "Y",
            partyTaxId: "12345678-002-STC"
        })
    createOnce("mantle.ledger.config.TaxAuthorityGlAccount", {taxAuthorityId, organizationPartyId}, {glAccountId: "224000000"})
    createOnce(
        "mantle.other.tax.TaxAuthorityRate",
        {taxAuthorityRateId: "BOSS_ACCT_UT_2020"},
        {
            taxAuthorityId,
            rateTypeEnumId: "TarSalesTax",
            organizationPartyId,
            taxPercentage: "6.1",
            taxShipping: "Y",
            fromDate: "2020-01-01T00:00:00Z",
            description: "Utah combined sales tax"
        }
    )
    storeSwitches(organizationPartyId, {taxGatewayConfigId: "LOCAL"}, "Accounting demo sales tax")
}
function taxDocuments(currency) {
    taxSetup()
    const customerPartyId = "BOSS_ACCT_TAX_CUSTOMER"
    createOnce("mantle.party.Party", {partyId: customerPartyId}, {partyTypeEnumId: "PtyOrganization"})
    createOnce("mantle.party.Organization", {partyId: customerPartyId}, {organizationName: "Wasatch Outfitters"})
    createOnce("mantle.party.PartyRole", {partyId: customerPartyId, roleTypeId: "Customer"}, {})
    if (!policy.rows("mantle.party.contact.PartyContactMech", {partyId: customerPartyId}).length)
        policy.call("mantle.party.ContactServices.store#PartyContactInfo", {
            partyId: customerPartyId,
            postalContactMechPurposeId: "PostalShippingDest",
            address1: "200 Canyon Rd",
            city: "Provo",
            stateProvinceGeoId: "USA_UT",
            postalCode: "84601",
            countryGeoId: "USA"
        })
    const invoiceId = "BOSS_ACCT_TAXED"
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId},
        {
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceInProcess",
            fromPartyId: organizationPartyId,
            toPartyId: customerPartyId,
            invoiceDate: ec.user.nowTimestamp,
            accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
            currencyUomId: currency,
            description: "Taxed equipment sale",
            draftedByUserId: ec.user.userId
        }
    )
    if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: "00001"}))
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId,
            invoiceItemSeqId: "00001",
            itemTypeEnumId: "ItemProduct",
            quantity: "2",
            amount: ec.l10n.roundCurrency(toDecimal("150"), currency),
            description: "Trail equipment"
        })
    const invoice = policy.one("mantle.account.invoice.Invoice", {invoiceId})
    if (invoice.statusId === "InvoiceInProcess")
        policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
            invoiceId,
            organizationPartyId,
            action: "finalize",
            lastUpdatedStamp: invoice.lastUpdatedStamp,
            operationKey: "BOSS_ACCT_DEMO_TAXED_FINAL",
            changeReason: "Accounting demo taxed invoice"
        })
    for (const [partyId, lastName, ssn, amount] of [
        ["BOSS_ACCT_1099_VENDOR", "Contractor", "123-45-6789", "750"],
        ["BOSS_ACCT_1099_NOTIN", "Consultant", null, "650"]
    ]) {
        createOnce("mantle.party.Party", {partyId}, {partyTypeEnumId: "PtyPerson"})
        createOnce("mantle.party.Person", {partyId}, {firstName: "Demo", lastName})
        createOnce("mantle.party.PartyRole", {partyId, roleTypeId: "Supplier"}, {})
        if (!policy.rows("mantle.other.tax.TaxAuthorityParty", {partyId, taxAuthorityId: "UsaIrs"}).length)
            policy.call("create#mantle.other.tax.TaxAuthorityParty", {
                partyId,
                taxAuthorityId: "UsaIrs",
                fromDate: "1970-01-01T00:00:00Z"
            })
        if (ssn && !policy.rows("mantle.party.PartyIdentification", {partyId}).length) {
            policy.call("create#mantle.party.PartyIdentification", {partyId, partyIdTypeEnumId: "PtidSsn", idValue: ssn})
            policy.call("mantle.party.ContactServices.store#PartyContactInfo", {
                partyId,
                postalContactMechPurposeId: "PostalPayment",
                address1: "9 Vendor Rd",
                city: "Orem",
                stateProvinceGeoId: "USA_UT",
                postalCode: "84057",
                countryGeoId: "USA"
            })
        }
        const billId = partyId + "_BILL"
        createOnce(
            "mantle.account.invoice.Invoice",
            {invoiceId: billId},
            {
                invoiceTypeEnumId: "InvoiceSales",
                statusId: "InvoiceIncoming",
                fromPartyId: partyId,
                toPartyId: organizationPartyId,
                invoiceDate: ec.user.nowTimestamp,
                currencyUomId: currency,
                description: "Contract services"
            }
        )
        if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId: billId, invoiceItemSeqId: "00001"}))
            policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
                invoiceId: billId,
                invoiceItemSeqId: "00001",
                itemTypeEnumId: "ItemExpServLabor",
                quantity: "1",
                amount: ec.l10n.roundCurrency(toDecimal(amount), currency),
                description: "Contract services"
            })
        if (demoBill(billId).statusId === "InvoiceIncoming")
            ec.resource.script("component://mr-mantle/service/mantle/account/InvoiceOrganizations.js")
                .restore({invoiceId: billId, organizationPartyId, statusId: "InvoiceReceived"})
        if (!policy.rows("mantle.account.payment.Payment", {forInvoiceId: billId}).length)
            policy.call("mantle.account.PaymentServices.create#InvoicePayment", {
                invoiceId: billId,
                effectiveDate: ec.user.nowTimestamp,
                comments: "Contract services payment"
            })
    }
}

// The matching demo: the organization's match policy (three-way, 2% on price, a variance holds the bill), a purchase
// order received in full, and two bills from the supplier against it that wait for their match: six at the order price,
// and four at a price outside the tolerance.
function matching(currency) {
    if (!policy.rows("mantle.account.invoice.InvoiceMatchPolicy", {organizationPartyId}).length)
        policy.call("mantle.account.InvoiceMatchServices.store#MatchPolicy", {
            organizationPartyId,
            billBasisEnumId: "ImbReceived",
            receiptRequired: "Y",
            priceTolerancePercent: 2,
            varianceActionEnumId: "ImaHold",
            fromDate: new Date(Number(ec.user.nowTimestamp) - 86400000),
            changeReason: "Accounting demo: three-way, 2% on price"
        })
    const orderId = "BOSS_ACCT_PO_MATCH"
    const facilityId = "BOSS_ACCT_WH"
    createOnce(
        "mantle.order.OrderHeader",
        {orderId},
        {statusId: "OrderOpen", currencyUomId: currency, entryDate: ec.user.nowTimestamp}
    )
    createOnce(
        "mantle.order.OrderPart",
        {orderId, orderPartSeqId: "01"},
        {customerPartyId: organizationPartyId, vendorPartyId: supplierPartyId, statusId: "OrderOpen", facilityId}
    )
    if (!policy.rows("mantle.order.OrderItem", {orderId}).length) {
        policy.call("mantle.order.OrderServices.add#OrderProductQuantity", {
            orderId,
            orderPartSeqId: "01",
            productId: "BOSS_ACCT_SUPPLY",
            quantity: 10,
            unitAmount: 8,
            itemTypeEnumId: "ItemInventory"
        })
        policy.call("mantle.order.OrderServices.place#Order", {orderId})
        policy.call("mantle.order.OrderServices.approve#Order", {orderId})
        const shipment = policy.call("mantle.shipment.ShipmentServices.create#OrderPartShipment", {
            orderId,
            orderPartSeqId: "01",
            destinationFacilityId: facilityId
        })
        policy.call("mantle.shipment.ShipmentServices.ship#Shipment", {shipmentId: shipment.shipmentId})
        policy.call("mantle.shipment.ShipmentServices.receive#ShipmentProduct", {
            shipmentId: shipment.shipmentId,
            productId: "BOSS_ACCT_SUPPLY",
            quantityAccepted: 10,
            quantityRejected: 0,
            facilityId
        })
        policy.call("mantle.shipment.ShipmentServices.deliver#Shipment", {shipmentId: shipment.shipmentId})
    }
    for (const [invoiceId, referenceNumber, quantity, amount] of [
        ["BOSS_ACCT_BILL_MATCH", "SUPP-1101", 6, "8"],
        ["BOSS_ACCT_BILL_PRICE", "SUPP-1102", 4, "9"]
    ]) {
        createOnce(
            "mantle.account.invoice.Invoice",
            {invoiceId},
            {
                invoiceTypeEnumId: "InvoiceSales",
                statusId: "InvoiceIncoming",
                fromPartyId: supplierPartyId,
                toPartyId: organizationPartyId,
                invoiceDate: ec.user.nowTimestamp,
                accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
                currencyUomId: currency,
                referenceNumber,
                description: "Supplies " + referenceNumber,
                draftedByUserId: "BOSS_ACCT_AP"
            }
        )
        if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: "00001"}))
            policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
                invoiceId,
                invoiceItemSeqId: "00001",
                itemTypeEnumId: "ItemInventory",
                productId: "BOSS_ACCT_SUPPLY",
                quantity: String(quantity),
                amount: ec.l10n.roundCurrency(toDecimal(amount), currency),
                description: "Supplies"
            })
    }
}

// Valuation (P13): revaluation turned on as finance administration turns it on, the scrap reasons' accounts, a unit of
// the delivered receipt scrapped, and a carrier's approved freight bill the valuation walk allocates to the two receipts.
function valuation(currency) {
    // the general cost of goods sold account the organization's inventory issue mapping names (from DefaultSettings)
    createOnce("mantle.ledger.account.GlAccountOrganization", {organizationPartyId, glAccountId: "512000000"}, {fromDate: 0})
    if (policy.one("mantle.ledger.config.PartyAcctgPreference", {organizationPartyId}))
        storeSwitches(organizationPartyId, {inventoryRevaluationEnabled: "Y"}, "Accounting demo: inventory revaluation")
    for (const [varianceReasonEnumId, glAccountId] of [
        ["InVrScrap", "527000000"],
        ["InVrExpired", "525000000"]
    ])
        createOnce("mantle.ledger.config.VarianceReasonGlAccount", {organizationPartyId, varianceReasonEnumId}, {glAccountId})
    if (!policy.rows("mantle.product.asset.PhysicalInventory", {comments: "Accounting demo scrap"}).length)
        policy.call("mantle.product.AssetServices.record#PhysicalInventoryChange", {
            productId: "BOSS_ACCT_SUPPLY",
            facilityId: "BOSS_ACCT_WH",
            ownerPartyId: organizationPartyId,
            quantityChange: -1,
            varianceReasonEnumId: "InVrScrap",
            comments: "Accounting demo scrap"
        })
    const carrierPartyId = "BOSS_ACCT_CARRIER"
    createOnce("mantle.party.Party", {partyId: carrierPartyId}, {partyTypeEnumId: "PtyOrganization"})
    createOnce("mantle.party.Organization", {partyId: carrierPartyId}, {organizationName: "Accounting Demo Freight"})
    createOnce("mantle.party.PartyRole", {partyId: carrierPartyId, roleTypeId: "Supplier"}, {})
    const invoiceId = "BOSS_ACCT_BILL_FREIGHT"
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId},
        {
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceIncoming",
            fromPartyId: carrierPartyId,
            toPartyId: organizationPartyId,
            invoiceDate: ec.user.nowTimestamp,
            accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
            currencyUomId: currency,
            referenceNumber: "FRT-2001",
            description: "Freight in on supplies",
            draftedByUserId: "BOSS_ACCT_AP"
        }
    )
    if (!policy.rows("mantle.account.invoice.InvoiceItem", {invoiceId}).length)
        asClerk("finance.ap", () =>
            policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
                invoiceId,
                itemTypeEnumId: "ItemShipping",
                quantity: "1",
                amount: ec.l10n.roundCurrency(toDecimal("28"), currency),
                description: "Freight in"
            })
        )
    let bill = demoBill(invoiceId)
    if (bill.statusId === "InvoiceIncoming") {
        policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
            invoiceId,
            organizationPartyId,
            action: "receive",
            lastUpdatedStamp: bill.lastUpdatedStamp,
            changeReason: "Carrier invoice received"
        })
        bill = demoBill(invoiceId)
    }
    if (bill.statusId === "InvoiceReceived")
        policy.call("mantle.account.InvoiceServices.approve#Payable", {
            invoiceId,
            organizationPartyId,
            lastUpdatedStamp: bill.lastUpdatedStamp,
            changeReason: "Freight agreed with the carrier"
        })
}

// Budgets: the year's operating budget, drafted by the GL user and approved, then revised once (its expense account from
// 3,000 to 3,200), with the expense account controlled by a Stop on bills and every stage warned; a purchase order for
// repairs whose 600 is reserved against it, and a supplier bill of 3,500 that the Stop refuses until an overrider gives a
// reason. The budget's second account is spread by month.
function budgets(currency) {
    const budgetId = "BOSS_ACCT_BUDGET"
    const expense = policy.call("mantle.ledger.InvoiceAutoPostServices.get#InvoiceItemGlAccount", {
        organizationPartyId,
        itemTypeEnumId: "ItemExpense",
        direction: "I"
    }).glAccountId
    if (!expense) {
        ec.logger.error("Accounting demo budget: no expense account for ItemExpense on " + organizationPartyId)
        return
    }
    const yesterday = new Date(Number(ec.user.nowTimestamp) - 86400000)
    if (!policy.one("mantle.other.budget.Budget", {budgetId})) {
        const year = policy.call("mantle.ledger.LedgerServices.get#OrganizationFiscalTimePeriods", {
            organizationPartyId,
            filterDate: ec.user.nowTimestamp,
            timePeriodTypeId: "FiscalYear"
        }).timePeriodList[0]
        const classes = policy.call("org.moqui.impl.BasicServices.find#EnumerationByParent", {
            parentEnumId: "EXPENSE",
            includeNested: true
        })
        const second = Array.from(
            policy
                .find("mantle.ledger.account.GlAccountAndOrganization", {organizationPartyId})
                .condition("glAccountClassEnumId", "in", Array.from(classes.enumIdSet))
                .condition("glAccountId", "not-equals", expense)
                .orderBy("accountCode")
                .limit(1)
                .list()
        )[0]
        // the GL user drafts and revises it, the approver approves it, through the budget services
        asDemoUser("finance.gl", () => {
            policy.call("mantle.other.BudgetServices.create#Budget", {
                budgetId,
                timePeriodId: year.timePeriodId,
                subTimePeriodTypeId: "FiscalMonth",
                budgetTypeEnumId: "BudgetOperating",
                currencyUomId: currency,
                description: "Operating budget"
            })
            policy.call("mantle.other.BudgetServices.store#BudgetItem", {budgetId, glAccountId: expense, amount: 3000})
            if (second)
                policy.call("mantle.other.BudgetServices.store#BudgetItemsSubPeriods", {
                    budgetId,
                    glAccountId: second.glAccountId,
                    amountMain: 1200
                })
        })
        asDemoUser("finance.approve", () => {
            const {recordRevision} = policy.call("mantle.other.BudgetServices.get#BudgetAmounts", {budgetId})
            policy.call("mantle.other.BudgetServices.change#BudgetState", {budgetId, action: "approve", recordRevision})
        })
        const raised = asDemoUser("finance.gl", () =>
            policy.call("mantle.other.BudgetServices.revise#Budget", {
                budgetId,
                lines: [{glAccountId: expense, amount: 3200}],
                changeReason: "Added trade show travel"
            })
        )
        // it raises the approved total, so the approver decides it
        asDemoUser("finance.approve", () =>
            policy.call("mantle.other.BudgetServices.decide#BudgetRevision", {
                budgetId,
                approvalId: raised.approvalId,
                decision: "approve"
            })
        )
        createOnce("mantle.other.budget.BudgetParty", {budgetId, partyId: supplierPartyId, roleTypeId: "Supplier"}, {})
    }
    if (!policy.rows("mantle.other.budget.BudgetControlPolicy", {organizationPartyId}).length) {
        policy.call("mantle.other.BudgetServices.store#Policy", {
            organizationPartyId,
            actionEnumId: "BcaWarn",
            fromDate: yesterday,
            changeReason: "Accounting demo: warn over budget"
        })
        policy.call("mantle.other.BudgetServices.store#Policy", {
            organizationPartyId,
            glAccountId: expense,
            stageEnumId: "BcsExpense",
            actionEnumId: "BcaStop",
            fromDate: yesterday,
            changeReason: "Accounting demo: stop bills over budget"
        })
    }
    const orderId = "BOSS_ACCT_PO_BUDGET"
    createOnce(
        "mantle.order.OrderHeader",
        {orderId},
        {statusId: "OrderOpen", currencyUomId: currency, entryDate: ec.user.nowTimestamp}
    )
    createOnce(
        "mantle.order.OrderPart",
        {orderId, orderPartSeqId: "01"},
        {customerPartyId: organizationPartyId, vendorPartyId: supplierPartyId, statusId: "OrderOpen"}
    )
    if (!policy.rows("mantle.order.OrderItem", {orderId}).length) {
        const line = policy.call("mantle.order.OrderServices.create#OrderItem", {
            orderId,
            orderPartSeqId: "01",
            itemTypeEnumId: "ItemExpense",
            quantity: 1,
            unitAmount: 600,
            itemDescription: "Warehouse repairs"
        })
        policy.call("mantle.order.OrderServices.place#Order", {orderId})
        policy.call("mantle.order.OrderServices.approve#Order", {orderId})
        policy.call("mantle.other.BudgetServices.reserve#Commitment", {
            organizationPartyId,
            glAccountId: expense,
            amount: 600,
            currencyUomId: currency,
            stageEnumId: "BcsOrder",
            sourceEntityName: "mantle.order.OrderHeader",
            sourceId: orderId,
            sourceItemId: line.orderItemSeqId,
            sourceRevision: "1"
        })
    }
    supplierBill(currency, "BOSS_ACCT_BILL_OVER", "SUPP-1201", "3500")
}

// The PASS Billing and Supplier apps for ORG_ZIZI_RETAIL (impl-accounting P18): a published site with their mounts on
// portal.zizi.localhost, the organization's hosted test gateway for invoice payment, an invoice to JoeDist and a purchase
// order from ZiddlemanInc with their link tokens (PORTAL_TOKENS, documented in AccountingImplementation.md; this runs
// only from the demo data, demo/64AccountingPortal.xml), and a contact of each, invited through invite#Contact and redeemed,
// as PASS public accounts (demo password moqui).
const PORTAL_TOKENS = {
    invoice: "ZiziPortalDemoInvoicePayLink000000000000000001",
    order: "ZiziPortalDemoOrderBillLink0000000000000000001"
}
function portal() {
    const org = "ORG_ZIZI_RETAIL",
        siteId = "ZIZI_PORTAL"
    createOnce(
        "mantle.public.PublicSite",
        {siteId},
        {
            ownerPartyId: org,
            name: "Biziwork customers and suppliers",
            statusId: "PsiPublished",
            registrationModeEnumId: "PrmInvitation",
            locale: "en",
            timeZone: "America/Chicago",
            policyRevision: 1,
            generation: 1
        }
    )
    createOnce("mantle.public.PublicSiteHost", {hostname: "portal.zizi.localhost"}, {siteId, canonical: "Y"})
    for (const [app, targetId] of [
        ["account", null],
        ["billing", org],
        ["supplier", org],
        // Customer Service P13: the Support app (its Feedback page), for Retail's service desk
        ["support", org]
    ])
        createOnce("mantle.public.PublicSiteApp", {siteId, appMountId: app}, {appCode: app, pathPrefix: "/" + app, targetId})
    createOnce(
        "mantle.account.method.PaymentGatewayConfig",
        {paymentGatewayConfigId: "ZIZI_PORTAL_HOSTED"},
        {
            paymentGatewayTypeEnumId: "PgtTest",
            description: "Hosted test gateway (demo)",
            authorizeServiceName: "mantle.account.PaymentTestServices.hostedPending#PaymentAuthorization",
            captureServiceName: "mantle.account.PaymentTestServices.alwaysApprove#PaymentCapture",
            releaseServiceName: "mantle.account.PaymentTestServices.alwaysApprove#PaymentRelease",
            refundServiceName: "mantle.account.PaymentTestServices.alwaysApprove#PaymentRefund",
            detailsServiceName: "mantle.account.PaymentTestServices.alwaysApprove#PaymentDetails"
        }
    )
    createOnce(
        "mantle.account.method.PaymentGatewayOrganization",
        {organizationPartyId: org, paymentGatewayConfigId: "ZIZI_PORTAL_HOSTED"},
        {fromDate: ec.user.nowTimestamp, disabled: "N"}
    )
    // the gateway for invoice payment. ORG_ZIZI_RETAIL has no preferences of its own and inherits ORG_ZIZI_CORP's:
    // store#Preferences on ORG_ZIZI_RETAIL would give it a row without the corporation's term and summaries, which
    // Mantle's flows posting for it rely on, so the setting goes on the corporation's row, bound there too
    createOnce(
        "mantle.account.method.PaymentGatewayOrganization",
        {organizationPartyId: "ORG_ZIZI_CORP", paymentGatewayConfigId: "ZIZI_PORTAL_HOSTED"},
        {fromDate: ec.user.nowTimestamp, disabled: "N"}
    )
    const corpPreference = policy.one("mantle.ledger.config.PartyAcctgPreference", {organizationPartyId: "ORG_ZIZI_CORP"})
    // without the corporation's preferences, or its error journal, the demo sets nothing rather than make them
    if (!corpPreference)
        ec.logger.warn("Portal demo: ORG_ZIZI_CORP has no accounting preferences; the Billing demo's gateway is not set")
    else if (!corpPreference.errorGlJournalId)
        ec.logger.warn("Portal demo: ORG_ZIZI_CORP has no error journal; the Billing demo's gateway is not set")
    else
        storeSwitches(
            "ORG_ZIZI_CORP",
            {invoicePayGatewayConfigId: "ZIZI_PORTAL_HOSTED", errorGlJournalId: corpPreference.errorGlJournalId},
            "Billing demo pays through the hosted test gateway"
        )
    // an issued invoice to JoeDist and an approved purchase order from ZiddlemanInc, through Mantle's services
    const existingInvoice = policy.rows("mantle.account.invoice.Invoice", {
        fromPartyId: org,
        toPartyId: "JoeDist",
        description: "Portal demo distributor replenishment"
    })[0]
    const invoiceId =
        existingInvoice?.invoiceId ||
        policy.call("mantle.account.InvoiceServices.create#Invoice", {
            invoiceTypeEnumId: "InvoiceSales",
            fromPartyId: org,
            toPartyId: "JoeDist",
            currencyUomId: "USD",
            invoiceDate: ec.user.nowTimestamp,
            description: "Portal demo distributor replenishment"
        }).invoiceId
    if (!policy.rows("mantle.account.invoice.InvoiceItem", {invoiceId}).length)
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId,
            itemTypeEnumId: "ItemTimeEntry",
            quantity: "1",
            amount: ec.l10n.roundCurrency(toDecimal("240"), "USD"),
            description: "Merchandising services"
        })
    const invoice = policy.one("mantle.account.invoice.Invoice", {invoiceId})
    if (invoice.statusId === "InvoiceInProcess")
        policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
            invoiceId,
            organizationPartyId: org,
            action: "finalize",
            lastUpdatedStamp: invoice.lastUpdatedStamp,
            operationKey: "ZIZI_PORTAL_DEMO_FINAL",
            changeReason: "Billing demo invoice"
        })
    const existingOrder = policy.rows("mantle.order.OrderHeader", {orderName: "Portal demo shelving restock"})[0]
    let orderId = existingOrder?.orderId
    if (!orderId) {
        const made = policy.call("mantle.order.OrderServices.create#Order", {
            orderName: "Portal demo shelving restock",
            customerPartyId: org,
            vendorPartyId: "ZiddlemanInc",
            currencyUomId: "USD"
        })
        orderId = made.orderId
        policy.call("mantle.order.OrderServices.create#OrderItem", {
            orderId,
            orderPartSeqId: made.orderPartSeqId,
            itemTypeEnumId: "ItemExpense",
            quantity: 4,
            unitAmount: 120,
            itemDescription: "Shelving units"
        })
        policy.call("mantle.order.OrderServices.place#Order", {orderId})
        policy.call("mantle.order.OrderServices.approve#Order", {orderId})
    }
    for (const [capabilityId, recordType, recordId, partyId, scopes, token] of [
        ["ZIZI_PORTAL_PAY_LINK", "Invoice", invoiceId, "JoeDist", "InvoicePay", PORTAL_TOKENS.invoice],
        ["ZIZI_PORTAL_BILL_LINK", "Order", orderId, "ZiddlemanInc", "BillUpload", PORTAL_TOKENS.order]
    ])
        createOnce(
            "mantle.party.ExternalAccessCapability",
            {externalAccessCapabilityId: capabilityId},
            {
                organizationPartyId: org,
                partyId,
                recordType,
                recordId,
                scopes,
                tokenHash: ec.user.singleUseCodeHash(token),
                fromDate: ec.user.nowTimestamp,
                thruDate: new Date(Date.now() + 366 * 86400000),
                createdByUserId: ec.user.userId
            }
        )
    for (const [username, partyId, firstName, emailAddress, app, outsideParty] of [
        ["joedist.payer", "ZIZI_PORTAL_PAYER", "Jordan", "payer@joedist.example", "billing", "JoeDist"],
        ["ziddleman.billing", "ZIZI_PORTAL_SUPPLIER", "Sam", "billing@ziddleman.example", "supplier", "ZiddlemanInc"]
    ])
        portalContact(org, siteId, {username, partyId, firstName, emailAddress, app, outsideParty})
}
// A PASS public account (only ALL_USERS), invited for the outside party and redeemed as itself.
function portalContact(org, siteId, c) {
    if (policy.one("moqui.security.UserAccount", {userId: c.partyId})) return
    createOnce("mantle.party.Party", {partyId: c.partyId}, {partyTypeEnumId: "PtyPerson"})
    createOnce("mantle.party.Person", {partyId: c.partyId}, {firstName: c.firstName, lastName: "Contact"})
    policy.call("create#moqui.security.UserAccount", {
        userId: c.partyId,
        username: c.username,
        partyId: c.partyId,
        emailAddress: c.emailAddress,
        currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394",
        passwordHashType: "SHA"
    })
    policy.call("create#moqui.security.public.VerifiedAddress", {
        userId: c.partyId,
        emailAddress: c.emailAddress,
        verifiedDate: ec.user.nowTimestamp
    })
    const invited = policy.call("mantle.party.ExternalAccessServices.invite#Contact", {
        organizationPartyId: org,
        app: c.app,
        partyId: c.outsideParty,
        emailAddress: c.emailAddress
    })
    const administrator = ec.user.username
    ec.user.internalLoginUser(c.username)
    try {
        policy.call("mantle.public.SiteServices.redeem#Invitation", {input: {siteId, token: invited.token}})
    } finally {
        ec.user.internalLoginUser(administrator)
    }
}

// The payment runs demo: the organization's operating account set up for NACHA files, the demo supplier's bank account,
// two approved bills of the supplier due for payment, one on 2% 10 net 30 terms, which the payment runs walk pays, and an
// approved bill put on hold, which a run leaves out.
function paymentRuns(currency) {
    const [, glAccountId] = entryAccounts()
    const method = (paymentMethodId, ownerPartyId, description, bank) => {
        createOnce(
            "mantle.account.method.PaymentMethod",
            {paymentMethodId},
            {
                paymentMethodTypeEnumId: "PmtBankAccount",
                ownerPartyId,
                currencyUomId: currency,
                fromDate: "1970-01-01T00:00:00Z",
                description,
                companyNameOnAccount: bank.companyNameOnAccount,
                glAccountId: ownerPartyId === organizationPartyId ? glAccountId : null
            }
        )
        createOnce(
            "mantle.account.method.BankAccount",
            {paymentMethodId},
            Object.assign({typeEnumId: "BatChecking"}, bank, {companyNameOnAccount: undefined})
        )
    }
    method("BOSS_ACCT_RUN_BANK", organizationPartyId, "Operating account", {
        bankName: "Demonstration bank",
        routingNumber: "021000021",
        accountNumber: "000555012345",
        companyNameOnAccount: "Accounting Demo Org",
        lastCheckNumber: 5000,
        nachaImmedDest: "021000021",
        nachaImmedOrig: "1234567890",
        nachaCompanyId: "1234567890",
        nachaEntryDescription: "SUPPLIERS"
    })
    method("BOSS_ACCT_SUPPLIER_BANK", supplierPartyId, "Supplier checking", {
        bankName: "Supplier bank",
        routingNumber: "011000015",
        accountNumber: "000777012345",
        companyNameOnAccount: "Accounting Demo Supplier"
    })
    for (const [invoiceId, referenceNumber, amount, settlementTermId] of [
        ["BOSS_ACCT_BILL_DUE", "SUPP-1003", "180", "Immediate"],
        ["BOSS_ACCT_BILL_DISCOUNT", "SUPP-1004", "500", "Net30Disc2Pct10"],
        ["BOSS_ACCT_BILL_DISPUTE", "SUPP-1005", "60", "Immediate"],
        ["BOSS_ACCT_BILL_RUN", "SUPP-1006", "120", "Immediate"],
        ["BOSS_ACCT_BILL_WORKBENCH", "SUPP-1007", "80", "BOSS_ACCT_NET30"]
    ]) {
        let bill = supplierBill(currency, invoiceId, referenceNumber, amount)
        if (settlementTermId && bill.settlementTermId !== settlementTermId)
            policy.call("update#mantle.account.invoice.Invoice", {invoiceId, settlementTermId, dueDate: null})
        bill = demoBill(invoiceId)
        if (bill.statusId === "InvoiceIncoming")
            policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
                invoiceId,
                organizationPartyId,
                action: "receive",
                lastUpdatedStamp: bill.lastUpdatedStamp,
                changeReason: "Received"
            })
        bill = demoBill(invoiceId)
        if (bill.statusId === "InvoiceReceived")
            policy.call("mantle.account.InvoiceServices.approve#Payable", {
                invoiceId,
                organizationPartyId,
                lastUpdatedStamp: bill.lastUpdatedStamp
            })
    }
    // approved, then disputed: a payment run leaves it out with its hold
    if (!policy.rows("mantle.account.invoice.InvoiceHold", {invoiceId: "BOSS_ACCT_BILL_DISPUTE"}).length)
        policy.call("mantle.account.InvoiceServices.hold#Invoice", {
            invoiceId: "BOSS_ACCT_BILL_DISPUTE",
            organizationPartyId,
            holdReasonEnumId: "IhrSupplierDispute",
            holdComment: "Price differs from the order"
        })
    // a proposed run paying SUPP-1006 only: the other due bills are left out of it, free for the walks' runs
    if (!policy.rows("mantle.account.payment.PaymentRun", {organizationPartyId, description: demoRunDescription}).length) {
        const payDate = policy.todayOf(organizationPartyId)
        const run = policy.call("mantle.account.PaymentRunServices.create#Run", {
            organizationPartyId,
            paymentMethodId: "BOSS_ACCT_RUN_BANK",
            paymentInstrumentEnumId: "PiCompanyCheck",
            dueThroughDate: payDate,
            payDate,
            description: demoRunDescription
        })
        for (const item of policy.rows("mantle.account.payment.PaymentRunItem", {paymentRunId: run.paymentRunId}))
            if (item.invoiceId !== "BOSS_ACCT_BILL_RUN" && item.isSelected === "Y")
                policy.call("mantle.account.PaymentRunServices.store#RunItem", {
                    paymentRunId: run.paymentRunId,
                    paymentRunItemSeqId: item.paymentRunItemSeqId,
                    isSelected: "N",
                    excludeComment: "Paid in the next run"
                })
    }
}
const demoRunDescription = "Demo supplies run"
// An advance paid to the demo supplier and not yet applied, which the payables workbench applies to a bill.
const demoAdvanceComment = "Demo supplier advance"
function supplierAdvance(currency) {
    if (policy.rows("mantle.account.payment.Payment", {toPartyId: supplierPartyId, comments: demoAdvanceComment}).length) return
    policy.call("mantle.account.PaymentServices.create#Payment", {
        paymentTypeEnumId: "PtInvoicePayment",
        fromPartyId: organizationPartyId,
        toPartyId: supplierPartyId,
        amount: ec.l10n.roundCurrency(toDecimal(25), currency),
        amountUomId: currency,
        paymentMethodId: "BOSS_ACCT_RUN_BANK",
        paymentInstrumentEnumId: "PiCompanyCheck",
        paymentRefNum: "4999",
        effectiveDate: ec.user.nowTimestamp,
        statusId: "PmntDelivered",
        comments: demoAdvanceComment
    })
}

// Returns and order changes: the organization settles returns through settle#Return and finalizes its sales invoices at
// ship, set as finance administration sets them; a sale to Acme of three supplies, shipped and paid, and its return of
// two, approved with one received: Settle credits that one (ReturnDetail).
function returns(currency) {
    if (policy.one("mantle.ledger.config.PartyAcctgPreference", {organizationPartyId})) {
        storeSwitches(organizationPartyId, {returnSettlementRequired: "Y"}, "Accounting demo: returns settled by finance")
        // the invoice finalized at ship is the organization's Sales defaults (R42)
        policy.call("mantle.ledger.LedgerServices.store#OrganizationSwitches", {
            organizationPartyId,
            settings: {salesInvoiceFinalizedAtShip: "Y"},
            changeReason: "Accounting demo: invoices finalized at ship"
        })
    }
    const orderId = "BOSS_ACCT_SO_RETURN"
    const facilityId = "BOSS_ACCT_WH"
    const customerPartyId = "ORG_ACME"
    createOnce(
        "mantle.order.OrderHeader",
        {orderId},
        {statusId: "OrderOpen", currencyUomId: currency, entryDate: ec.user.nowTimestamp}
    )
    createOnce(
        "mantle.order.OrderPart",
        {orderId, orderPartSeqId: "01"},
        {vendorPartyId: organizationPartyId, customerPartyId, statusId: "OrderOpen", facilityId}
    )
    if (!policy.rows("mantle.order.OrderItem", {orderId}).length) {
        policy.call("mantle.order.OrderServices.add#OrderProductQuantity", {
            orderId,
            orderPartSeqId: "01",
            productId: "BOSS_ACCT_SUPPLY",
            quantity: 3,
            unitAmount: 25
        })
        const payment = policy.call("mantle.order.OrderServices.add#OrderPartPayment", {
            orderId,
            orderPartSeqId: "01",
            paymentInstrumentEnumId: "PiCompanyCheck"
        })
        policy.call("mantle.order.OrderServices.place#Order", {orderId})
        policy.call("mantle.order.OrderServices.approve#Order", {orderId})
        policy.call("update#mantle.account.payment.Payment", {
            paymentId: payment.paymentId,
            statusId: "PmntDelivered",
            effectiveDate: ec.user.nowTimestamp
        })
        policy.call("mantle.shipment.ShipmentServices.ship#OrderPart", {orderId, orderPartSeqId: "01"})
    }
    const returnId = "BOSS_ACCT_RETURN"
    createOnce(
        "mantle.order.return.ReturnHeader",
        {returnId},
        {
            statusId: "ReturnCreated",
            vendorPartyId: organizationPartyId,
            customerPartyId,
            currencyUomId: currency,
            facilityId,
            entryDate: ec.user.nowTimestamp
        }
    )
    if (!policy.rows("mantle.order.return.ReturnItem", {returnId}).length) {
        const orderItem = policy.rows("mantle.order.OrderItem", {orderId, productId: "BOSS_ACCT_SUPPLY"})[0]
        const added = policy.call("mantle.order.ReturnServices.add#OrderItemToReturn", {
            returnId,
            orderId,
            orderItemSeqId: orderItem.orderItemSeqId,
            returnQuantity: 2,
            returnReasonEnumId: "RrsnDefective",
            returnResponseEnumId: "RrspCredit"
        })
        policy.call("mantle.order.ReturnServices.approve#Return", {returnId})
        const source = policy.rows("mantle.shipment.ShipmentItemSource", {returnId})[0]
        policy.call("mantle.shipment.WarehouseTaskServices.receive#ReturnItems", {
            shipmentId: source.shipmentId,
            itemList: [{returnId, returnItemSeqId: added.returnItemSeqId, quantityAccepted: 1}]
        })
    }
}

// Run as a demo finance user, then as the user before.
function asDemoUser(username, operation) {
    const previous = ec.user.username
    ec.user.internalLoginUser(username)
    try {
        return operation()
    } finally {
        if (previous) ec.user.internalLoginUser(previous)
        else ec.user.logoutUser()
    }
}
// Collections, credit and recurring invoices (P10): Granite Peak Supply with an invoice 20 days overdue and a disputed one,
// a contact recorded with a next action for finance.ar, two reminder levels; Summit Retail on a limit of 100 with a sales
// order of 250 held for credit when it was approved; and a monthly sublease invoiced from a template, its first draft made.
const collectionCustomer = "BOSS_ACCT_COLLECT"
const creditCustomer = "BOSS_ACCT_CREDIT"
function demoCustomer(partyId, organizationName, email) {
    createOnce("mantle.party.Party", {partyId}, {partyTypeEnumId: "PtyOrganization"})
    createOnce("mantle.party.Organization", {partyId}, {organizationName})
    createOnce("mantle.party.PartyRole", {partyId, roleTypeId: "Customer"}, {})
    if (
        email &&
        !policy.rows("mantle.party.contact.PartyContactMechInfo", {partyId, contactMechPurposeId: "EmailBilling"}).length
    )
        policy.call("mantle.party.ContactServices.create#EmailAddress", {
            partyId,
            emailAddress: email,
            contactMechPurposeId: "EmailBilling"
        })
}
// A customer invoice of the organization, finalized and then due the days ago given (its due schedule moved with it).
function overdueReceivable(currency, invoiceId, customerPartyId, amount, daysOverdue, description) {
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId},
        {
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceInProcess",
            fromPartyId: organizationPartyId,
            toPartyId: customerPartyId,
            invoiceDate: ec.user.nowTimestamp,
            accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
            currencyUomId: currency,
            description,
            draftedByUserId: ec.user.userId
        }
    )
    if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId, invoiceItemSeqId: "00001"}))
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId,
            invoiceItemSeqId: "00001",
            itemTypeEnumId: "ItemTimeEntry",
            quantity: "1",
            amount: ec.l10n.roundCurrency(toDecimal(amount), currency),
            description
        })
    const invoice = policy.one("mantle.account.invoice.Invoice", {invoiceId})
    if (invoice.statusId !== "InvoiceInProcess") return
    policy.call("mantle.account.InvoiceServices.change#InvoiceState", {
        invoiceId,
        organizationPartyId,
        action: "finalize",
        lastUpdatedStamp: invoice.lastUpdatedStamp,
        operationKey: invoiceId + "_FINAL",
        changeReason: "Accounting demo overdue invoice"
    })
    // due the days given before the organization's today, by its calendar (Aging counts from the start of its day), whatever the
    // zone the demo is loaded in: a due day in the loader's zone was a day off in the organization's evening (Big-Reviews1 1.12)
    const [year, month, date] = policy.todayOf(organizationPartyId).split("-").map(Number)
    const dueAt = new Date(Date.UTC(year, month - 1, date) - daysOverdue * 86400000)
    const dueDay = [
        dueAt.getUTCFullYear(),
        String(dueAt.getUTCMonth() + 1).padStart(2, "0"),
        String(dueAt.getUTCDate()).padStart(2, "0")
    ].join("-")
    policy.call("update#mantle.account.invoice.Invoice", {invoiceId, dueDate: dueDay})
    for (const row of policy.rows("mantle.account.invoice.InvoiceDueSchedule", {invoiceId}))
        policy.call("update#mantle.account.invoice.InvoiceDueSchedule", {
            invoiceId,
            dueScheduleSeqId: row.dueScheduleSeqId,
            dueDate: dueDay
        })
}
function collections(currency) {
    demoCustomer(collectionCustomer, "Granite Peak Supply", "payables@granitepeak.example")
    overdueReceivable(currency, "BOSS_ACCT_AR_OVERDUE", collectionCustomer, "300", 20, "Store fixtures installation")
    overdueReceivable(currency, "BOSS_ACCT_AR_DISPUTED", collectionCustomer, "80", 10, "Extra hours")
    const recorded = policy.rows("mantle.account.invoice.CollectionActivity", {
        organizationPartyId,
        customerPartyId: collectionCustomer
    })
    if (!recorded.length) {
        policy.call("mantle.account.CollectionServices.record#Activity", {
            organizationPartyId,
            customerPartyId: collectionCustomer,
            activityType: "call",
            outcomeEnumId: "CaoDisputed",
            note: "The extra hours were not agreed",
            invoiceIdList: ["BOSS_ACCT_AR_DISPUTED"],
            nextActionDate: new Date(Number(ec.user.nowTimestamp) + 86400000),
            nextActionName: "Call Granite Peak about the installation invoice",
            assignToPartyId: "BOSS_ACCT_AR"
        })
    }
    if (!policy.rows("mantle.account.invoice.DunningLevel", {organizationPartyId}).length) {
        policy.call("mantle.account.CollectionServices.store#Level", {
            organizationPartyId,
            description: "A friendly reminder: these invoices are past due.",
            daysOverdueFrom: 1,
            cadenceDays: 7,
            changeReason: "Accounting demo"
        })
        policy.call("mantle.account.CollectionServices.store#Level", {
            organizationPartyId,
            description: "Second reminder: please pay these invoices now.",
            daysOverdueFrom: 30,
            cadenceDays: 14,
            changeReason: "Accounting demo"
        })
    }
    // credit: a limit of 100 and an order of 250 held when it is approved
    demoCustomer(creditCustomer, "Summit Retail", "ap@summitretail.example")
    if (
        !policy.rows("mantle.account.billing.CustomerCreditPolicy", {organizationPartyId, customerPartyId: creditCustomer}).length
    )
        policy.call("mantle.account.CreditServices.store#Policy", {
            organizationPartyId,
            customerPartyId: creditCustomer,
            currencyUomId: currency,
            creditLimit: 100,
            overdueDaysLimit: 45,
            actionEnumId: "CpaHold",
            changeReason: "Accounting demo: new customer"
        })
    const orderId = "BOSS_ACCT_SO_HELD"
    createOnce(
        "mantle.order.OrderHeader",
        {orderId},
        {statusId: "OrderOpen", currencyUomId: currency, entryDate: ec.user.nowTimestamp}
    )
    createOnce(
        "mantle.order.OrderPart",
        {orderId, orderPartSeqId: "01"},
        {vendorPartyId: organizationPartyId, customerPartyId: creditCustomer, statusId: "OrderOpen", facilityId: "BOSS_ACCT_WH"}
    )
    if (!policy.rows("mantle.order.OrderItem", {orderId}).length) {
        policy.call("mantle.order.OrderServices.add#OrderProductQuantity", {
            orderId,
            orderPartSeqId: "01",
            productId: "BOSS_ACCT_SUPPLY",
            quantity: 10,
            unitAmount: 25,
            itemTypeEnumId: "ItemInventory"
        })
        policy.call("mantle.order.OrderServices.place#Order", {orderId, requireInventory: false})
        policy.call("mantle.order.OrderServices.approve#Order", {orderId})
    }
    // recurring: a monthly sublease from its template invoice, the first draft made
    const templateId = "BOSS_ACCT_RENT_TEMPLATE"
    createOnce(
        "mantle.account.invoice.Invoice",
        {invoiceId: templateId},
        {
            invoiceTypeEnumId: "InvoiceSales",
            statusId: "InvoiceInProcess",
            fromPartyId: organizationPartyId,
            toPartyId: "ORG_ACME",
            invoiceDate: ec.user.nowTimestamp,
            accountingDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd"),
            currencyUomId: currency,
            description: "Office sublease (template)",
            draftedByUserId: ec.user.userId
        }
    )
    if (!policy.one("mantle.account.invoice.InvoiceItem", {invoiceId: templateId, invoiceItemSeqId: "00001"}))
        policy.call("mantle.account.InvoiceServices.create#InvoiceItem", {
            invoiceId: templateId,
            invoiceItemSeqId: "00001",
            itemTypeEnumId: "ItemTimeEntry",
            quantity: "1",
            amount: ec.l10n.roundCurrency(toDecimal("950"), currency),
            description: "Office sublease, monthly"
        })
    if (!policy.rows("mantle.account.invoice.InvoiceSchedule", {organizationPartyId, templateInvoiceId: templateId}).length) {
        const schedule = policy.call("mantle.account.RecurringInvoiceServices.store#Schedule", {
            organizationPartyId,
            templateInvoiceId: templateId,
            description: "Office sublease",
            intervalUomId: "TF_mon",
            intervalQuantity: 1,
            startDate: ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
        })
        // in this transaction: generate#Invoices makes the period in a transaction of its own, which would not see the schedule
        policy.call("mantle.account.RecurringInvoiceServices.generate#Occurrence", {
            invoiceScheduleId: schedule.invoiceScheduleId
        })
    }
}
function asDemoAdministrator(operation) {
    if (ec.user.userId && !policy.capabilities().systemAdmin) throw new Error("Demo loading requires system administration")
    const loggedIn = !!ec.user.username
    if (!loggedIn) ec.user.internalLoginUser("john.doe")
    const authzDisabled = ec.artifactExecution.disableAuthz()
    try {
        return operation()
    } finally {
        if (!authzDisabled) ec.artifactExecution.enableAuthz()
        if (!loggedIn) ec.user.logoutUser()
    }
}

function load() {
    return asDemoAdministrator(() => {
        const currency = policy.preference(organizationPartyId).baseCurrencyUomId
        documents(currency)
        journalEntries(currency)
        configuration()
        finalizedReceivable(currency)
        receivableSupport()
        approvedWork()
        storeReceivable(currency)
        settlementDocuments(currency)
        paymentDocuments(currency)
        payables(currency)
        paymentRuns(currency)
        supplierAdvance(currency)
        matching(currency)
        valuation(currency)
        banking(currency)
        periodClose(currency)
        fixedAssets()

        taxDocuments(currency)
        budgets(currency)
        returns(currency)
        collections(currency)
        rateProvider()
        return {complete: true}
    })
}
function loadPortal() {
    return asDemoAdministrator(() => {
        portal()
        return {complete: true}
    })
}
// Accounting setup (P19) for BOSS_ACCT_NEWCO, an organization not yet active: a setup run from the chart template opening
// yesterday, its trial balance and one open customer invoice that ties to it, not activated, so Home offers it to finish
// and the setup walk activates it. Made once: an organization with a setup run is left as it is.
function setupDemo() {
    const org = "BOSS_ACCT_NEWCO"
    if (policy.one("mantle.ledger.config.AccountingSetupRun", {organizationPartyId: org})) return
    const day = offset => ec.l10n.format(new Date(Number(ec.user.nowTimestamp) + offset * 86400000), "yyyy-MM-dd")
    // each in its own transaction: an open item locks the organization the run's save locked
    policy.probe("mantle.ledger.SetupServices.store#SetupRun", {
        organizationPartyId: org,
        sourcePartyId: "DefaultSettings",
        baseCurrencyUomId: policy.preference("DefaultSettings").baseCurrencyUomId,
        fiscalYearStartMonth: "1",
        fiscalYearStartDay: "1",
        openingDate: day(-1),
        balances: [
            {glAccountId: "111100000", debitAmount: "1000"},
            {glAccountId: "121000000", debitAmount: "250"},
            {glAccountId: "331100000", creditAmount: "1250"}
        ]
    })
    const imported = policy.probe("mantle.ledger.SetupServices.import#OpenItems", {
        organizationPartyId: org,
        rows: [
            {
                direction: "receivable",
                partyId: "ORG_ACME",
                documentNumber: "STARTUP-1001",
                documentDate: day(-20),
                dueDate: day(10),
                openAmount: "250"
            }
        ]
    })
    if (imported.failedCount) throw new Error("Setup demo open item: " + imported.rowResults[0].message)
}
function loadSetup() {
    return asDemoAdministrator(() => {
        setupDemo()
        return {complete: true}
    })
}
function loadGateway() {
    return asDemoAdministrator(() => gatewayDrafts(policy.preference(organizationPartyId).baseCurrencyUomId))
}
function loadGatewaySetup() {
    return asDemoAdministrator(() => gatewaySetup(policy.preference(organizationPartyId).baseCurrencyUomId))
}
function loadGatewayDraft(parameters) {
    return asDemoAdministrator(() => gatewayDraft(parameters))
}

const operations = {load, loadPortal, loadSetup, loadGateway, loadGatewaySetup, loadGatewayDraft}
;({
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown accounting demonstration operation " + op)
        return operations[op](parameters)
    }
})
