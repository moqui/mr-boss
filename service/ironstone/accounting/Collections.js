// Screen context for collections, credit and recurring invoices: the Collections work list, the reminder runs, the
// collection policies, the recurring schedules with the recurring orders and their job, the Accounting Today items and the
// drop-downs these screens use. Mantle's CollectionServices, CreditServices and RecurringInvoiceServices own every change
// and its authorization; this reads after the Accounting access check and shapes rows for the screens.
// hemp: mr-boss:outline/Collections
const lib = ec.resource.script("component://mr-boss/service/ironstone/accounting/AccountingLib.js")
const {policy, array, money} = lib
const appAccess = ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")
const OPEN_INVOICE_STATUSES = ec.resource.script("component://mr-mantle/service/mantle/ledger/InvoiceBalances.js").openStatuses
// a timestamp's day in the organization's zone
const stampDay = (value, org) => (value == null || value === "" ? "" : policy.lib.bookDay(null, value, org))
const calendarDay = value => (value == null || value === "" ? "" : policy.calendarDateText(value))
const inIds = (entity, field, ids, conditions = {}) =>
    ids.length ? array(policy.find(entity, conditions).condition(field, "in", ids).list()) : []
const readsReceivables = scope => ["arRead", "reportRead", "admin", "systemAdmin"].some(name => scope.capabilities[name])
const readsPayables = scope => ["apRead", "reportRead", "admin", "systemAdmin"].some(name => scope.capabilities[name])
// the side of schedules, by id (RecurringInvoices.js billsCustomer): true for a customer's, false for a supplier's bill
function customerSchedules(scheduleRows) {
    const {billsCustomer} = ec.resource.script("component://mr-mantle/service/mantle/account/RecurringInvoices.js")
    const templateIds = [...new Set(scheduleRows.map(row => row.templateInvoiceId).filter(Boolean))]
    const templates = new Map(inIds("mantle.account.invoice.Invoice", "invoiceId", templateIds).map(row => [row.invoiceId, row]))
    return Object.fromEntries(
        scheduleRows.map(row => [row.invoiceScheduleId, billsCustomer(row, templates.get(row.templateInvoiceId))])
    )
}
// the organizations' schedules that are a supplier's bill, which are left out for a reader who has no payables
function hiddenScheduleIds(scope, organizationPartyIds) {
    if (readsPayables(scope)) return []
    const sides = customerSchedules(inIds("mantle.account.invoice.InvoiceSchedule", "organizationPartyId", organizationPartyIds))
    return Object.keys(sides).filter(invoiceScheduleId => !sides[invoiceScheduleId])
}
const bucketLabels = {
    current: ec.l10n.localize("Not yet due"),
    d30: ec.l10n.localize("1–30 days"),
    d60: ec.l10n.localize("31–60 days"),
    d90: ec.l10n.localize("61–90 days"),
    over: ec.l10n.localize("Over 90 days")
}
const promiseColors = {open: "primary", kept: "positive", broken: "negative", cancelled: "grey-7"}

function receivableScope(parameters) {
    const scope = lib.access(parameters)
    if (!readsReceivables(scope)) appAccess.denied("PERMISSION_DENIED: Receivables read authority is required")
    return Object.assign(scope, {organizationPartyId: policy.organization(parameters).organizationPartyId})
}

// The overdue customers of the organization, a page at a time (Mantle's find#CollectionWork, which ages them as dunning and
// the credit check do and filters by customer, collector, bucket, dispute and promise state), shaped for the screen.
function work(parameters) {
    const scope = receivableScope(parameters)
    const org = scope.organizationPartyId
    const found = policy.call("mantle.account.CollectionServices.find#CollectionWork", {
        organizationPartyId: org,
        customerPartyId: parameters.customerPartyId || null,
        collectorPartyId: parameters.collectorPartyId || null,
        bucket: parameters.bucket || null,
        disputed: parameters.disputed || null,
        promiseState: parameters.promiseState || null,
        pageIndex: parameters.pageIndex,
        pageSize: parameters.pageSize
    })
    const workRows = array(found.workRows).map(row => {
        const promise = row.promise
        return Object.assign({}, row, {
            bucketText: bucketLabels[row.bucket],
            lastContactText: row.lastContactDate ? policy.dateText(row.lastContactDate) : "",
            nextActionText: row.nextActionName ? row.nextActionName + " · " + (row.nextActionDueDay || "") : "",
            promiseState: promise?.state || "none",
            promiseText: promise
                ? promise.stateText + " · " + money(promise.amount, promise.currencyUomId) + " by " + promise.promisedDateText
                : "",
            promiseColor: promiseColors[promise?.state] || "grey-7",
            customerParameters: {organizationPartyId: org, customerPartyId: row.customerPartyId},
            dialogKey: row.customerPartyId + "_" + row.currencyUomId
        })
    })
    const page = {
        recordCount: found.workRowsCount,
        pageSize: found.workRowsPageSize,
        pageIndex: found.workRowsPageIndex,
        pageMaxIndex: found.workRowsPageMaxIndex,
        pageRangeLow: found.workRowsPageRangeLow,
        pageRangeHigh: found.workRowsPageRangeHigh
    }
    return Object.assign(lib.paging(page, "workRows"), {
        workRows,
        incomplete: !!found.incomplete,
        workCapabilities: {canEdit: !!(scope.capabilities.arEdit || scope.capabilities.admin)}
    })
}

// The organization's reminder runs, newest first, with their counts.
function dunningRuns(parameters) {
    const scope = receivableScope(parameters)
    const org = scope.organizationPartyId
    const query = () => policy.find("mantle.account.invoice.DunningRun", {organizationPartyId: org})
    const page = policy.lib.page(query().orderBy("-createdDate,-dunningRunId"), parameters, "runs", query().count())
    const runs = array(page.rows)
    const notices = inIds(
        "mantle.account.invoice.DunningNotice",
        "dunningRunId",
        runs.map(row => row.dunningRunId)
    )
    const count = (run, statusId) => notices.filter(row => row.dunningRunId === run && row.statusId === statusId).length
    const colors = {DrnPreview: "primary", DrnPartial: "warning", DrnSent: "positive"}
    const levels = array(
        policy
            .find("mantle.account.invoice.DunningLevel", {organizationPartyId: org})
            .condition(ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", ec.user.nowTimestamp))
            .list()
    )
    return Object.assign(lib.paging(page, "runs"), {
        runs: runs.map(row =>
            Object.assign(policy.display(row), {
                asOfDateText: calendarDay(row.asOfDate),
                statusText: lib.statusText(row.statusId),
                statusColor: colors[row.statusId] || "grey-7",
                countsText:
                    count(row.dunningRunId, "DntSent") +
                    " sent, " +
                    count(row.dunningRunId, "DntPending") +
                    " to send, " +
                    count(row.dunningRunId, "DntFailed") +
                    " failed, " +
                    count(row.dunningRunId, "DntExcluded") +
                    " left out",
                runParameters: {organizationPartyId: org, dunningRunId: row.dunningRunId}
            })
        ),
        hasLevels: levels.length > 0,
        dunningCapabilities: {
            canSend: !!(scope.capabilities.arEdit || scope.capabilities.admin),
            admin: !!scope.capabilities.admin
        }
    })
}

// The organization's dunning levels in effect and its default credit policy, for the finance admin.
function policies(parameters) {
    const scope = lib.access(parameters)
    if (!scope.capabilities.admin && !scope.capabilities.systemAdmin)
        appAccess.denied("PERMISSION_DENIED: Finance administration is required")
    const org = policy.organization(parameters).organizationPartyId
    const dated = ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
    const templates = Object.fromEntries(
        array(policy.find("moqui.basic.email.EmailTemplate").list()).map(row => [row.emailTemplateId, row.description])
    )
    const levels = array(
        policy
            .find("mantle.account.invoice.DunningLevel", {organizationPartyId: org})
            .condition(dated)
            .orderBy("daysOverdueFrom")
            .list()
    ).map(row =>
        Object.assign(policy.display(row), {
            templateText: templates[row.emailTemplateId] || row.emailTemplateId,
            excludeDisputedText: row.excludeDisputed === "N" ? "Included" : "Left out",
            dialogKey: row.dunningLevelId
        })
    )
    const defaults = array(
        policy
            .find("mantle.account.billing.CustomerCreditPolicy", {organizationPartyId: org})
            .condition("customerPartyId", "is-null", null)
            .condition(dated)
            .orderBy("-fromDate")
            .limit(1)
            .list()
    ).map(row => policy.display(row))
    const preference = policy.preference(org)
    return {
        levels,
        creditDefaults: defaults[0] || {currencyUomId: preference.baseCurrencyUomId || null, actionEnumId: "CpaHold"},
        hasCreditDefaults: defaults.length > 0
    }
}

// The organization's invoice schedules with their next day, last invoice and failure (a supplier bill's for a payables reader
// only); the recurring sales orders with their last copy and invoice; and the last run of the create_RecurringOrders job.
function schedules(parameters) {
    const scope = receivableScope(parameters)
    const org = scope.organizationPartyId
    const hiddenIds = hiddenScheduleIds(scope, [org])
    const query = () => {
        let found = policy.find("mantle.account.invoice.InvoiceSchedule", {organizationPartyId: org})
        if (parameters.statusId) found = found.condition("statusId", parameters.statusId)
        if (hiddenIds.length) found = found.condition("invoiceScheduleId", "not-in", hiddenIds)
        return found
    }
    const page = policy.lib.page(query().orderBy("nextDate,invoiceScheduleId"), parameters, "schedules", query().count())
    const list = array(page.rows)
    const ids = list.map(row => row.invoiceScheduleId)
    const occurrences = inIds("mantle.account.invoice.InvoiceScheduleOccurrence", "invoiceScheduleId", ids)
    const names = policy.lib.partyNames(list.map(row => row.partyId))
    const templates = Object.fromEntries(
        inIds(
            "mantle.account.invoice.InvoiceAndOrganization",
            "invoiceId",
            list.map(row => row.templateInvoiceId),
            {organizationPartyId: org}
        ).map(row => [row.invoiceId, row])
    )
    const sides = customerSchedules(list)
    const intervals = {TF_wk: ["week", "weeks"], TF_mon: ["month", "months"], TF_yr: ["year", "years"]}
    const colors = {IschActive: "positive", IschPaused: "warning", IschEnded: "grey-7"}
    const scheduleRows = list.map(row => {
        const own = occurrences
            .filter(item => item.invoiceScheduleId === row.invoiceScheduleId)
            .sort((a, b) => calendarDay(b.occurrenceDate).localeCompare(calendarDay(a.occurrenceDate)))
        const last = own.find(item => item.statusId === "IsoGenerated")
        const failed = own.find(item => item.statusId === "IsoFailed")
        const template = templates[row.templateInvoiceId]
        const receivable = sides[row.invoiceScheduleId]
        const quantity = Number(row.intervalQuantity || 1)
        const unit = intervals[row.intervalUomId] || [row.intervalUomId, row.intervalUomId]
        return Object.assign(policy.display(row), {
            partyName: names[row.partyId] || row.partyId,
            directionText: receivable ? "Customer invoice" : "Supplier bill",
            cadenceText: "Every " + (quantity === 1 ? unit[0] : quantity + " " + unit[1]),
            nextDateText: row.statusId === "IschEnded" ? "" : calendarDay(row.nextDate),
            lastInvoiceId: last?.invoiceId || null,
            lastInvoiceText: last ? last.invoiceId + " · " + calendarDay(last.occurrenceDate) : "",
            lastInvoiceParameters: last ? {organizationPartyId: org, recordId: last.invoiceId} : {},
            lastInvoicePath: receivable ? "Receivables/InvoiceDetail" : "Payables/BillDetail",
            failureText: failed ? calendarDay(failed.occurrenceDate) + ": " + (failed.errorMessage || "") : "",
            statusText: lib.statusText(row.statusId),
            statusColor: colors[row.statusId] || "grey-7",
            // the amount of a template that is still of the schedule's side
            amountText: template && (template.direction === "receivable") === receivable ? money(template.invoiceTotal, template.currencyUomId) : "",
            canPause: row.statusId === "IschActive",
            canResume: row.statusId === "IschPaused",
            dialogKey: row.invoiceScheduleId
        })
    })
    // the organization's recurring orders: a base read with its recurrence (OrderHeaderAndRecurrence, the order's filtered
    // view; OrderRecurrence is Mantle's extension of the order, K5), its customer from its first part
    const bases = array(
        policy
            .find("mantle.order.OrderHeaderAndRecurrence", {organizationPartyId: org})
            .condition("recurCronExpression", "is-not-null", null)
            .orderBy("orderId")
            .limit(100)
            .list()
    )
    const baseParts = inIds(
        "mantle.order.OrderPart",
        "orderId",
        bases.map(row => row.orderId)
    )
    const orders = bases.map(row => ({
        orderId: row.orderId,
        customerPartyId:
            baseParts
                .filter(part => part.orderId === row.orderId)
                .sort((a, b) => String(a.orderPartSeqId).localeCompare(String(b.orderPartSeqId)))[0]?.customerPartyId || null,
        grandTotal: row.grandTotal,
        currencyUomId: row.currencyUomId,
        statusId: row.statusId,
        recurCronExpression: row.recurCronExpression,
        recurAutoInvoice: row.recurAutoInvoice,
        lastOrderedDate: row.lastOrderedDate
    }))
    const orderNames = policy.lib.partyNames(orders.map(row => row.customerPartyId))
    const clones = inIds(
        "mantle.order.OrderHeader",
        "parentOrderId",
        orders.map(row => row.orderId)
    )
    const billings = inIds(
        "mantle.order.OrderItemBilling",
        "orderId",
        clones.map(row => row.orderId)
    )
    // a Shop contract's base: its renewals are invoiced by the store with their payment (impl-sales follow-up 2)
    const shopBaseIds = inIds(
        "mantle.product.subscription.StoreRecurringContract",
        "baseOrderId",
        orders.map(row => row.orderId)
    ).map(row => row.baseOrderId)
    const orderRows = orders.map(row => {
        const copy = clones
            .filter(clone => clone.parentOrderId === row.orderId)
            .sort((a, b) => policy.ms(b.entryDate || b.orderDate) - policy.ms(a.entryDate || a.orderDate))[0]
        const billing = copy ? billings.find(item => item.orderId === copy.orderId) : null
        return {
            orderId: row.orderId,
            customerName: orderNames[row.customerPartyId] || row.customerPartyId,
            recurrenceText: row.recurCronExpression,
            // auto-invoice bills each order made once it is approved, by the job or later by a person (impl-sales follow-up 2)
            autoInvoiceText: shopBaseIds.includes(row.orderId)
                ? ec.l10n.localize("Invoiced by the store at renewal")
                : row.recurAutoInvoice === "Y"
                  ? ec.l10n.localize("Invoiced on approval")
                  : ec.l10n.localize("Not invoiced automatically"),
            lastOrderedText: row.lastOrderedDate ? policy.dateText(row.lastOrderedDate) : "",
            lastCopyId: copy?.orderId || "",
            lastInvoiceId: billing?.invoiceId || "",
            statusText: lib.statusText(row.statusId),
            total: row.grandTotal,
            currencyUomId: row.currencyUomId,
            orderParameters: {organizationPartyId: org, orderId: row.orderId}
        }
    })
    const runs = array(
        policy.find("moqui.service.job.ServiceJobRun", {jobName: "create_RecurringOrders"}).orderBy("-startTime").limit(1).list()
    )
    const run = runs[0]
    const jobResult = run
        ? {
              startText: policy.dateText(run.startTime),
              endText: run.endTime ? policy.dateText(run.endTime) : "",
              resultText: run.hasError === "Y" ? "Failed: " + String(run.errors || "").slice(0, 200) : "Finished",
              failed: run.hasError === "Y"
          }
        : {startText: "", endText: "", resultText: ec.l10n.localize("The job has not run yet"), failed: false}
    return Object.assign(lib.paging(page, "schedules"), {
        scheduleRows,
        orderRows,
        jobResult,
        recurringCapabilities: {canEdit: !!(scope.capabilities.arEdit || scope.capabilities.admin)}
    })
}

// The Accounting part of a user's Today: orders held for credit for a credit manager, and recurring invoices that could
// not be made for a biller, in the organizations they work in. Collection follow-ups are the user's own activities,
// which reach Today as assigned tasks.
function todayItems() {
    const items = []
    let scope
    try {
        scope = policy.access()
    } catch (error) {
        return {items, label: "Accounting"}
    }
    const orgs = scope.allowedOrganizationPartyIds
    if (!orgs.length) return {items, label: "Accounting"}
    const base = {
        workEffortId: null,
        requestId: null,
        dueDate: null,
        startDate: null,
        endDate: null,
        allDay: false,
        priority: null,
        statusId: null,
        assignees: [],
        canUpdate: false,
        hasCallLink: false
    }
    if (scope.capabilities.creditRelease) {
        const held = array(
            policy
                .find("mantle.order.OrderHeaderAndPart", {statusId: "OrderHold"})
                .condition("vendorPartyId", "in", orgs)
                .selectField("orderId")
                .selectField("vendorPartyId")
                .selectField("customerPartyId")
                .limit(200)
                .list()
        )
        const reasons = inIds("mantle.order.OrderHoldReason", "orderId", [...new Set(held.map(row => row.orderId))], {
            holdTypeEnumId: "OhtCredit"
        }).filter(row => !row.releasedDate)
        const names = policy.lib.partyNames(held.map(row => row.customerPartyId))
        for (const reason of reasons.slice(0, 20)) {
            const order = held.find(row => row.orderId === reason.orderId)
            items.push(
                Object.assign({}, base, {
                    kind: "creditHold",
                    title:
                        "Order " +
                        reason.orderId +
                        " of " +
                        (names[order.customerPartyId] || order.customerPartyId) +
                        " is held for credit",
                    url:
                        "/qapps/Accounting/Records/OrderDetail?orderId=" +
                        encodeURIComponent(reason.orderId) +
                        "&organizationPartyId=" +
                        encodeURIComponent(order.vendorPartyId)
                })
            )
        }
    }
    if (scope.capabilities.arEdit || scope.capabilities.admin) {
        const hiddenIds = hiddenScheduleIds(scope, Array.from(orgs))
        const schedules = array(
            policy.find("mantle.account.invoice.InvoiceSchedule").condition("organizationPartyId", "in", orgs).limit(500).list()
        ).filter(row => !hiddenIds.includes(row.invoiceScheduleId))
        const failed = inIds(
            "mantle.account.invoice.InvoiceScheduleOccurrence",
            "invoiceScheduleId",
            schedules.map(row => row.invoiceScheduleId),
            {statusId: "IsoFailed"}
        )
        for (const occurrence of failed.slice(0, 20)) {
            const schedule = schedules.find(row => row.invoiceScheduleId === occurrence.invoiceScheduleId)
            items.push(
                Object.assign({}, base, {
                    kind: "recurringFailure",
                    title:
                        "Recurring invoice " +
                        (schedule.description || schedule.invoiceScheduleId) +
                        " for " +
                        calendarDay(occurrence.occurrenceDate) +
                        " was not made",
                    url:
                        "/qapps/Accounting/Receivables/RecurringInvoices?organizationPartyId=" +
                        encodeURIComponent(schedule.organizationPartyId)
                })
            )
        }
    }
    return {items, label: "Accounting"}
}

// The drop-downs of these screens: a customer's open invoices (for a receivables reader), the organization's invoices that can be templates, the
// people who can be collectors, and the email templates.
const sources = {
    collectionInvoices: parameters => {
        const scope = policy.organization(parameters)
        const org = scope.organizationPartyId
        if (!parameters.partyId || !readsReceivables(scope)) return []
        let query = policy
            .find("mantle.account.invoice.InvoiceAndOrganization", {organizationPartyId: org, direction: "receivable", toPartyId: parameters.partyId})
            .condition("statusId", "in", OPEN_INVOICE_STATUSES)
            .condition("unpaidTotal", "greater", toDecimal(0))
        // People P27 review (AC-23): a payroll-origin receivable is a reader of payroll's
        const payrollHidden = ec.resource
            .script("component://mr-mantle/service/mantle/account/PayrollOrigin.js")
            .invoiceCondition()
        if (payrollHidden) query = query.condition(payrollHidden)
        const term = String(parameters.term || "").trim()
        if (term)
            query = query.condition(ec.entity.conditionFactory.makeCondition("invoiceId", "like", "%" + term + "%").ignoreCase())
        return array(query.orderBy("dueDate").limit(50).list()).map(row => ({
            value: row.invoiceId,
            label: row.invoiceId + " · " + policy.lib.calendarDateText(row.dueDate) + " · " + money(row.unpaidTotal, row.currencyUomId)
        }))
    },
    // SEC-BOS-92: the organization's receivables to a receivables reader, its bills to a payables reader (both to a reports
    // reader or the finance administrator), never a payroll-origin invoice, which is no template (RecurringInvoices.js)
    templateInvoices: parameters => {
        const scope = policy.organization(parameters)
        const org = scope.organizationPartyId
        const can = scope.capabilities
        const broad = !!(can.reportRead || can.admin || can.systemAdmin)
        const directions = [].concat(broad || can.arRead ? ["receivable"] : [], broad || can.apRead ? ["payable"] : [])
        if (!directions.length) return []
        const cf = ec.entity.conditionFactory
        const notPayroll = cf.makeCondition(
            [cf.makeCondition("payrollOrigin", "is-null", null), cf.makeCondition("payrollOrigin", "not-equals", "Y")],
            "or"
        )
        let query = policy
            .find("mantle.account.invoice.InvoiceAndOrganization", {organizationPartyId: org})
            .condition("direction", "in", directions)
            .condition("statusId", "not-equals", "InvoiceCancelled")
            .condition(notPayroll)
        const term = String(parameters.term || "").trim()
        if (term)
            query = query.condition(
                cf.makeCondition(
                    [
                        cf.makeCondition("invoiceId", "like", "%" + term + "%").ignoreCase(),
                        cf.makeCondition("description", "like", "%" + term + "%").ignoreCase()
                    ],
                    "or"
                )
            )
        const rows = array(query.orderBy("-invoiceDate").limit(30).list())
        if (parameters.selected && !rows.some(row => row.invoiceId === parameters.selected)) {
            const chosen = policy.find("mantle.account.invoice.InvoiceAndOrganization", {invoiceId: parameters.selected, organizationPartyId: org})
                .condition("direction", "in", directions).condition("statusId", "not-equals", "InvoiceCancelled").condition(notPayroll).one()
            if (chosen) rows.push(chosen)
        }
        const names = policy.lib.partyNames(rows.map(row => (row.fromPartyId === org ? row.toPartyId : row.fromPartyId)))
        return rows
            .filter(row => names[row.fromPartyId === org ? row.toPartyId : row.fromPartyId])
            .map(row => ({
                value: row.invoiceId,
                label:
                    row.invoiceId +
                    " · " +
                    names[row.fromPartyId === org ? row.toPartyId : row.fromPartyId] +
                    (row.description ? " · " + row.description : "") +
                    " · " +
                    money(row.invoiceTotal, row.currencyUomId)
            }))
    },
    collectors: parameters => {
        const org = policy.organization(parameters).organizationPartyId
        const people = array(
            policy
                .find("mantle.party.PartyRelationship", {toPartyId: org})
                .condition("relationshipTypeEnumId", "in", ["PrtAgent", "PrtEmployee", "PrtMember"])
                .condition(ec.entity.conditionFactory.makeConditionDate("fromDate", "thruDate", ec.user.nowTimestamp))
                .list()
        ).map(row => row.fromPartyId)
        const withUsers = new Set(inIds("moqui.security.UserAccount", "partyId", [...new Set(people)]).map(row => row.partyId))
        const names = policy.lib.partyNames([...withUsers])
        const term = String(parameters.term || "")
            .trim()
            .toLocaleLowerCase()
        const options = Object.entries(names)
            .filter(([id, name]) => !term || name.toLocaleLowerCase().includes(term) || id === parameters.selected)
            .sort((a, b) => a[1].localeCompare(b[1]))
            .slice(0, 30)
            .map(([value, label]) => ({value, label}))
        return options
    },
    emailTemplates: parameters => {
        policy.organization(parameters, "admin")
        const term = String(parameters.term || "").trim()
        let query = policy.find("moqui.basic.email.EmailTemplate")
        if (term)
            query = query.condition(
                ec.entity.conditionFactory.makeCondition("description", "like", "%" + term + "%").ignoreCase()
            )
        const rows = array(query.orderBy("description").limit(30).list())
        if (parameters.selected && !rows.some(row => row.emailTemplateId === parameters.selected)) {
            const chosen = policy.one("moqui.basic.email.EmailTemplate", {emailTemplateId: parameters.selected})
            if (chosen) rows.push(chosen)
        }
        return rows.map(row => ({value: row.emailTemplateId, label: row.description || row.emailTemplateId}))
    }
}

const operations = {work, dunningRuns, policies, schedules, todayItems}
;({
    choiceNames: Object.keys(sources),
    choices: parameters => {
        if (!sources[parameters.choice]) throw new Error("Unknown collections choice " + parameters.choice)
        return {options: sources[parameters.choice](parameters)}
    },
    execute(op, parameters) {
        if (!operations[op]) throw new Error("Unknown collections screen operation " + op)
        return operations[op](parameters)
    }
})
