// Collections, credit and recurring invoices in the Accounting app: the screens render what each user may do over the
// demo (Granite Peak Supply overdue with a disputed invoice and a next action, Summit Retail's order held for credit, the
// monthly sublease); a reminder run previewed by AR leaves out the disputed invoice; the held order is released by an
// approver with a reason on OrderDetail, and the order is approved; the Today source names the held order.
const lib = () => ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")
const org = "BOSS_ACCT_ORG"
const heldOrder = "BOSS_ACCT_SO_HELD"

spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        login("john.doe")
    }
})

feature("the collections, credit and recurring screens render in #mode", {
    where: [{mode: "qvt"}, {mode: "tui"}],
    when({mode}) {
        const pages = [
            ["finance.ar", "Receivables/Collections", {}, "Granite Peak Supply"],
            ["finance.ar", "Receivables/Dunning", {}, "New reminder run"],
            ["finance.ar", "Receivables/RecurringInvoices", {}, "Office sublease"],
            [
                "finance.ar",
                "Receivables/Customer360/Activities",
                {customerPartyId: "BOSS_ACCT_COLLECT", lastStandalone: "true"},
                "Call Granite Peak about the installation invoice"
            ],
            [
                "finance.ar",
                "Receivables/Customer360/Credit",
                {customerPartyId: "BOSS_ACCT_CREDIT", lastStandalone: "true"},
                heldOrder
            ],
            // OrderDetail has no tui template of its own, so it renders in qvt only: the held order for the approver,
            // and a purchase order for AP, whose primary action is Bill from order
            ...(mode == "qvt"
                ? [
                      ["finance.approve", "Records/OrderDetail", {orderId: heldOrder}, "Release hold"],
                      ["finance.ap", "Records/OrderDetail", {orderId: "BOSS_ACCT_PO"}, "Bill from order"]
                  ]
                : []),
            ["finance.admin", "Settings/CollectionPolicies", {}, "A friendly reminder"],
            // the aging of the organization's today for a reader whose day is already its next one (Big-Reviews1 1.12)
            ["finance.read", "Reports/Aging", {}, "Granite Peak Supply", true]
        ]
        const rows = pages.map(([user, path, parameters, text, east]) =>
            lib()[east ? "asUserEast" : "asUser"](user, () => {
                const page = lib().page(path, parameters, mode)
                // Make draft now names the period its confirmation shows (ACC-UI-032)
                const period = path != "Receivables/RecurringInvoices" || page.output.includes("occurrenceDate")
                return {path, status: page.status, errors: page.errors, found: page.output.includes(text), period}
            })
        )
        // AR sees the hold but cannot release it; the reader sees the aging but no contact dialog
        const arOrder =
            mode == "qvt" ? lib().asUser("finance.ar", () => lib().page("Records/OrderDetail", {orderId: heldOrder}, mode).output) : null
        const readCollections = lib().asUser("finance.read", () => lib().page("Receivables/Collections", {}, mode).output)
        return {rows, arOrder, readCollections}
    },
    then({rows, arOrder, readCollections, mode}) {
        rows.filter(row => row.status != 200 || row.errors.length || !row.found).map(row => row.path) == []
        rows.filter(row => !row.period).map(row => row.path) == []
        if (mode == "qvt") {
            arOrder.includes("On hold")
            !arOrder.includes("Release hold")
        }
        readCollections.includes("Granite Peak Supply")
        !readCollections.includes("Record contact")
    }
})

// Big-Reviews1 3.1: the work list is Mantle's find#CollectionWork (its instalment rule is Mantle's AccountingCollections)
feature("the work list names Granite Peak's overdue, next action and collector, and finds it by collector, not another bucket", {
    when() {
        const work = p =>
            lib().asUser("finance.ar", () =>
                lib().call("ironstone.accounting.CollectionServices.find#Work", Object.assign({organizationPartyId: org}, p))
            )
        const granite = rows => rows.workRows.find(row => row.customerPartyId == "BOSS_ACCT_COLLECT")
        // The invoice was 20 days overdue when the demo was loaded. A restored snapshot can be older.
        const policy = ec.resource.script("component://mr-mantle/service/mantle/ledger/AccountingPolicy.js")
        const invoice = policy.one("mantle.account.invoice.Invoice", {invoiceId: "BOSS_ACCT_AR_OVERDUE"})
        const dueDay = policy.calendarDateText(invoice.dueDate)
        return {
            expectedDays: (Date.parse(policy.todayOf(org)) - Date.parse(dueDay)) / 86400000,
            all: granite(work({})),
            collector: granite(work({collectorPartyId: "BOSS_ACCT_AR"})),
            later: granite(work({bucket: "d60"}))
        }
    },
    then({all, collector, later, expectedDays}) {
        all.overdueTotal.eq(380)
        all.invoiceCount == 2
        all.daysOverdue == expectedDays
        all.bucketText == "1–30 days"
        all.disputedCount == 1
        all.collectorPartyId == "BOSS_ACCT_AR"
        all.nextActionText.startsWith("Call Granite Peak about the installation invoice · ")
        collector != null
        later == null
    }
})

feature("AR records a contact on Collections with its next action for a colleague", {
    when() {
        const name = "Spec: call Granite Peak again"
        const posted = lib().asUser("finance.ar", () =>
            lib().page("Receivables/Collections/recordActivity", {
                organizationPartyId: org,
                customerPartyId: "BOSS_ACCT_COLLECT",
                outcomeEnumId: "CaoReached",
                nextActionDate: new Date(Date.now() + 9 * 86400000),
                nextActionName: name,
                assignToPartyId: "BOSS_ACCT_APPROVE"
            })
        )
        const tasks = ec.entity.find("mantle.work.effort.WorkEffort").condition("workEffortName", name).disableAuthz().list()
        const assigned = tasks.length
            ? ec.entity
                  .find("mantle.work.effort.WorkEffortParty")
                  .condition({workEffortId: tasks[0].workEffortId, roleTypeId: "Assignee"})
                  .disableAuthz()
                  .list()
            : []
        return {posted, assigned: assigned.map(row => row.partyId)}
    },
    then({posted, assigned}) {
        posted.errors == []
        assigned == ["BOSS_ACCT_APPROVE"]
    }
})

feature("AR previews a reminder run that leaves out the disputed invoice and names why", {
    when() {
        const previewed = lib().asUser("finance.ar", () =>
            lib().call("mantle.account.CollectionServices.preview#Dunning", {organizationPartyId: org})
        )
        const run = lib().asUser("finance.ar", () =>
            lib().call("mantle.account.CollectionServices.get#DunningRun", {dunningRunId: previewed.dunningRunId})
        )
        const page = lib().asUser("finance.ar", () =>
            lib().page("Receivables/Dunning", {dunningRunId: previewed.dunningRunId}, "qvt")
        )
        return {previewed, run, page}
    },
    then({previewed, run, page}) {
        run.notices.some(row => row.customerPartyId == "BOSS_ACCT_COLLECT" && row.invoiceIds == "BOSS_ACCT_AR_OVERDUE")
        page.output.includes("Send " + run.notices.filter(row => row.statusId == "DntPending").length + " reminders")
        page.output.includes("Disputed")
    }
})

feature("a reminder left sending is settled on Dunning by AR as sent with a note; a reader sees no Settle", {
    when() {
        const previewed = lib().asUser("finance.ar", () =>
            lib().call("mantle.account.CollectionServices.preview#Dunning", {organizationPartyId: org})
        )
        const dunningRunId = previewed.dunningRunId
        const notice = lib().asUser(
            "john.doe",
            () => ec.entity.find("mantle.account.invoice.DunningNotice").condition({dunningRunId, statusId: "DntPending"}).one(),
            false
        )
        const key = {dunningRunId, dunningNoticeSeqId: notice.dunningNoticeSeqId}
        // its email's outcome unknown, as after an exception during the email call
        lib().asUser(
            "john.doe",
            () => lib().call("update#mantle.account.invoice.DunningNotice", {...key, statusId: "DntSending"}),
            false
        )
        const arPage = lib().asUser("finance.ar", () => lib().page("Receivables/Dunning", {dunningRunId}, "qvt"))
        const readPage = lib().asUser("finance.read", () => lib().page("Receivables/Dunning", {dunningRunId}, "qvt"))
        const resolved = lib().asUser("finance.ar", () =>
            lib().call("mantle.account.CollectionServices.resolve#DunningNotice", {
                dunningRunId,
                noticeSeqId: key.dunningNoticeSeqId,
                statusId: "DntSent",
                note: "Customer confirmed by phone"
            })
        )
        const after = lib().asUser("finance.ar", () => lib().page("Receivables/Dunning", {dunningRunId}, "qvt"))
        return {arPage, readPage, resolved, after}
    },
    then({arPage, readPage, resolved, after}) {
        arPage.output.includes("Settle the reminder to")
        !readPage.output.includes("Settle the reminder to")
        resolved.statusId == "DntSent"
        !after.output.includes("Settle the reminder to")
        after.output.includes("Settled: Customer confirmed by phone")
    }
})

feature("the Today source names the held order for a credit manager and nothing for AR", {
    when() {
        const approver = lib().asUser("finance.approve", () => lib().call("ironstone.accounting.HomeServices.get#TodayItems"))
        const ar = lib().asUser("finance.ar", () => lib().call("ironstone.accounting.HomeServices.get#TodayItems"))
        return {approver, ar}
    },
    then({approver, ar}) {
        approver.items.some(item => item.kind == "creditHold" && item.url.includes(heldOrder))
        !ar.items.some(item => item.kind == "creditHold")
    }
})

feature("an approver releases the demo order's credit hold with a reason; the order is placed again", {
    when() {
        const denied = lib().asUser("finance.ar", () =>
            lib().refusal("mantle.account.CreditServices.release#CreditHold", {orderId: heldOrder, reason: "Paid"})
        )
        const released = lib().asUser("finance.approve", () =>
            lib().call("mantle.account.CreditServices.release#CreditHold", {
                orderId: heldOrder,
                reason: "Known customer; deposit received"
            })
        )
        const page = lib().asUser("finance.approve", () => lib().page("Records/OrderDetail", {orderId: heldOrder}, "qvt"))
        return {denied, released, page}
    },
    then({denied, released, page}) {
        denied.includes("PERMISSION_DENIED")
        // the demo order was held before its approval and has no payment: back to Placed for its approver
        released.statusId == "OrderPlaced"
        !page.output.includes("Release hold")
    }
})

// ACC-UI-031: a new recurring schedule's "Copy the lines of" offers the organization's invoices, with a search or without
feature("a recurring schedule's template choice lists the organization's invoices, searched or not", {
    when() {
        return lib().asUser("finance.ar", () => {
            const choose = term =>
                Array.from(
                    lib().call("ironstone.accounting.AccessServices.get#Choices", {
                        choice: "templateInvoices",
                        organizationPartyId: org,
                        term
                    }).options || []
                ).map(row => row.value)
            return {all: choose(""), searched: choose("RENT")}
        })
    },
    then({all, searched}) {
        all.includes("BOSS_ACCT_RENT_TEMPLATE")
        searched.includes("BOSS_ACCT_RENT_TEMPLATE")
    }
})

// SEC-BOS-92: the template choice offers a receivables reader the organization's receivables, never its bills, and nobody a
// payroll-origin invoice (a pay run's net pay invoice is a payslip's lines)
feature("the template choice leaves out payroll-origin invoices, and the bills for a receivables reader (SEC-BOS-92)", {
    when() {
        const make = (invoiceId, fields) => {
            ec.artifactExecution.disableAuthz()
            try {
                if (!ec.entity.find("mantle.account.invoice.Invoice").condition("invoiceId", invoiceId).one())
                    ec.entity.makeValue("mantle.account.invoice.Invoice").setAll(Object.assign({invoiceId, statusId: "InvoiceFinalized",
                        invoiceDate: ec.user.nowTimestamp, currencyUomId: "USD"}, fields)).create()
            } finally {
                ec.artifactExecution.enableAuthz()
            }
        }
        make("BOSS_ACCT_TPL_PAYROLL", {invoiceTypeEnumId: "InvoicePayroll", fromPartyId: org, toPartyId: "ORG_ACME",
            description: "Template check payroll", payrollOrigin: "Y"})
        make("BOSS_ACCT_TPL_BILL", {invoiceTypeEnumId: "InvoiceSales", fromPartyId: "ORG_ACME", toPartyId: org, description: "Template check bill"})
        // a supplier bill's schedule, and the open invoices of a customer
        ec.artifactExecution.disableAuthz()
        try {
            lib().call("create#mantle.account.invoice.InvoiceSchedule", {invoiceScheduleId: "BOSS_ACCT_TPL_SCHED", organizationPartyId: org,
                partyId: "ORG_ACME", templateInvoiceId: "BOSS_ACCT_TPL_BILL", description: "Template check bill", intervalUomId: "TF_mon",
                intervalQuantity: 1, startDate: "2020-01-01", nextDate: "2020-01-01", statusId: "IschPaused"})
        } finally {
            ec.artifactExecution.enableAuthz()
        }
        const billSchedules = username =>
            lib().asUser(username, () => Array.from(lib().call("ironstone.accounting.RecurringServices.find#Schedules",
                {organizationPartyId: org, statusId: "IschPaused", pageSize: 100}).scheduleRows)
                .filter(row => row.invoiceScheduleId == "BOSS_ACCT_TPL_SCHED").length)
        const choose = (username, parameters) =>
            lib().asUser(username, () =>
                Array.from(
                    lib().call("ironstone.accounting.AccessServices.get#Choices", Object.assign({choice: "templateInvoices",
                        organizationPartyId: org}, parameters)).options || []
                ).map(row => row.value)
            )
        return {
            ar: choose("finance.ar", {term: "Template check"}),
            arSelected: choose("finance.ar", {term: "", selected: "BOSS_ACCT_TPL_PAYROLL"}),
            admin: choose("finance.admin", {term: "Template check"}),
            schedules: [billSchedules("finance.ar"), billSchedules("finance.admin")],
            openInvoices: ["finance.ar", "finance.ap"].map(username =>
                choose(username, {choice: "collectionInvoices", partyId: "BOSS_ACCT_COLLECT"}).length > 0)
        }
    },
    then({ar, arSelected, admin, schedules, openInvoices}) {
        schedules == [0, 1]
        // a customer's open invoices are a receivables reader's choice
        openInvoices == [true, false]
        ar == []
        !arSelected.includes("BOSS_ACCT_TPL_PAYROLL")
        admin.includes("BOSS_ACCT_TPL_BILL")
        !admin.includes("BOSS_ACCT_TPL_PAYROLL")
    }
})
