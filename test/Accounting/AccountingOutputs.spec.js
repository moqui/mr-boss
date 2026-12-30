// The Accounting outputs of design-accounting §17 that P21 adds: the printed supplier bill (Payables/BillPrint, Mantle's
// get#InvoiceOutput with the supplier as the issuer, through AccountingDocuments.xml's DocumentPrint as the invoice's) and the
// evidence prints of the record screens (AccountingReportParts.xml's RecordPrint: the screen's own record in html-print).
// Run: ./moq test mr-boss --spec AccountingOutputs
const lib = ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const {webPage, linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const bill = {invoiceId: "BOSS_ACCT_BILL"}
spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("AP prints a bill as the supplier issued it; the printed page has no forms, and AR is refused it", {
    when() {
        return lib.asUser("finance.ap", () => ({
            print: lib.page("Payables/BillPrint", bill, "html-print"),
            qvt: lib.page("Payables/BillPrint", bill, "qvt"),
            missing: lib.page("Payables/BillPrint", {invoiceId: "_NA_"}, "html"),
            // from the web root, where Print's sharedLinks path resolves as in the browser
            detail: webPage("Accounting", "Payables/BillDetail", {recordId: bill.invoiceId, lastStandalone: "-2"}, "html"),
            arPrint: lib.asUser("finance.ar", () => lib.page("Payables/BillPrint", bill, "html-print"))
        }))
    },
    then({print, qvt, missing, detail, arPrint}) {
        print.errors == []
        print.output.includes("BOSS_ACCT_BILL")
        print.output.includes("Another Company Making Everything")
        !print.output.includes("<form")
        qvt.output.includes("Open the printable bill")
        // the print screen's own link to its print view, built by the resolver (here from the app root), not a literal /apps path
        /href="[^"]*\/Payables\/BillPrint\?[^"]*renderMode=html-print/.test(qvt.output)
        !qvt.output.includes('href="/apps/Accounting/')
        missing.output.includes("Bill not available")
        // BillDetail's Print and Download PDF open the bill's print
        const billPrint = linkTo(detail.output, "Accounting/Payables/BillPrint")
        billPrint.includes("invoiceId=BOSS_ACCT_BILL") && billPrint.includes("renderMode=html-print") && billPrint.includes('target="_blank"')
        detail.output.includes("/fop/apps/Accounting/Payables/BillPrint")
        !arPrint.output.includes("Another Company Making Everything")
    }
})

// PeriodCloseDetail's link to its print is checked on AccountingPeriodClose's html render.
feature("the record screens print their record as evidence: a journal entry and a period's close", {
    when() {
        return lib.asUser("finance.gl", () => ({
            // with its posting review open: the review and its confirmation name the books, the day and the amounts (ACC-UI-003)
            // from the web root, where the record print's sharedLinks path resolves as in the browser
            entry: webPage(
                "Accounting",
                "GeneralLedger/JournalEntryDetail",
                {
                    recordId: "BOSS_ACCT_ENTRY",
                    previewId: lib.call("mantle.ledger.JournalServices.preview#Entry", {acctgTransId: "BOSS_ACCT_ENTRY"}).previewId
                },
                "html"
            ),
            entryPrint: lib.page("GeneralLedger/JournalEntryDetail", {recordId: "BOSS_ACCT_ENTRY"}, "html-print"),
            closePrint: lib.page("PeriodClose/PeriodCloseDetail", {timePeriodId: lib.ids.closePeriodId}, "html-print")
        }))
    },
    then({entry, entryPrint, closePrint}) {
        const entryPrintLink = linkTo(entry.output, "Accounting/GeneralLedger/JournalEntryDetail")
        entryPrintLink.includes("recordId=BOSS_ACCT_ENTRY") && entryPrintLink.includes("renderMode=html-print")
        entry.output.includes("Posts to the books of Accounting Demo Company on ")
        /Post Office expense review to Accounting Demo Company on \d{4}-\d{2}-\d{2}, \$[\d,.]+ each side\?/.test(entry.output)
        entryPrint.errors == []
        entryPrint.output.includes("Office expense review")
        !entryPrint.output.includes("<form")
        closePrint.errors == []
        closePrint.output.includes("Last month")
        !closePrint.output.includes("<form")
    }
})

feature("the evidence prints of a record that is not there print its not-available state, without an error", {
    where: [
        {path: "Banking/ReconciliationDetail", parameters: {bankReconciliationId: "_NA_"}, text: "This bank statement is not available"},
        {path: "Banking/FinancialAccountDetail", parameters: {finAccountId: "_NA_"}, text: "This stored-value account is not available"},
        {path: "Tax/TaxStatementDetail", parameters: {taxStatementId: "_NA_"}, text: "does not exist, or you may not see it"},
        {path: "FixedAssets/DepreciationRunDetail", parameters: {periodRunId: "_NA_"}, text: "not available"}
    ],
    when({path, parameters}) {
        return {page: lib.page(path, parameters, "html-print")}
    },
    then({page, text}) {
        page.errors == []
        page.output.includes(text)
    }
})

feature("a journal entry's review is over once a line is saved: its preview, hash and key leave the address, and the line's account is not put there", {
    // the page drawn in place keeps the parameters an answer does not name, and is loaded anew when one gets another value
    when() {
        const path = "GeneralLedger/JournalEntryDetail/"
        const review = {recordId: "BOSS_ACCT_ENTRY", previewId: "_PREVIEW_", inputHash: "_HASH_", operationKey: "journal-spec"}
        const given = answer => (answer.errors.length ? {errors: answer.errors} : JSON.parse(answer.output).screenParameters)
        return lib.asUser("finance.gl", () => {
            const lines = () => Array.from(ec.entity.find("mantle.ledger.transaction.AcctgTransEntry").condition("acctgTransId", "BOSS_ACCT_ENTRY")
                .orderBy("acctgTransEntrySeqId").disableAuthz().useCache(false).list())
            const before = lines()
            const line = {...review, glAccountId: before[0].glAccountId, debitCreditFlag: "D", amount: "1", description: "Outputs spec"}
            const added = given(lib.page(path + "line", line, "tui"))
            const ofReport = given(lib.page(path + "line", {...line, pageGlAccountId: "REPORT_ACCOUNT"}, "tui"))
            const made = lines().slice(before.length)
            const removed = made.map(row => given(lib.page(path + "removeLine",
                {...review, acctgTransEntrySeqId: row.acctgTransEntrySeqId, lastUpdatedStamp: Number(row.lastUpdatedStamp)}, "tui")))
            return {added, ofReport, removed, made: made.length, left: lines().length - before.length}
        })
    },
    then({added, ofReport, removed, made, left}) {
        made == 2 && left == 0
        added.recordId == "BOSS_ACCT_ENTRY"
        added.previewId === "" && added.inputHash === "" && added.operationKey === ""
        !added.glAccountId && ofReport.glAccountId == "REPORT_ACCOUNT"
        removed.every(row => row.previewId === "" && row.inputHash === "" && row.operationKey === "")
    }
})
