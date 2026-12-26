// The Accounting landing (design-accounting §3): AccountingSummary and MoneyCards, the counts and amounts the user may read
// for the active organization, and MyFinanceWork, the work waiting for this user. Every figure comes from a Mantle service
// that checks the organization; one that fails is null and named in the findings, never shown as zero.
// hemp: mr-boss:outline/AccountingHome
const lib = ec.resource.script("component://mr-boss/service/ironstone/accounting/AccountingLib.js")
const accounting = ec.resource.script("component://mr-boss/service/ironstone/accounting/Accounting.js")
const policy = lib.policy
const probe = policy.probe
const BANK_PAGE = 100

// A figure's read in its own transaction: its value, or null with the failure named in findings.
function measured(findings, label, read) {
    try {
        return read()
    } catch (error) {
        ec.logger.error("Accounting Home " + label + ": " + error.message)
        findings.push(ec.resource.expand(ec.l10n.localize("${label} is unavailable"), "", {label: ec.l10n.localize(label)}))
        return null
    }
}
function ledgerCounts(scope, counts, findings) {
    for (const [counter, kind, extra, label] of [
        ["unposted", "journals", {isPosted: "N"}, "Draft entries"],
        ["posted", "journals", {isPosted: "Y"}, "Posted entries"],
        ["accounts", "accounts", {}, "Chart accounts"],
        ["periods", "periods", {}, "Fiscal periods"]
    ])
        counts[counter] = measured(
            findings,
            label,
            () =>
                probe(
                    "mantle.ledger.AccountingServices.find#Records",
                    Object.assign({kind, organizationPartyId: scope.organizationPartyId, pageSize: 1}, extra)
                ).recordCount
        )
}
// The organization's fiscal period of a type holding today.
function currentPeriod(organizationPartyId, timePeriodTypeId) {
    const found = policy.call("mantle.ledger.LedgerServices.get#OrganizationFiscalTimePeriods", {
        organizationPartyId,
        filterDate: ec.user.nowTimestamp,
        timePeriodTypeId
    }).timePeriodList
    return lib.array(found)[0] || null
}
// Receivables or payables open on the organization's today in the base currency (run#Aging with no day): the total, and
// what is past due.
function openAmounts(org, invoiceType, currencyUomId) {
    const out = probe("mantle.ledger.LedgerReportServices.run#Aging", {organizationPartyId: org, invoiceType})
    if (!out.complete) throw new Error(out.incompleteReason || "the aging could not read every open invoice")
    const total = lib.array(out.totals).find(row => row.currencyUomId === currencyUomId)
    const due = toDecimal(total?.total ?? 0)
    return {due, overdue: due.subtract(toDecimal(total?.current ?? 0))}
}
function moneyCards(scope, counts, findings) {
    const org = scope.organizationPartyId
    const c = scope.capabilities
    const currencyUomId = policy.preference(org).baseCurrencyUomId
    counts.currencyUomId = currencyUomId
    if (c.reportRead || c.arRead || c.admin) {
        const ar = measured(findings, "Receivables due", () => openAmounts(org, "receivable", currencyUomId))
        counts.arDue = ar?.due ?? null
        counts.arOverdue = ar?.overdue ?? null
    }
    if (c.reportRead || c.apRead || c.admin)
        counts.apDue = measured(findings, "Payables due", () => openAmounts(org, "payable", currencyUomId))?.due ?? null
    if (c.reportRead || c.bankReconcile || c.admin) {
        const bank = measured(findings, "Bank balances", () => {
            const out = probe("mantle.account.ReconciliationServices.find#BankAccounts", {
                organizationPartyId: org,
                pageSize: BANK_PAGE
            })
            if (out.recordCount > BANK_PAGE) throw new Error("more than " + BANK_PAGE + " bank accounts")
            const rows = lib.array(out.bankRows)
            if (rows.some(row => row.currencyUomId && row.currencyUomId !== currencyUomId))
                findings.push(ec.l10n.localize("Bank accounts in other currencies are left out of the bank balance"))
            return {
                balance: rows
                    .filter(row => !row.currencyUomId || row.currencyUomId === currencyUomId)
                    .reduce((sum, row) => sum.add(toDecimal(row.ledgerBalance ?? 0)), toDecimal(0)),
                unmatched: rows.reduce((sum, row) => sum + Number(row.openCount || 0), 0)
            }
        })
        counts.bankBalance = bank?.balance ?? null
        counts.unmatched = bank?.unmatched ?? null
    }
    if (c.glPost || c.fiscalClose || c.admin)
        counts.unpostedDocuments = measured(findings, "Unposted documents", () => {
            const year = currentPeriod(org, "FiscalYear")
            if (!year) return 0
            counts.unpostedPeriodId = year.timePeriodId
            return probe("mantle.ledger.CloseServices.check#StandardClose", {
                organizationPartyId: org,
                timePeriodId: year.timePeriodId,
                checkEnumId: "PccUnpostedDocuments"
            }).count
        })
}

// MyFinanceWork: each source the user works on, by its key, with its state (ok, zero or failed), its count and the list
// that resolves it. Home lists those that are not zero, and one that failed as unavailable. The close is a link to the last
// ended open month's checklist, without a count, since the checklist runs every close check. Production runs awaiting their
// cost close are Manufacturing's queue (ironstone.accounting.ProductionCostServices.find#CostCloseQueue, impl-manufacturing P15).
const LIMIT = 2000
const openStatus = () => {
    const cf = ec.entity.conditionFactory
    return cf.makeCondition([cf.makeCondition("isPosted", "is-null", null), cf.makeCondition("isPosted", "equals", "N")], "or")
}
function work(scope, openMonth) {
    const org = scope.organizationPartyId
    const c = scope.capabilities
    const links = scope.sharedLinks
    const rows = []
    // read answers {count} (a number, or null for a link without one), or nothing when the source has nothing waiting
    const source = (key, title, path, parameters, read) => {
        let found
        try {
            found = read() || {count: 0}
        } catch (error) {
            ec.logger.error("Accounting Home work " + title + ": " + error.message)
            found = {count: undefined, unavailable: true}
        }
        rows.push({
            key,
            state: found.unavailable ? "failed" : found.count === 0 ? "zero" : "ok",
            title: found.title || ec.l10n.localize(title),
            count: found.count ?? null,
            // a count from a read that could not check everything is marked as at least that many
            countText: found.unavailable
                ? ec.l10n.localize("Unavailable")
                : found.count == null
                  ? ""
                  : String(found.count) + (found.incomplete ? "+" : ""),
            path,
            linkParameters: found.parameters || parameters
        })
    }
    const bills = queue => {
        const found = probe("mantle.account.InvoiceServices.find#Payables", {organizationPartyId: org, queue, pageSize: 1})
        return {count: found.recordsCount, incomplete: !!found.incomplete}
    }
    if (c.approve)
        source(
            "billsReview",
            "Bills awaiting approval",
            links["Payables/Bills"],
            {organizationPartyId: org, queue: "review"},
            () => bills("review")
        )
    if (c.apRead || c.holdRelease)
        source("billsHeld", "Bills on hold", links["Payables/Bills"], {organizationPartyId: org, queue: "held"}, () =>
            bills("held")
        )
    if (c.glPost)
        source(
            "journalBatchesFailed",
            "Journal batches with entries that did not post",
            links["GeneralLedger/JournalBatches"],
            {organizationPartyId: org},
            () => ({
                count: failedBatches(org)
            })
        )
    if (c.fiscalClose)
        source("closeMonth", "Close the last month", links["PeriodClose/PeriodCloseDetail"], {organizationPartyId: org}, () => {
            const period = openMonth()
            if (!period) return null
            return {
                title: ec.resource.expand(ec.l10n.localize("Close ${periodTitle}"), "", {
                    periodTitle: period.periodName || period.timePeriodId
                }),
                count: null,
                parameters: {organizationPartyId: org, timePeriodId: period.timePeriodId}
            }
        })
    if (c.glPost || policy.lib.access.has("PRODUCTION_COST_POST"))
        source(
            "costClose",
            "Production runs awaiting cost close",
            links["Inventory/ProductionCostClose"],
            {organizationPartyId: org},
            () => ({
                count: probe("ironstone.accounting.ProductionCostServices.find#CostCloseQueue", {organizationPartyId: org})
                    .queueCount
            })
        )
    if (c.arRead || c.arEdit)
        source(
            "collectionFollowUps",
            "Collection follow-ups assigned to you",
            links["Receivables/Collections"],
            {organizationPartyId: org},
            () => ({
                count: followUps(org)
            })
        )
    return rows
}
// Open batches of the organization holding both posted entries and entries left unposted: a batch run that named failures.
function failedBatches(org) {
    const open = lib
        .array(
            policy
                .find("mantle.ledger.transaction.GlJournal", {organizationPartyId: org})
                .condition(openStatus())
                .selectField("glJournalId")
                .limit(LIMIT + 1)
                .list()
        )
        .map(row => row.glJournalId)
    if (open.length > LIMIT) throw new Error("more than " + LIMIT + " open journal batches")
    if (!open.length) return 0
    const journals = posted =>
        new Set(
            lib
                .array(
                    policy
                        .find("mantle.ledger.transaction.AcctgTrans", {organizationPartyId: org, isPosted: posted})
                        .condition("glJournalId", "in", open)
                        .selectField("glJournalId")
                        .distinct(true)
                        .list()
                )
                .map(row => row.glJournalId)
        )
    const left = journals("N")
    return [...journals("Y")].filter(id => left.has(id)).length
}
// The organization's latest fiscal month that has ended and is not closed.
function lastOpenMonth(org) {
    const cf = ec.entity.conditionFactory
    return (
        policy
            .find("mantle.party.time.TimePeriod", {partyId: org, timePeriodTypeId: "FiscalMonth"})
            .condition("thruDate", "less", lib.today())
            .condition(
                cf.makeCondition(
                    [cf.makeCondition("isClosed", "is-null", null), cf.makeCondition("isClosed", "equals", "N")],
                    "or"
                )
            )
            .orderBy("-fromDate")
            .limit(1)
            .list()[0] || null
    )
}
// The user's open collection next actions of the organization: the user's open assignments first, then those that are
// the organization's collection next actions (CollectionActivity CaoNextAction), then those still open.
function followUps(org) {
    const partyId = ec.user.userAccount?.partyId
    if (!partyId) return 0
    const mine = lib
        .array(
            policy
                .find("mantle.work.effort.WorkEffortParty", {partyId})
                .condition("thruDate", "is-null", null)
                .selectField("workEffortId")
                .limit(LIMIT + 1)
                .list()
        )
        .map(row => row.workEffortId)
    if (mine.length > LIMIT) throw new Error("more than " + LIMIT + " assignments")
    if (!mine.length) return 0
    const actions = lib
        .array(
            policy
                .find("mantle.account.invoice.CollectionActivity", {organizationPartyId: org, outcomeEnumId: "CaoNextAction"})
                .condition("workEffortId", "in", [...new Set(mine)])
                .selectField("workEffortId")
                .list()
        )
        .map(row => row.workEffortId)
    if (!actions.length) return 0
    return policy
        .find("mantle.work.effort.WorkEffort")
        .condition("workEffortId", "in", actions)
        .condition("statusId", "not-in", ["WeComplete", "WeClosed", "WeCancelled"])
        .count()
}

function summary(parameters) {
    const scope = accounting.execute("access", parameters)
    const c = scope.capabilities
    const counts = {
        unposted: null,
        posted: null,
        accounts: null,
        periods: null,
        arDue: null,
        arOverdue: null,
        apDue: null,
        bankBalance: null,
        unmatched: null,
        unpostedDocuments: null,
        unpostedPeriodId: null,
        currencyUomId: null,
        openMonth: null
    }
    const findings = []
    if (c.reportRead || c.glPost) ledgerCounts(scope, counts, findings)
    if (scope.organizationPartyId) moneyCards(scope, counts, findings)
    try {
        const out = probe("mantle.ledger.SetupServices.get#Readiness", {organizationPartyId: scope.organizationPartyId})
        findings.push(...lib.array(out.findings).map(row => row.code + ": " + row.message))
        // an organization not set up, or in setup, is offered Setup first
        counts.setupStatus = out.setupStatus || null
    } catch (error) {
        ec.logger.error("Accounting Home setup health: " + error.message)
        findings.push(ec.l10n.localize("Setup health is unavailable"))
    }
    // in the session's zone, named: an account with no zone of its own reads in the server's, which need not be the
    // reader's (ACC-UI-002)
    counts.asOf = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd HH:mm") + (ec.user.timeZone ? " " + ec.user.timeZone : "")
    // read once, for the summary and for the user's work
    let month
    const openMonth = () => (month === undefined ? (month = lastOpenMonth(scope.organizationPartyId)) : month)
    if (scope.organizationPartyId && c.fiscalClose)
        try {
            const period = openMonth()
            counts.openMonth = period && {
                timePeriodId: period.timePeriodId,
                periodName: period.periodName || null,
                thruDate: period.thruDate
            }
        } catch (error) {
            ec.logger.error("Accounting Home open month: " + error.message)
            findings.push(ec.l10n.localize("The month to close is unavailable"))
        }
    const workSources = scope.organizationPartyId ? work(scope, openMonth) : []
    return {summary: counts, findings, workSources, workRows: workSources.filter(row => row.state !== "zero")}
}

const operations = {summary}
;({
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Accounting Home operation " + op)
        return operations[op](parameters)
    }
})
