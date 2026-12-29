// A link of a BOSS screen names a screen or a transition that is there, in one of the apps its screen is in. One that names
// nothing is drawn disabled, and a drop-down of it has no choices, as a shared record's part is in an app that did not take in its
// transition. The reader is the framework's, test/LinkReader.js there; mr-marble's spec of this name has the control.
// Run: ./moq test mr-boss --spec LinkTargets
const {unresolved} = ec.resource.script("component://framework/test/LinkReader.js")
const APPS = ["Commons", "Comms", "Sales", "Marketing", "CustomerService", "Commerce", "Products", "Purchasing", "Warehouse",
    "Manufacturing", "Maintenance", "Accounting", "People", "Projects", "Insights", "Admin"]
const SCREEN = "component://mr-boss/screen/"
const KNOWN = {
    // the invitation of a guest to an event, only in an app whose MountPolicy has the word for it (HOME's), which has the transition
    "component://mr-boss/screen/Commons/Calendar/EventDetail.xml": ["//${appRoot}/inviteOutside"],
    // parts of a shared box or dialog that its condition keeps from the apps without their transition: the whole consent history
    // (consentFull) is Comms' own page's, a requirement is linked from the work it is of (wrqForWork), and an order's page
    // prepares the receipt of its own parts (prepareOrderPart)
    "component://mr-boss/template/ConsentRecord.xml": ["consentHistoryExport"],
    "component://mr-boss/template/WorkRequirementParts.xml": ["linkWorkRequirement", "unlinkWorkRequirement"],
    "component://mr-boss/template/PurchasingReceiptDetail.xml": ["purchaseReceiptChoices"]
}
// record pages that say themselves what is not there, so their record is not marked required, by its parameter
const RECORDS = {
    bankReconciliationId: ["Accounting/Banking/ReconciliationDetail"],
    budgetId: ["Accounting/Budgets/BudgetDetail"],
    customerPartyId: ["Shared/Customer360"],
    definitionId: ["Insights/Alerts/AlertDetail"],
    emplPositionClassId: ["People/Staffing/JobClassDetail"],
    emplPositionId: ["People/Staffing/PositionDetail"],
    employmentApplicationId: ["People/Staffing/ApplicantDetail"],
    employmentOfferId: ["People/Staffing/OfferDetail"],
    finAccountId: ["Accounting/Banking/FinancialAccountDetail"],
    formId: ["Shared/SurveyFormDetail"],
    formResponseId: ["Shared/SurveyResponseDetail"],
    invoiceId: ["Accounting/Payables/BillDetail", "Accounting/Receivables/InvoiceDetail", "People/Expenses/ExpenseClaimDetail"],
    leadRuleId: ["Marketing/Leads/LeadRuleDetail"],
    leavePolicyId: ["People/Time/LeavePolicyDetail"],
    leaveRequestId: ["People/Time/LeaveRequestDetail"],
    partyId: ["Projects/Resources/PersonDetail", "Shared/Employee360"],
    paymentId: ["Accounting/Payments/PaymentDetail"],
    paymentMethodId: ["Accounting/Banking/BankAccountDetail"],
    paymentRunId: ["Accounting/Payables/PaymentRunDetail"],
    payrollComponentId: ["People/Payroll/PayComponentDetail"],
    payrollRunId: ["People/Payroll/PayRunDetail"],
    payrollStructureId: ["People/Payroll/PayStructureDetail"],
    payslipId: ["People/Payroll/PayslipDetail"],
    priceListId: ["Shared/PriceListDetail"],
    repositoryId: ["Projects/Code/RepositoryDetail"],
    requestId: ["Shared/OrderChangeDetail"],
    supplierPartyId: ["Accounting/Payables/Supplier360"],
    taxStatementId: ["Accounting/Tax/TaxStatementDetail"],
    timePeriodId: ["Accounting/PeriodClose/PeriodCloseDetail"],
    vendorPartyId: ["Shared/Supplier360"],
    workEffortId: ["People/Development/TrainingDetail"],
    workingScheduleId: ["People/Time/WorkingScheduleDetail"]
}

feature("every link of a BOSS screen names a screen or a transition and has its id in the terminal, and every form sends the record its page is of", {
    when() {
        const mounts = Object.fromEntries(APPS.map(app => [app, `${SCREEN}${app}.xml`]))
        for (const tool of ["System", "Tools", "Dashboards"]) mounts[tool.toLowerCase()] = `component://tools/screen/${tool}.xml`
        const records = Object.fromEntries(
            Object.entries(RECORDS).flatMap(([name, screens]) => screens.map(screen => [`${SCREEN}${screen}.xml`, [name]]))
        )
        const {count, unresolved: boss, unsent, unnamed} = unresolved(mounts, SCREEN, KNOWN, records)
        for (const line of unsent) log.warn(line)
        return {count, boss, unsent, unnamed}
    },
    then({count, boss, unsent, unnamed}) {
        count > 3000
        boss.join("\n") == ""
        unsent.join("\n") == ""
        unnamed.join("\n") == ""
    }
})
