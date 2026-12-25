// The Tax screens (design-accounting §11) over the demo's Utah sales tax: authorities and rates with their state, the
// simulation, a sales tax statement made from the taxed demo invoice with its lines, and the 1099 run's failures. The
// Tax area is the tax users' and finance administrators'.
const helper = () => ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
let statementId
// The demo organization's fiscal period of a type containing a demo record's day, read as the spec's administrator: the
// demo is dated when the data loads, which may be a day (or month or year) before this spec runs, so the period is the
// record's and not today's. The sales tax statement takes the taxed invoice by its book day, the 1099 run the payments
// by their effective date.
function period(timePeriodTypeId, filterDate, accountingDate) {
    const disabled = ec.artifactExecution.disableAuthz()
    try {
        return helper().call("mantle.ledger.LedgerServices.get#OrganizationFiscalTimePeriods", {
            organizationPartyId: "BOSS_ACCT_ORG",
            filterDate,
            accountingDate,
            timePeriodTypeId
        }).timePeriodList[0].timePeriodId
    } finally {
        if (!disabled) ec.artifactExecution.enableAuthz()
    }
}
function demoRow(entityName, conditions) {
    const disabled = ec.artifactExecution.disableAuthz()
    try {
        return ec.entity.find(entityName).condition(conditions).list()[0]
    } finally {
        if (!disabled) ec.artifactExecution.enableAuthz()
    }
}
spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
    }
})
feature("the demo invoice to a Utah customer has its tax line at the authority's rate version", {
    when() {
        const disabled = ec.artifactExecution.disableAuthz()
        try {
            return {
                lines: Array.from(
                    ec.entity
                        .find("mantle.account.invoice.InvoiceItem")
                        .condition({invoiceId: "BOSS_ACCT_TAXED", itemTypeEnumId: "ItemSalesTax"})
                        .list()
                ),
                invoice: ec.entity.find("mantle.account.invoice.Invoice").condition("invoiceId", "BOSS_ACCT_TAXED").one()
            }
        } finally {
            if (!disabled) ec.artifactExecution.enableAuthz()
        }
    },
    then({lines, invoice}) {
        invoice.statusId == "InvoiceFinalized"
        lines.length == 1
        lines[0].taxAuthorityRateId == "BOSS_ACCT_UT_2020"
        toDecimal(lines[0].amount).eq(toDecimal("18.3"))
    }
})
feature("a finance administrator sees the authorities and rates with their actions; a tax user reads them", {
    when() {
        const registration = demoRow("mantle.other.tax.TaxAuthorityParty", {
            partyId: "BOSS_ACCT_ORG",
            taxAuthorityId: "BOSS_ACCT_UT"
        })
        const admin = helper().asUser("finance.admin", () => ({
            authorities: helper().page("Tax/TaxAuthorities", {}, "html"),
            rates: helper().page("Tax/TaxRates", {}, "html")
        }))
        const tax = helper().asUser("finance.tax", () => ({
            authorities: helper().page("Tax/TaxAuthorities", {}, "html"),
            rates: helper().page("Tax/TaxRates", {}, "html"),
            number: helper().page(
                "TaxNumber",
                {organizationPartyId: "BOSS_ACCT_ORG", taxAuthorityPartyId: registration.taxAuthorityPartyId},
                "html"
            )
        }))
        return {admin, tax}
    },
    then({admin, tax}) {
        admin.authorities.errors == []
        admin.authorities.output.includes("Utah sales tax")
        // the registration by its last four characters; whole in the dialog the row opens
        admin.authorities.output.includes("•••• -STC")
        !admin.authorities.output.includes("12345678")
        tax.number.errors == []
        tax.number.output.includes("12345678-002-STC")
        admin.authorities.output.includes('data-dialog="AddAuthorityDialog"')
        admin.authorities.output.includes("taxAuthorityPartyId")
        admin.authorities.output.includes("registrationRevision")
        admin.rates.errors == []
        admin.rates.output.includes("6.1%")
        admin.rates.output.includes("Add rate")
        admin.rates.output.includes("New version")
        tax.authorities.errors == []
        tax.authorities.output.includes("Utah sales tax")
        // the authorities are the finance administrator's: Add authority is shown disabled with the reason, no dialog
        !tax.authorities.output.includes('data-dialog="AddAuthorityDialog"')
        tax.authorities.output.includes('aria-label="Add authority: Needs accounting administration access')
        tax.rates.errors == []
        !tax.rates.output.includes("New version")
    }
})
feature("the simulation explains a Utah sale's rate, base and rounding", {
    when() {
        return helper().asUser("finance.tax", () =>
            helper().page("Tax/TaxRates", {simulate: "Y", destinationGeoId: "USA_UT", amount: "33.33"}, "html")
        )
    },
    then(page) {
        page.errors == []
        page.output.includes("Simulated tax")
        page.output.includes("Utah sales tax")
        page.output.includes("2.03")
    }
})
feature("a tax user makes a sales tax statement for the month and sees its invoice lines", {
    when() {
        const taxed = demoRow("mantle.account.invoice.Invoice", {invoiceId: "BOSS_ACCT_TAXED"})
        const month = period("FiscalMonth", taxed.invoiceDate, taxed.accountingDate)
        return helper().asUser("finance.tax", () => {
            const periods = helper().call("ironstone.accounting.AccessServices.get#Choices", {
                organizationPartyId: "BOSS_ACCT_ORG",
                choice: "taxPeriods",
                term: ""
            }).options
            statementId = helper().call("mantle.other.TaxServices.create#SalesTaxStatement", {
                organizationPartyId: "BOSS_ACCT_ORG",
                taxAuthorityId: "BOSS_ACCT_UT",
                timePeriodId: month
            }).taxStatementId
            return {
                periods,
                month,
                list: helper().page("Tax/TaxStatements", {}, "html"),
                detail: helper().page("Tax/TaxStatementDetail", {taxStatementId: statementId}, "html"),
                tui: helper().page("Tax/TaxStatementDetail", {taxStatementId: statementId}, "tui")
            }
        })
    },
    then({periods, month, list, detail, tui}) {
        periods.some(option => option.value == month)
        list.errors == []
        list.output.includes(statementId)
        list.output.includes("Sales tax")
        detail.errors == []
        detail.output.includes("BOSS_ACCT_TAXED")
        detail.output.includes("Wasatch Outfitters")
        detail.output.includes("Export")
        detail.output.includes("Not exported")
        tui.errors == []
        tui.output.includes("BOSS_ACCT_TAXED")
    }
})
feature("the 1099 run names the vendor without a taxpayer number and makes the other's data", {
    when() {
        const payment = demoRow("mantle.account.payment.Payment", {forInvoiceId: "BOSS_ACCT_1099_VENDOR_BILL"})
        const year = period("FiscalYear", payment.effectiveDate)
        return helper().asUser("finance.tax", () => {
            const run = helper().call("mantle.other.TaxServices.run#Vendor1099Statements", {
                organizationPartyId: "BOSS_ACCT_ORG",
                timePeriodId: year
            })
            const made = run.created.find(row => row.partyId == "BOSS_ACCT_1099_VENDOR")
            // an employee's wage statement of the same year is payroll's
            const disabled = ec.artifactExecution.disableAuthz()
            let wageId
            try {
                const formResponseId = call("org.moqui.impl.ScreenServices.create#FormResponse",
                    {formId: "UsaIrsW2", responseMap: {w2_01: "61,234.00"}}).formResponseId
                wageId = call("create#mantle.other.tax.TaxStatement",
                    {timePeriodId: year, partyId: "BOSS_ACCT_1099_VENDOR", taxAuthorityId: "UsaIrs", formId: "UsaIrsW2", formResponseId}).taxStatementId
            } finally {
                if (!disabled) ec.artifactExecution.enableAuthz()
            }
            const found = taxStatementId => helper().call("ironstone.accounting.TaxServices.get#StatementDetail", {organizationPartyId: "BOSS_ACCT_ORG", taxStatementId})
            const wage = found(wageId)
            return {
                run,
                payroll: ec.user.hasPermission("PAYROLL_VIEW"),
                recordsFound: [statementId, made?.taxStatementId, wageId].map(id => found(id).recordFound),
                wageFields: wage.formFields.length,
                detail: made ? helper().page("Tax/TaxStatementDetail", {taxStatementId: made.taxStatementId}, "html") : null
            }
        })
    },
    then({run, payroll, recordsFound, wageFields, detail}) {
        payroll == false
        recordsFound == [true, true, false] && wageFields == 0
        run.created.some(row => row.partyId == "BOSS_ACCT_1099_VENDOR")
        run.failures.some(row => row.partyId == "BOSS_ACCT_1099_NOTIN" && row.reasonCode == "TIN_MISSING")
        detail.errors == []
        detail.output.includes("1099-MISC")
        detail.output.includes("750.00")
    }
})
feature("an AR user is refused the Tax screens", {
    when() {
        return helper().asUser("finance.ar", () => helper().page("Tax/TaxStatements", {}, "html"))
    },
    then(page) {
        !page.output.includes("New sales tax statement")
    }
})
