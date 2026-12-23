// Period close screens over the demo's last month (BOSS_ACCT_CLOSE_PERIOD): the checklist names its draft invoice and
// its unfinished bank statement (AccountingCloseWalk follows their links); the period runs list starts a run and shows
// its results; the invoice reconciliation report runs for the period. Period close is for the GL, the finance approver and the
// finance administrator: a finance reader, who reads the other sections, is refused it. The close, reopen and runs themselves are tested
// in mr-mantle's AccountingPeriodClose and AccountingProjectCost.
const helper = () => ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const period = {timePeriodId: "BOSS_ACCT_CLOSE_PERIOD"}
// The demo organization's fiscal month of today.
function currentMonth() {
    const day = ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
    return ec.entity
        .find("mantle.party.time.TimePeriod")
        .condition({partyId: helper().ids.organizationPartyId, timePeriodTypeId: "FiscalMonth"})
        .condition("fromDate", "less-equals", day)
        .condition("thruDate", "greater-equals", day)
        .disableAuthz()
        .one().timePeriodId
}

feature("the close checklist names the draft invoice and the unfinished statement and offers no close; a finance reader is refused it", {
    when() {
        return {
            approver: helper().asUser("finance.approve", () => helper().page("PeriodClose/PeriodCloseDetail", period)),
            reader: helper().asUser("finance.read", () => helper().page("PeriodClose/PeriodCloseDetail", period)),
            missing: helper().asUser(
                "finance.approve",
                () => helper().page("PeriodClose/PeriodCloseDetail", {timePeriodId: "NO_SUCH_PERIOD"})
            ),
            periods: helper().asUser("finance.gl", () => helper().page("PeriodClose/Periods", {}, "html"))
        }
    },
    then({approver, reader, missing, periods}) {
        approver.errors.length == 0
        approver.output.includes("Last month") && approver.output.includes("checks keep the period from closing")
        approver.output.includes("BOSS_ACCT_CLOSE_INVOICE · Last month's services")
        approver.output.includes("Payroll account: 1 lines not on a finished statement")
        approver.output.includes("Invoice reconciliation") && !approver.output.includes("ClosePeriodDialog")
        reader.errors.some(error => error.includes("is not authorized for AT_XML_SCREEN")) && !reader.output.includes("BOSS_ACCT_CLOSE_INVOICE")
        missing.output.includes("This fiscal period is not available.")
        periods.output.includes("PeriodCloseDetail")
    }
})
// Big-Reviews1 6.5 (Joins C1-4): Close year posts to mantle close#Year, which checks FISCAL_CLOSE and takes only a fiscal
// year; refused here before anything is closed (the year's close itself is mr-mantle's)
feature("Close year is refused to a user without period close authority and takes only a fiscal year", {
    when() {
        const closeYear = (username, timePeriodId) =>
            helper().asUser(username, () => {
                const result = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Accounting.xml")
                    .render(
                        "PeriodClose/PeriodCloseDetail/closeYear",
                        {organizationPartyId: helper().ids.organizationPartyId, timePeriodId, changeReason: "Year end"},
                        "post"
                    )
                const errors = Array.from(result.errorMessages || []).join(" | ")
                ec.message.clearErrors()
                return errors
            })
        return {gl: closeYear("finance.gl", period.timePeriodId), month: closeYear("finance.approve", period.timePeriodId)}
    },
    then({gl, month}) {
        gl.includes("PERMISSION_DENIED") && gl.includes("fiscalClose")
        month.includes("YEAR_REQUIRED") || month.includes("Choose a fiscal year")
    }
})

// A close runs in the background (docs/security/Controls.md, Heavy work): both transitions ask for it (start#PeriodClose), and the page
// says that it runs, then how it ended. The run itself, its end and its notification are mr-mantle's AccountingPeriodClose.
feature("a close that runs is followed on the period's page, which offers no second one, and one that failed says why", {
    when() {
        const organizationPartyId = helper().ids.organizationPartyId
        const RUN = "mantle.ledger.transaction.AccountingCloseRun"
        const accountingCloseRunId = "BOSS_SPEC_CLOSE_RUN"
        const run = fields =>
            ec.entity.makeValue(RUN).setAll({accountingCloseRunId, organizationPartyId, ...period, closedDate: ec.user.nowTimestamp, ...fields})
        const page = () => helper().asUser("finance.approve", () => helper().page("PeriodClose/PeriodCloseDetail", period))
        const post = transition =>
            helper().asUser("finance.approve", () => {
                const result = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Accounting.xml")
                    .render("PeriodClose/PeriodCloseDetail/" + transition, {organizationPartyId, ...period, changeReason: "Month end"}, "post")
                const errors = Array.from(result.errorMessages || []).join(" | ")
                ec.message.clearErrors()
                return errors
            })
        const disabled = ec.artifactExecution.disableAuthz()
        try {
            const blocked = post("closePeriod")
            run({statusId: "CrnRequested"}).create()
            const running = {page: page(), again: post("closePeriod")}
            run({statusId: "CrnFailed", failureMessage: "Spec closing entry did not post"}).update()
            return {blocked, running, failed: page()}
        } finally {
            ec.entity.find(RUN).condition({accountingCloseRunId}).deleteAll()
            if (!disabled) ec.artifactExecution.enableAuthz()
        }
    },
    then({blocked, running, failed}) {
        blocked.includes("CLOSE_BLOCKED")
        running.page.errors.length == 0
        running.page.output.includes("/PeriodClose/CloseProgress") && running.page.output.includes("topic=PeriodClose")
        running.page.output.includes("The close goes on if you leave this page")
        running.again.includes("CLOSE_RUNNING")
        failed.output.includes("did not close this period: Spec closing entry did not post")
        failed.output.includes("Not closed") && !failed.output.includes("CloseProgress")
    }
})

feature("a period run starts from its dialog's service and shows its results; the list shows it", {
    when() {
        return helper().asUser(
            "finance.gl",
            () => {
                const run = helper().call("mantle.ledger.PeriodRunServices.preview#Run", {
                    runKindEnumId: "PrkProjectCost",
                    organizationPartyId: helper().ids.organizationPartyId,
                    timePeriodId: period.timePeriodId
                })
                return {
                    list: helper().page("PeriodClose/PeriodRuns", {}, "html"),
                    selected: helper().page("PeriodClose/PeriodRuns", {periodRunId: run.periodRunId}),
                    tui: helper().page("PeriodClose/PeriodRuns", {periodRunId: run.periodRunId}, "tui")
                }
            },
            false
        )
    },
    then({list, selected, tui}) {
        list.errors.length == 0 && list.output.includes("Project cost") && list.output.includes("Preview")
        // the list's find chooses the organization (B19)
        tui.output.includes('"id":"Runs.organizationPartyId","name":"organizationPartyId","t":"field","title":"Organization"')
        !tui.output.includes("Choose an organization in Find")
        selected.errors.length == 0 && selected.output.includes("This run has no results")
        selected.output.includes("Start a run")
        tui.errors.length == 0 && tui.output.includes("Project cost")
    }
})
feature("the invoice reconciliation report runs for the period and compares the aging with the ledger", {
    when() {
        return helper().asUser(
            "finance.read",
            () => ({
                empty: helper().page("Reports/InvoiceReconciliation", {}),
                report: helper().page("Reports/InvoiceReconciliation", period),
                payables: helper().page("Reports/InvoiceReconciliation", Object.assign({invoiceType: "payable"}, period), "tui"),
                // this month, with finalized invoices, checked up to none of them
                limited: helper().page("Reports/InvoiceReconciliation", {listLimit: "0", timePeriodId: currentMonth()})
            }),
            false
        )
    },
    then({empty, report, payables, limited}) {
        limited.errors.length == 0 && limited.output.includes("Not every record was checked for open amounts against the ledger")
        !limited.output.includes("Nothing disagrees in this period.")
        !report.output.includes("Not every record was checked")
        empty.errors.length == 0 && empty.output.includes("Choose an organization and a fiscal period")
        report.errors.length == 0 && report.output.includes("Aging open") && report.output.includes("Ledger balance")
        payables.errors.length == 0 && payables.output.includes("Aging open")
    }
})
// Through the real app mount, whose shared links resolve //Accounting destinations: the approver's bank item is a disabled
// link, since Banking is treasury's, and the finance admin's links to the bank account; the page links to its print
// (AccountingOutputs prints it).
feature("through the app mount, the approver's bank item is unlinked and the finance admin's is linked", {
    when() {
        const render = user =>
            helper().asUser(
                user,
                () => {
                    const renderer = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("html")
                    const result = renderer.render(
                        "apps/Accounting/PeriodClose/PeriodCloseDetail",
                        {organizationPartyId: helper().ids.organizationPartyId, timePeriodId: period.timePeriodId},
                        null
                    )
                    return String(result.output || "")
                },
                true
            )
        const linkOf = (output, text) => {
            const at = output.indexOf(text)
            const start = output.lastIndexOf("<a ", at),
                end = output.lastIndexOf("</a>", at)
            return at > 0 && start > end ? output.slice(start, at) : ""
        }
        const approver = render("finance.approve"),
            admin = render("finance.admin")
        return {
            approverBank: linkOf(approver, "Payroll account: 1 lines"),
            approverInvoice: linkOf(approver, "Invoice BOSS_ACCT_CLOSE_INVOICE"),
            adminBank: linkOf(admin, "Payroll account: 1 lines"),
            approverPrint: linkTo(approver, "Accounting/PeriodClose/PeriodCloseDetail", {query: "renderMode=html-print"}),
            approver
        }
    },
    then({approverBank, approverInvoice, adminBank, approverPrint, approver}) {
        approver.includes("Payroll account: 1 lines not on a finished statement")
        approverPrint.includes("timePeriodId=" + period.timePeriodId)
        approverPrint.includes('target="_blank"')
        !approverBank.includes("BankAccountDetail") && approverBank.includes("disabled")
        approverInvoice.includes("InvoiceDetail")
        adminBank.includes("BankAccountDetail")
    }
})
