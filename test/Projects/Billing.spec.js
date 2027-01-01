// IronStone Projects billing, P8a (impl-projects.md P8a; design-projects.md §10 Unbilled, Invoices, InvoiceDetail, Rates, §12
// BillingSettings, §3 Home's Unbilled), with authorization on: the billing demo (data/demo/34ProjectBilling.xml: SUPP billed to
// Brightwater Dental Group, its rates, a draft invoice of Joe's approved week) in Unbilled, Invoices, InvoiceDetail and on Home and SUPP's header; then in a
// project of its own (BIL, john.doe its manager, joe.developer a programmer, in the week of July 5, 2027): the invoice dialog's
// refusals (nothing selected, a project with no client), a draft's header edited (the terms move the due date), a line removed and the
// invoice cancelled (each frees its time), a rate edited and ended, one finer than its currency kept, the billing settings saved; and joe.developer, who does not manage
// money, refused an invoice (the one check of every money service, BillingServices check#Money). Home's one qvt render is here, with
// the checks of its other blocks on the demo: the manager charts (Hours by project, Unbilled by client: Reports), Allocation requests
// (Resources) and the reviews waiting (MergeRequests), none of which joe.developer sees.
// Run: ./moq test mr-boss --spec Billing
const webroot = "component://webroot/screen/webroot.xml"
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const PROJECT = "BIL"
const B = "ironstone.projects.BillingServices."
const at = (day, hour) => Number(String(ec.l10n.parseTimestamp(`2027-07-${String(day).padStart(2, "0")} ${String(hour).padStart(2, "0")}:00:00.000`, "yyyy-MM-dd HH:mm:ss.SSS")))
const NOW = at(14, 10)
const made = {}

function render(path, parameters, mode) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode(mode || "qvt").withStaticData().render(path,
            Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).render("apps/Projects/" + path, parameters || {}, "post")
    const output = String(str.output || "")
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
function as(username, run) {
    login(username)
    if (made.now) ec.user.setEffectiveTime(made.now)
    try { return run() } finally { login("john.doe"); if (made.now) ec.user.setEffectiveTime(made.now) }
}
function errorOf(name, params) {
    try { call(name, params) } catch (err) { const thrown = String(err.message); ec.message.clearErrors(); return thrown }
    const errors = ec.message.hasError() ? ec.message.getErrorsString() : ""
    ec.message.clearErrors()
    return errors
}
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const dec = (value) => value == null ? null : String(toDecimal(value).setScale(2, "HALF_UP"))
const entries = () => sys(() => Array.from(ec.entity.find("mantle.work.time.TimeEntry").condition("workEffortId", PROJECT).orderBy("fromDate").list()))
const clearFindTarget = output => {
    const href = output.match(/<m-link\b[^>]*href=["']([^"']+)["'][^>]*>Clear filters<\/m-link>/)?.[1]
    return href == null ? null : Object.fromEntries((href.replace(/&amp;/g, "&").split("?")[1] || "").split("&").filter(Boolean)
        .map(part => part.split("=").map(decodeURIComponent)))
}

spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
        ec.artifactExecution.enableAuthz()
        made.settings = sys(() => call("mantle.work.ProjectPolicyServices.get#ProjectSetting", { organizationPartyId: "ORG_ZIZI_SERVICES", settingTypeId: "ProjBillingDefaults" }).settingValue ?? null)
    },
    cleanupSpec() {
        sys(() => {
            for (const link of ec.entity.find("mantle.work.effort.WorkEffortInvoice").condition("workEffortId", PROJECT).list()) {
                const invoice = ec.entity.find("mantle.account.invoice.Invoice").condition("invoiceId", link.invoiceId).one()
                if (invoice && invoice.statusId !== "InvoiceCancelled") call("update#mantle.account.invoice.Invoice", {
                    invoiceId: invoice.invoiceId,
                    lastUpdatedStamp: invoice.lastUpdatedStamp,
                    statusId: "InvoiceCancelled"
                })
            }
            for (const rate of ec.entity.find("mantle.humanres.rate.RateAmount").condition("workEffortId", PROJECT).list()) { rate.thruDate = rate.fromDate; rate.update() }
            // the SEC-BOS-101 feature's rates of no project: the shared, the other organization's and the one joe added
            const noProject = [made.rateShared, made.rateOther].filter(Boolean)
            for (const rate of ec.entity.find("mantle.humanres.rate.RateAmount").condition("workEffortId", null).condition("ratePurposeEnumId", "RaprClient").list())
                if (noProject.includes(rate.rateAmountId) || (rate.organizationPartyId === "ORG_ZIZI_SERVICES" && dec(rate.rateAmount) === "222.22")) rate.delete()
            const project = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortId", PROJECT).one()
            if (project) { project.statusId = "WeCancelled"; project.update() }
            call("mantle.work.ProjectPolicyServices.store#ProjectSetting", { organizationPartyId: "ORG_ZIZI_SERVICES", settingTypeId: "ProjBillingDefaults", settingValue: made.settings ?? "{}" })
        })
        ec.user.setEffectiveTime(null)
    },
})

feature("the demo: SUPP is unbilled for Brightwater, on Home and SUPP's header too; its draft invoice bills Joe's approved week, 40 h at 140 in a line, with the 10 entries behind it; Home's blocks", {
    when() {
        made.demoInvoiceId = sys(() => Array.from(ec.entity.find("mantle.work.effort.WorkEffortInvoice").condition("workEffortId", "SUPP").list())[0]?.invoiceId)
        const invoice = one("mantle.account.invoice.Invoice", {invoiceId: made.demoInvoiceId})
        // the day the list shows and finds it by: its book day, not the day of its time in the reader's zone
        const invoiceDay = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
            .bookDay(invoice.accountingDate, invoice.invoiceDate, invoice.fromPartyId)
        return {
            unbilled: render("apps/Projects/Billing/Unbilled", {rootWorkEffortId: "SUPP", clientPartyId: "BOSS_DEMO_BRIGHTWATER", list: "all"}),
            home: render("apps/Projects/Home", {}),
            header: sys(() => call("ironstone.projects.ProjectServices.get#ProjectHeader", { workEffortId: "SUPP" }).header),
            invoices: render("apps/Projects/Billing/Invoices", {rootWorkEffortId: "SUPP", clientPartyId: "BOSS_DEMO_BRIGHTWATER", list: "drafts", kind: "client",
                invoiceDate_period: "year", invoiceDate_poffset: "0", invoiceDate_pdate: invoiceDay, invoiceDate_from: invoiceDay, invoiceDate_thru: invoiceDay}),
            detail: render("apps/Projects/Billing/InvoiceDetail", { invoiceId: made.demoInvoiceId }),
            // a page of one invoice, with the page keys of rowList (Big-Reviews1 4.8)
            paged: sys(() => call("ironstone.projects.BillingServices.find#InvoiceRows", {list: "all", pageSize: 1})),
            invoice,
            time: sys(() => call("mantle.account.InvoiceServices.get#InvoiceTimeDetail", { invoiceId: made.demoInvoiceId })),
            joeHome: as("joe.developer", () => render("apps/Projects/Home", {})),
            // the code demo's !1 (made only in a binary with git)
            reviewMr: one("moqui.resource.GitMergeRequest", { repositoryId: "iron", mergeRequestNum: 1 }),
        }
    },
    then({ unbilled, home, header, invoices, detail, paged, invoice, time, joeHome, reviewMr }) {
        made.demoInvoiceId != null
        paged.rowList.length == 1 && paged.rowListPageSize == 1 && paged.rowListPageMaxIndex == paged.rowListCount - 1
        unbilled.status == 200 && !unbilled.broken
        unbilled.output.includes("IronStone support desk")
        unbilled.output.includes("Brightwater Dental Group")
        const queueReset = clearFindTarget(unbilled.output)
        queueReset?.list == "all" && !queueReset.rootWorkEffortId && !queueReset.clientPartyId
        home.status == 200 && !home.broken
        home.output.includes("Unbilled")
        // the manager charts with their tables (Reports)
        home.output.includes("Hours by project") && home.output.includes("Unbilled by client") && home.output.includes("HomeHoursByProject")
        home.output.includes("Brightwater Dental Group")
        // the allocation requests john.doe approves (Resources)
        home.output.includes("Allocation requests") && home.output.includes("Allocation · Acme customer portal")
        // the code demo's !1, john.doe asked to review (MergeRequests)
        home.output.includes("Reviews waiting on me")
        reviewMr == null || home.output.includes("ReviewsWaitingList") && home.output.includes("Expand and collapse rows")
        reviewMr == null || linkTo(home.output, "Code/MergeRequestDetail/Overview").includes("mergeRequestId=")
        /^\$[0-9,]+\.\d\d$/.test(header.unbilledText)
        invoices.output.includes(made.demoInvoiceId)
        invoices.output.includes("Drafts · ")
        const invoiceReset = clearFindTarget(invoices.output)
        const invoiceDateKeys = ["invoiceDate_period", "invoiceDate_poffset", "invoiceDate_pdate", "invoiceDate_from", "invoiceDate_thru"]
        invoiceReset?.list == "drafts" && !invoiceReset.rootWorkEffortId && !invoiceReset.clientPartyId && !invoiceReset.kind
        invoiceDateKeys.every(key => !invoiceReset[key])
        detail.status == 200 && !detail.broken
        detail.output.includes("$5,600.00")
        detail.output.includes("accounts@brightwater.example")
        // Print: a screen link to InvoicePrint beside it in html-print, in a new window (not a literal /apps URL, PPL-UI-001 class)
        linkTo(detail.output, "Billing/InvoicePrint").includes("renderMode=html-print") && linkTo(detail.output, "Billing/InvoicePrint").includes('target="_blank"')
        linkTo(detail.output, "Billing/InvoicePrint").includes("invoiceId=" + made.demoInvoiceId)
        invoice.statusId == "InvoiceInProcess" && invoice.toPartyId == "BOSS_DEMO_BRIGHTWATER" && invoice.settlementTermId == "Net30"
        dec(invoice.invoiceTotal) == "5600.00"
        time.entryList.length == 10
        time.entryList.every((entry) => entry.personName === "Joe Developer" && dec(entry.rate) === "140.00")
        !joeHome.output.includes("$5,600.00") && !/title="Unbilled"/.test(joeHome.output)
        !joeHome.output.includes("Hours by project") && !joeHome.output.includes("Unbilled by client")
        joeHome.output.includes("No review is waiting for you")
    },
})

feature("the invoice dialog refuses nothing selected, and a project with no client; joe.developer may not invoice or see what is unbilled", {
    when() {
        made.now = NOW
        ec.user.setEffectiveTime(NOW)
        sys(() => {
            call("mantle.work.ProjectServices.create#Project", { workEffortId: PROJECT, workEffortName: "Billing settings walk", ownerPartyId: "ORG_ZIZI_SERVICES", visibilityEnumId: "WevWorkGroup" })
            call("update#mantle.work.effort.WorkEffort", { workEffortId: PROJECT, statusId: "WeInProgress" })
            for (const [partyId, roleTypeId] of [["EX_JOHN_DOE", "ProjectManager"], ["ORG_ZIZI_JD", "Programmer"], ["ORG_ZIZI_SERVICES", "Vendor"]])
                call("create#mantle.work.effort.WorkEffortParty", { workEffortId: PROJECT, partyId, roleTypeId, fromDate: "2027-01-01 00:00:00", statusId: "WeptAssigned" })
            call("mantle.humanres.RateServices.create#RateAmount", { workEffortId: PROJECT, ratePurposeEnumId: "RaprClient", rateTypeEnumId: "RatpStandard", rateAmount: 120,
                rateCurrencyUomId: "USD", fromDate: "2027-07-01 00:00:00" })
        })
        as("joe.developer", () => sys(() => {
            for (const [day, hours, comments] of [[5, 4, "Ledger"], [6, 2.5, "Tax lines"], [7, 3, "Statements"]])
                call("mantle.work.TimeServices.store#TimeEntry", { partyId: "ORG_ZIZI_JD", workEffortId: PROJECT, fromDate: at(day, 9), thruDate: at(day, 9) + hours * 3600000,
                    hours, comments, rateTypeEnumId: "RatpStandard" })
            call("mantle.work.TimesheetServices.submit#Timesheet", { timesheetId: entries()[0].timesheetId })
        }))
        sys(() => call("mantle.work.TimesheetServices.approve#Timesheet", { timesheetId: entries()[0].timesheetId, recordRevision: call("mantle.work.TimesheetServices.get#TimesheetAccess", {timesheetId: entries()[0].timesheetId}).recordRevision }))
        const noClient = post("Billing/Unbilled/CreateInvoice/createInvoice", { workEffortId: PROJECT, timeEntryIds: entries().map((row) => row.timeEntryId), entryGrouping: "entry" })
        const unbilled = render("apps/Projects/Billing/Unbilled", { rootWorkEffortId: PROJECT })
        sys(() => {
            if (!ec.entity.find("mantle.party.Party").condition("partyId", "BIL_CLIENT").count()) {
                call("create#mantle.party.Party", { partyId: "BIL_CLIENT", partyTypeEnumId: "PtyOrganization" })
                call("create#mantle.party.Organization", { partyId: "BIL_CLIENT", organizationName: "Billing Spec Client" })
                call("create#mantle.party.PartyRole", { partyId: "BIL_CLIENT", roleTypeId: "Customer" })
            }
            call("create#mantle.work.effort.WorkEffortParty", { workEffortId: PROJECT, partyId: "BIL_CLIENT", roleTypeId: "Customer", fromDate: "2027-01-01 00:00:00" })
        })
        const noneSelected = post("Billing/Unbilled/CreateInvoice/createInvoice", { workEffortId: PROJECT, entryGrouping: "entry" })
        const joeSummary = as("joe.developer", () => sys(() => errorOf("mantle.work.ProjectBillingServices.create#ProjectInvoice", { workEffortId: PROJECT })))
        return { noClient, unbilled, noneSelected, joeSummary, invoiced: entries().filter((row) => row.invoiceId).length }
    },
    then({ noClient, unbilled, noneSelected, joeSummary, invoiced }) {
        noClient.errors.includes("The project has no client")
        unbilled.output.includes("No client")
        unbilled.output.includes("The project has no client")
        noneSelected.errors.includes("Select the time or the milestones to invoice")
        joeSummary.includes("Only those who manage money")
        invoiced == 0
    },
})

feature("a draft's header edited: Net 15 moves the due date; a line removed frees its time; the invoice cancelled frees the rest", {
    when() {
        const created = post("Billing/Unbilled/CreateInvoice/createInvoice", { workEffortId: PROJECT, timeEntryIds: entries().map((row) => row.timeEntryId), entryGrouping: "entry",
            settlementTermId: "Net30", invoiceDate: "2027-07-14" })
        made.invoiceId = sys(() => Array.from(ec.entity.find("mantle.work.effort.WorkEffortInvoice").condition("workEffortId", PROJECT).list())[0]?.invoiceId)
        const before = one("mantle.account.invoice.Invoice", { invoiceId: made.invoiceId })
        const edited = post("Billing/InvoiceDetail/updateHeader", { invoiceId: made.invoiceId, invoiceDate: "2027-07-14", settlementTermId: "Net15", referenceNumber: "PO-778",
            description: "July work", invoiceMessage: "Thank you." })
        const after = one("mantle.account.invoice.Invoice", { invoiceId: made.invoiceId })
        const seqId = entries().find((row) => row.comments === "Tax lines").invoiceItemSeqId
        const removed = post("Billing/InvoiceDetail/removeLine", { invoiceId: made.invoiceId, invoiceItemSeqId: seqId })
        const afterRemove = { invoice: one("mantle.account.invoice.Invoice", { invoiceId: made.invoiceId }), rows: entries() }
        const detail = render("apps/Projects/Billing/InvoiceDetail", { invoiceId: made.invoiceId })
        const cancelled = post("Billing/InvoiceDetail/changeStatus", { invoiceId: made.invoiceId, action: "cancel" })
        return { created, before, edited, after, removed, afterRemove, detail, cancelled, final: one("mantle.account.invoice.Invoice", { invoiceId: made.invoiceId }), rows: entries() }
    },
    then({ created, before, edited, after, removed, afterRemove, detail, cancelled, final, rows }) {
        created.errors == ""
        dec(before.invoiceTotal) == "1140.00"
        Math.round((Number(String(before.dueDate)) - Number(String(before.invoiceDate))) / 86400000) == 30
        edited.errors == ""
        after.settlementTermId == "Net15" && after.referenceNumber == "PO-778" && after.description == "July work"
        Math.round((Number(String(after.dueDate)) - Number(String(after.invoiceDate))) / 86400000) == 15
        removed.errors == ""
        dec(afterRemove.invoice.invoiceTotal) == "840.00"
        afterRemove.rows.find((row) => row.comments === "Tax lines").invoiceId == null
        detail.output.includes("PO-778")
        detail.output.includes("Thank you.")
        cancelled.errors == ""
        final.statusId == "InvoiceCancelled"
        rows.every((row) => row.invoiceId == null)
    },
})

feature("a rate edited (amount and thru) and ended; ended rates are listed on asking", {
    when() {
        const rate = sys(() => Array.from(ec.entity.find("mantle.humanres.rate.RateAmount").condition("workEffortId", PROJECT).list())[0])
        const edited = post("Billing/Rates/saveRate", { rateAmountId: rate.rateAmountId, fromDate: "2027-07-01", thruDate: "2027-12-31", rateAmount: "125.50" })
        const afterEdit = one("mantle.humanres.rate.RateAmount", { rateAmountId: rate.rateAmountId })
        const ended = post("Billing/Rates/endRate", { rateAmountId: rate.rateAmountId })
        // Which rate names the asked person under the user's filters: Joe's personal contact is not named (SEC-BOS-130)
        const list = render("apps/Projects/Billing/Rates", { rootWorkEffortId: PROJECT, whichPartyId: "BOSS_DEMO_PC_SAM" })
        const withEnded = render("apps/Projects/Billing/Rates", {rootWorkEffortId: PROJECT, showEnded: "Y", purpose: "RaprClient",
            rateTypeEnumId: "RatpStandard", effectiveOn: "2027-07-10"})
        return { edited, afterEdit, ended, list, withEnded, endedRate: one("mantle.humanres.rate.RateAmount", { rateAmountId: rate.rateAmountId }) }
    },
    then({ edited, afterEdit, ended, list, withEnded, endedRate }) {
        edited.errors == ""
        dec(afterEdit.rateAmount) == "125.50"
        afterEdit.thruDate != null
        ended.errors == ""
        Number(String(endedRate.thruDate)) <= NOW
        !list.output.includes("125.50")
        list.output.includes("Which rate")
        !list.output.includes("Sam Secret")
        withEnded.output.includes("125.50")
        withEnded.output.includes("Ended")
        const reset = clearFindTarget(withEnded.output)
        reset?.purpose == "RaprClient" && !reset.rootWorkEffortId && !reset.showEnded && !reset.rateTypeEnumId && !reset.effectiveOn
    },
})

feature("a rate finer than its currency keeps its digits when only its dates are edited; an invoice's line shows its currency's", {
    when() {
        const rateAmountId = sys(() => call("create#mantle.humanres.rate.RateAmount", { workEffortId: PROJECT, ratePurposeEnumId: "RaprClient", rateTypeEnumId: "RatpStandard",
            timePeriodUomId: "TF_hr", rateCurrencyUomId: "USD", rateAmount: 0.12345, fromDate: at(1, 0) }).rateAmountId)
        const rowOf = () => sys(() => Array.from(call(B + "find#RateRows", { ratePurposeEnumId: "RaprClient", rootWorkEffortId: PROJECT }).rowList))
            .find((row) => row.rateAmountId === rateAmountId)
        const row = rowOf()
        // the dialog posts the amount as it opened with it
        const edited = post("Billing/Rates/saveRate", { rateAmountId, fromDate: "2027-07-01", thruDate: "2027-12-31", rateAmount: row.amountValue })
        const stored = one("mantle.humanres.rate.RateAmount", { rateAmountId })
        const invoiceId = "BIL_KWD"
        sys(() => {
            ec.entity.find("mantle.humanres.rate.RateAmount").condition({ rateAmountId }).deleteAll()
            call("create#mantle.account.invoice.Invoice", { invoiceId, invoiceTypeEnumId: "InvoiceSales", statusId: "InvoiceInProcess", fromPartyId: "ORG_ZIZI_SERVICES",
                toPartyId: "BIL_CLIENT", invoiceDate: at(14, 9), currencyUomId: "KWD" })
            call("create#mantle.account.invoice.InvoiceItem", { invoiceId, invoiceItemSeqId: "01", itemTypeEnumId: "ItemServiceProduct", quantity: 3, amount: 0.375 })
            call("create#mantle.work.effort.WorkEffortInvoice", { workEffortId: PROJECT, invoiceId })
        })
        const { detail } = sys(() => call(B + "get#InvoiceDetail", { invoiceId }))
        return { row, edited, stored, detail }
    },
    then({ row, edited, stored, detail }) {
        row.amountValue == "0.12345"
        edited.errors == ""
        stored.thruDate != null
        toDecimal(stored.rateAmount).eq(toDecimal("0.12345"))
        detail.itemRows[0].totalText.includes("1.125")
    },
})

feature("the billing settings saved and shown again", {
    when() {
        const saved = post("Settings/Billing/saveDefaults", { billingBasis: "Milestones", invoiceGrouping: "OneLine", timeDetail: "N", shareHours: "Y", settlementTermId: "Net15",
            workerInvoicing: "ByProject" })
        const page = render("apps/Projects/Settings/Billing", {})
        const stored = sys(() => call("mantle.work.ProjectPolicyServices.get#ProjectSetting", { organizationPartyId: "ORG_ZIZI_SERVICES", settingTypeId: "ProjBillingDefaults" }).setting)
        const grouping = sys(() => call("ironstone.projects.BillingServices.get#InvoiceDraft", { workEffortId: PROJECT }).draft.entryGrouping)
        return { saved, page, stored, grouping }
    },
    then({ saved, page, stored, grouping }) {
        saved.errors == ""
        page.status == 200 && !page.broken
        page.output.includes("Billing defaults")
        stored.billingBasis == "Milestones" && stored.invoiceGrouping == "OneLine" && stored.timeDetail == false && stored.shareHours == true
        stored.settlementTermId == "Net15" && stored.workerInvoicing == "ByProject"
        // the project's grouping follows the organization's when it has none of its own
        grouping == "all"
    },
})

feature("a narrow project billing editor sends only a linked visible invoice without general invoice read authority", {
    when() {
        ec.resource.xslFoTransform("<html><body>Project delivery</body></html>", null, null, "application/pdf")
        const capture = ec.factory.getTool("MailCapture")
        const username = "billing.delivery.manager"
        const partyId = "BIL_DELIVERY_PM"
        const projectId = "BILDEL"
        const hiddenProjectId = "BILHID"
        const invoiceIds = []
        const templateServer = one("moqui.basic.email.EmailTemplate", {emailTemplateId: "BOSS_PROJECT_INVOICE"}).emailServerId
        sys(() => {
            call("create#moqui.basic.email.EmailServer", {
                emailServerId: "BIL_DELIVERY_SMTP",
                smtpHost: "127.0.0.1",
                smtpPort: "9",
                smtpStartTls: "N",
                smtpSsl: "N"
            })
            call("update#moqui.basic.email.EmailTemplate", {
                emailTemplateId: "BOSS_PROJECT_INVOICE",
                emailServerId: "BIL_DELIVERY_SMTP"
            })
            call("create#mantle.party.Party", {partyId, partyTypeEnumId: "PtyPerson", ownerPartyId: "ORG_ZIZI_SERVICES"})
            call("create#mantle.party.Person", {partyId, firstName: "Billing", lastName: "Delivery manager"})
            call("create#mantle.party.PartyRelationship", {
                partyRelationshipId: partyId,
                relationshipTypeEnumId: "PrtAgent",
                fromPartyId: partyId,
                toPartyId: "ORG_ZIZI_SERVICES",
                fromDate: 0
            })
            call("create#moqui.security.UserAccount", {
                userId: partyId,
                username,
                partyId,
                currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394",
                passwordHashType: "SHA"
            })
            for (const userGroupId of ["BOSS_USERS", "BOSS_PROJECT_MANAGER"])
                call("create#moqui.security.UserGroupMember", {userId: partyId, userGroupId, fromDate: 0})
            for (const [workEffortId, visible] of [
                [projectId, true],
                [hiddenProjectId, false]
            ]) {
                call("mantle.work.ProjectServices.create#Project", {
                    workEffortId,
                    workEffortName: "Delivery scope " + workEffortId,
                    visibilityEnumId: "WevWorkGroup"
                })
                call("update#mantle.work.effort.WorkEffort", {workEffortId, ownerPartyId: "ORG_ZIZI_SERVICES"})
                for (const [memberId, roleTypeId] of [
                    ["ORG_ZIZI_SERVICES", "Vendor"],
                    ["ORG_ACME", "Customer"]
                ].concat(visible ? [[partyId, "ProjectManager"]] : []))
                    call("create#mantle.work.effort.WorkEffortParty", {
                        workEffortId,
                        partyId: memberId,
                        roleTypeId,
                        fromDate: 0,
                        statusId: "WeptAssigned"
                    })
                const invoiceId = call("create#mantle.account.invoice.Invoice", {
                    invoiceTypeEnumId: "InvoiceSales",
                    statusId: "InvoiceFinalized",
                    fromPartyId: "ORG_ZIZI_SERVICES",
                    toPartyId: "ORG_ACME",
                    currencyUomId: "USD",
                    invoiceDate: ec.user.nowTimestamp
                }).invoiceId
                invoiceIds.push(invoiceId)
                call("create#mantle.account.invoice.InvoiceItem", {
                    invoiceId,
                    itemTypeEnumId: "ItemTimeEntry",
                    description: "Project delivery control",
                    quantity: 1,
                    amount: 25
                })
                call("create#mantle.work.effort.WorkEffortInvoice", {workEffortId, invoiceId})
            }
        })
        const invoiceId = invoiceIds[0]
        const hiddenInvoiceId = invoiceIds[1]
        const send = "ironstone.projects.BillingServices.send#Invoice"
        // The print screen and delivery callback both need the initiating user's Projects grant.
        const sendAs = (user, parameters) => as(user, () => ec.artifactExecution.runAsUser(
            "component://mr-boss/screen/Projects.xml", () => errorOf(send, parameters)))
        const request = {invoiceId, toAddresses: "project.delivery@example.invalid", note: "Local project delivery control"}
        capture.enable()
        capture.clear()
        try {
            // Direct service calls have no Projects screen parent; disable only artifact authz, never the domain guards.
            // Mantle's own projectBilling refusals (generic read, hidden project, custom template or screen) are
            // tested in mr-mantle ProjectInvoiceOutput; here only the BOSS send.
            const denied = as(username, () =>
                sys(() => ({
                    hiddenSend: errorOf(send, Object.assign({}, request, {invoiceId: hiddenInvoiceId})),
                }))
            )
            const memberSend = sendAs("joe.developer", request)
            const clientSend = sendAs("sheldon.acme", request)
            const beforeSend = one("mantle.account.invoice.Invoice", {invoiceId}).statusId
            const sendError = sendAs(username, request)
            // the send's deliveries are attempted once it commits, in the service worker pool
            const drained = ec.factory.waitWorkerPoolEmpty(50)
            const issued = sys(() =>
                Array.from(
                    ec.entity
                        .find("mantle.record.RecordContent")
                        .condition("recordEntityName", "mantle.account.invoice.Invoice")
                        .condition("recordId", invoiceId)
                        .condition("isImmutable", "Y")
                        .list()
                )
            )
            return {
                denied,
                memberSend,
                clientSend,
                beforeSend,
                sendError,
                drained,
                message: capture.last(),
                mailCount: capture.count(),
                invoiceId,
                afterSend: one("mantle.account.invoice.Invoice", {invoiceId}).statusId,
                hiddenState: one("mantle.account.invoice.Invoice", {invoiceId: hiddenInvoiceId}).statusId,
                issuedCount: issued.length,
                pdfSize: issued.length ? sys(() => ec.resource.getLocationReference(issued[0].contentLocation).getSize()) : 0
            }
        } finally {
            capture.reset()
            sys(() => {
                call("update#moqui.basic.email.EmailTemplate", {
                    emailTemplateId: "BOSS_PROJECT_INVOICE",
                    emailServerId: templateServer
                })
                for (const invoiceId of invoiceIds)
                    call("update#mantle.account.invoice.Invoice", {
                        invoiceId,
                        lastUpdatedStamp: one("mantle.account.invoice.Invoice", {invoiceId}).lastUpdatedStamp,
                        statusId: "InvoiceCancelled"
                    })
                for (const workEffortId of [projectId, hiddenProjectId])
                    call("update#mantle.work.effort.WorkEffort", {workEffortId, statusId: "WeCancelled"})
            })
        }
    },
    then({
        denied,
        memberSend,
        clientSend,
        beforeSend,
        sendError,
        drained,
        message,
        mailCount,
        invoiceId,
        afterSend,
        hiddenState,
        issuedCount,
        pdfSize
    }) {
        denied.hiddenSend.includes("not available")
        memberSend.includes("not available")
        clientSend.includes("not authorized for AT_SERVICE [ironstone.projects.BillingServices.send#Invoice]")
        beforeSend == "InvoiceFinalized"
        sendError == ""
        drained == true
        afterSend == "InvoiceSent"
        hiddenState == "InvoiceFinalized"
        mailCount == 1
        message.toList.join() == "project.delivery@example.invalid"
        message.attachmentNames.join() == "Invoice-" + invoiceId + ".pdf"
        issuedCount == 1 && pdfSize > 100
    }
})

feature("a project invoice prints whole for who issues it, and as they see it for others on the project", {
    when() {
        const projectId = "BILPRT", keptId = "BILPRK"
        const people = {issuer: ["ORG_ZIZI_SERVICES", "BOSS_PROJECT_MANAGER"], viewer: ["ORG_ZIZI_SERVICES", "BIL_PRINT_MONEY"], elsewhere: ["ORG_ZIZI_RETAIL", "BOSS_PROJECT_MANAGER"]}
        const idOf = kind => "BIL_PRINT_" + kind.toUpperCase()
        let invoiceId
        sys(() => {
            // manages money, and edits no receivable
            call("create#moqui.security.UserGroup", {userGroupId: "BIL_PRINT_MONEY", description: "Billing print money"})
            call("create#moqui.security.UserGroupPermission", {userGroupId: "BIL_PRINT_MONEY", userPermissionId: "TIME_ENTRY_RATE", fromDate: 0})
            for (const [kind, [toPartyId, groupId]] of Object.entries(people)) {
                const partyId = idOf(kind)
                call("create#mantle.party.Party", {partyId, partyTypeEnumId: "PtyPerson", ownerPartyId: toPartyId})
                call("create#mantle.party.Person", {partyId, firstName: "Print", lastName: kind})
                call("create#mantle.party.PartyRelationship", {relationshipTypeEnumId: "PrtAgent", fromPartyId: partyId, toPartyId, fromDate: 0})
                call("create#moqui.security.UserAccount", {userId: partyId, username: partyId, partyId,
                    currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394", passwordHashType: "SHA"})
                for (const userGroupId of ["BOSS_USERS", groupId]) call("create#moqui.security.UserGroupMember", {userId: partyId, userGroupId, fromDate: 0})
            }
            for (const [workEffortId, workEffortName, members] of [[projectId, "Print scope seen", Object.keys(people)], [keptId, "Print scope kept", []]]) {
                call("mantle.work.ProjectServices.create#Project", {workEffortId, workEffortName, visibilityEnumId: "WevWorkGroup"})
                call("update#mantle.work.effort.WorkEffort", {workEffortId, ownerPartyId: "ORG_ZIZI_SERVICES"})
                for (const [partyId, roleTypeId] of [["ORG_ZIZI_SERVICES", "Vendor"], ["ORG_ACME", "Customer"], ...members.map(kind => [idOf(kind), "ProjectManager"])])
                    call("create#mantle.work.effort.WorkEffortParty", {workEffortId, partyId, roleTypeId, fromDate: 0, statusId: "WeptAssigned"})
            }
            invoiceId = call("create#mantle.account.invoice.Invoice", {invoiceTypeEnumId: "InvoiceSales", statusId: "InvoiceFinalized", fromPartyId: "ORG_ZIZI_SERVICES",
                toPartyId: "ORG_ACME", currencyUomId: "USD", invoiceDate: ec.user.nowTimestamp}).invoiceId
            const {invoiceItemSeqId} = call("create#mantle.account.invoice.InvoiceItem", {invoiceId, itemTypeEnumId: "ItemTimeEntry", description: "Print", quantity: 2, amount: 25})
            for (const workEffortId of [projectId, keptId]) {
                call("create#mantle.work.effort.WorkEffortInvoice", {workEffortId, invoiceId})
                call("create#mantle.work.time.TimeEntry", {partyId: idOf("issuer"), workEffortId, hours: 1, fromDate: at(6, 9), thruDate: at(6, 10),
                    clientHourRate: 25, rateTypeEnumId: "RatpStandard", hasModifiedRates: "Y", invoiceId, invoiceItemSeqId})
            }
        })
        try {
            return Object.fromEntries(Object.keys(people).map(kind => [kind, as(idOf(kind), () => sys(() => {
                const html = String(call("ironstone.projects.BillingServices.get#InvoicePrint", {invoiceId}).printHtml)
                return [html.includes("Print scope seen"), html.includes("Print scope kept"), html.includes("Other work")]
            }))]))
        } finally {
            sys(() => {
                call("update#mantle.account.invoice.Invoice", {invoiceId, statusId: "InvoiceCancelled",
                    lastUpdatedStamp: one("mantle.account.invoice.Invoice", {invoiceId}).lastUpdatedStamp})
                for (const workEffortId of [projectId, keptId]) call("update#mantle.work.effort.WorkEffort", {workEffortId, statusId: "WeCancelled"})
            })
        }
    },
    then({issuer, viewer, elsewhere}) {
        issuer == [true, true, false]
        viewer == [true, false, true]
        elsewhere == [true, false, true]
    }
})

feature("an employee's own pay rate is ended, and their own time's worker rate set, by another payroll editor", {
    when() {
        const password = "Lantern-quartz-41!"
        const RATE = "mantle.humanres.rate.RateAmount"
        const rita = sys(() => {
            const partyId = call("mantle.party.PartyServices.create#Person", { firstName: "Rita", lastName: "Payroll" }).partyId
            call("create#mantle.party.PartyRelationship", { relationshipTypeEnumId: "PrtEmployee", fromPartyId: partyId, fromRoleTypeId: "Employee",
                toPartyId: "ORG_ZIZI_SERVICES", toRoleTypeId: "OrgEmployer", fromDate: "2020-01-01 00:00:00" })
            const userId = call("mantle.party.PartyServices.create#PartyUserAccount", { partyId, emailAddress: "rita.payroll@example.com",
                username: "rita.payroll", newPassword: password, newPasswordVerify: password, timeZone: "America/Chicago" }).userId
            call("create#moqui.security.UserGroupMember", { userGroupId: "ADMIN", userId, fromDate: "2020-01-01 00:00:00" })
            const rate = (workEffortId) => call("create#" + RATE, { ratePurposeEnumId: "RaprVendor", rateTypeEnumId: "RatpStandard", partyId, workEffortId,
                timePeriodUomId: "TF_hr", rateCurrencyUomId: "USD", rateAmount: 50, fromDate: "2020-01-01 00:00:00" }).rateAmountId
            const timeEntryId = call("create#mantle.work.time.TimeEntry", { partyId, workEffortId: PROJECT, hours: 1, fromDate: at(13, 9), thruDate: at(13, 10),
                rateTypeEnumId: "RatpStandard", vendorHourRate: 50, comments: "Rita's hour" }).timeEntryId
            return { userId, project: rate(PROJECT), general: rate(null), timeEntryId }
        })
        const attempt = () => sys(() => ({
            project: errorOf("ironstone.projects.ProjectServices.end#ProjectRate", { workEffortId: PROJECT, rateAmountId: rita.project }),
            general: errorOf("ironstone.projects.BillingServices.end#Rate", { rateAmountId: rita.general }),
            time: errorOf("ironstone.projects.TimeServices.store#TimeEntryRates", { timeEntryId: rita.timeEntryId, vendorHourRate: "55" }),
            client: errorOf("ironstone.projects.TimeServices.store#TimeEntryRates", { timeEntryId: rita.timeEntryId, clientHourRate: "110", vendorHourRate: "50" }),
        }))
        const changes = () => sys(() => Array.from(call("ironstone.projects.BillingServices.find#RateRows", { ratePurposeEnumId: "RaprVendor" }).rowList || []))
            .find((row) => row.rateAmountId === rita.general)?.canChange
        const canEnd = () => sys(() => Array.from(call("ironstone.projects.ProjectServices.get#ProjectRates", { workEffortId: PROJECT }).rateList || []))
            .find((row) => row.rateAmountId === rita.project)?.canEnd
        login("rita.payroll", password)
        ec.user.setEffectiveTime(NOW)
        let own
        try { own = { ...attempt(), offered: [changes(), canEnd()] } } finally { login("john.doe"); ec.user.setEffectiveTime(NOW) }
        const kept = [rita.project, rita.general].map((rateAmountId) => one(RATE, { rateAmountId }).thruDate)
        const other = { offered: [changes(), canEnd()], ...attempt() }
        const out = { own, kept, other, ended: [rita.project, rita.general].map((rateAmountId) => one(RATE, { rateAmountId }).thruDate != null),
            time: one("mantle.work.time.TimeEntry", { timeEntryId: rita.timeEntryId }) }
        sys(() => {
            call("delete#mantle.work.time.TimeEntry", { timeEntryId: rita.timeEntryId })
            ec.entity.find("moqui.security.UserGroupMember").condition({ userGroupId: "ADMIN", userId: rita.userId }).deleteAll()
        })
        return out
    },
    then({ own, kept, other, ended, time }) {
        [own.project, own.general, own.time].every((error) => error.includes("another payroll editor"))
        own.client == "" && dec(time.clientHourRate) == "110.00"
        own.offered == [false, false]
        kept == [null, null]
        other.project == "" && other.general == "" && other.time == ""
        other.offered == [true, true]
        ended == [true, true]
    },
})

// SEC-BOS-101: a rate of no project is an organization's, or shared by every organization; a Projects manager of one organization
// (joe.developer, of Biziwork Services, made one for the moment) lists only those of their own and the shared ones, adds one for their
// own organization, and neither changes a shared one nor ends another organization's
feature("a Projects manager's rates of no project are their organization's; a shared one is an administrator's and another's not theirs (SEC-BOS-101)", {
    when() {
        const rate = (rateAmount, organizationPartyId) => sys(() => call("create#mantle.humanres.rate.RateAmount", { ratePurposeEnumId: "RaprClient",
            rateTypeEnumId: "RatpStandard", timePeriodUomId: "TF_hr", rateCurrencyUomId: "USD", rateAmount, organizationPartyId, fromDate: at(1, 0) }).rateAmountId)
        made.rateShared = rate(333.33, null)
        made.rateOther = rate(444.44, "ORG_ZIZI_HR")
        sys(() => call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD", fromDate: 0 }))
        try {
            return as("joe.developer", () => {
                const editShared = post("Billing/Rates/saveRate", { rateAmountId: made.rateShared, rateAmount: "1" })
                const endOther = post("Billing/Rates/endRate", { rateAmountId: made.rateOther })
                const created = post("Billing/Rates/saveRate", { ratePurposeEnumId: "RaprClient", newRateTypeEnumId: "RatpStandard", rateAmount: "222.22",
                    fromDate: "2027-07-01" })
                const rows = sys(() => Array.from(call("ironstone.projects.BillingServices.find#RateRows", { ratePurposeEnumId: "RaprClient" }).rowList || []))
                return { editShared, endOther, created, rows }
            })
        } finally {
            sys(() => ec.entity.find("moqui.security.UserGroupMember").condition({ userGroupId: "BOSS_PROJECT_MANAGER", userId: "ORG_ZIZI_JD" }).deleteAll())
        }
    },
    then({ editShared, endOther, created, rows }) {
        editShared.errors.includes("shared by every organization")
        dec(one("mantle.humanres.rate.RateAmount", { rateAmountId: made.rateShared }).rateAmount) == "333.33"
        endOther.errors.includes("is not available")
        one("mantle.humanres.rate.RateAmount", { rateAmountId: made.rateOther }).thruDate == null
        created.errors == ""
        rows.some((row) => row.rateAmountId === made.rateShared && row.canChange === false && row.projectName === "Any project, every organization")
        !rows.some((row) => row.rateAmountId === made.rateOther)
        rows.some((row) => row.organizationPartyId === "ORG_ZIZI_SERVICES" && row.amountValue === "222.22" && row.canChange)
    },
})
