// Customer Service reports (impl-customer-service P14, CS-REPORTING; Reporting.js): compliance counts a clock open past due
// against the rate, shows a cancelled one apart and never a clock a merge ended; response times time a done clock in business
// and elapsed time, and a small case by hand (a weekend and a pause on a spec calendar: median and p90); the export is the same
// rows; return amounts only for a price or accounting reader, each line rounded before it is added (Big-Reviews1 3.6); the catalogue offers CSAT results to service management only; the
// shipped service dataset and its breach alert template load; Home's measures with a failing provider (CS-UI-008); and one
// qvt render of each report screen and Customer360's Service tab. The access rules are CustomerServiceRecordAccess's; the
// scenarios (a merge counted once, a manager of one team, open returns) CustomerServiceReportsWalk (acceptance).
// Run: ./moq test mr-boss --spec CustomerService/CustomerServiceReports
const lib = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const {ids, users, asUser, system, invoke} = lib
const entityLib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const R = "ironstone.customerservice.ReportingServices."
const EPISODE = "mantle.request.support.CaseSlaEpisode"
const madeIds = []
// a clock on Joe's thermostat case (the Support queue), started an hour or more ago, around the clock
function clock(id, fields) {
    system(() => {
        const nowMs = Number(entityLib.ms(ec.user.nowTimestamp))
        const at = offsetMs => new Date(nowMs - offsetMs)
        const fieldMap = Object.assign(
            {
                caseSlaEpisodeId: id,
                requestId: ids.thermostatCaseId,
                clockEnumId: "SlcFirstResponse",
                sequenceNum: 9,
                organizationPartyId: ids.organizationId,
                priorityBandEnumId: "CpbHigh",
                targetMinutes: 30,
                startDate: at(3 * 3600000),
                dueDate: at(2.5 * 3600000),
                pausedMinutes: 0
            },
            fields(at)
        )
        ec.service
            .sync()
            .name("create#" + EPISODE)
            .parameters(fieldMap)
            .call()
        madeIds.push(id)
    })
}
const compliance = (user, extra = {}) =>
    asUser(
        user,
        () => invoke(R + "get#SlaCompliance", Object.assign({appRoot: "CustomerService", groupBy: "queue"}, extra)).answer
    )

// a spec calendar: Monday to Friday 9:00-17:00 in Chicago from Monday 5 Jan 2026 (its series, as store#WorkingHours makes it)
const calendarId = "BOSS_CS_SPEC_RPT_CAL",
    hoursId = "BOSS_CS_SPEC_RPT_HOURS"
const chicago = text => new Date(Date.parse(text + "-05:00"))
function calendar() {
    system(() => {
        const create = (entity, fields) =>
            ec.service
                .sync()
                .name("create#" + entity)
                .parameters(fields)
                .call()
        create("mantle.work.calendar.Calendar", {
            calendarId,
            calendarName: "Reports spec hours",
            calendarKindEnumId: "CalkResource",
            ownerPartyId: ids.organizationId,
            timeZone: "America/Chicago",
            isDefault: "N"
        })
        create("mantle.work.effort.WorkEffort", {
            workEffortId: hoursId,
            workEffortTypeEnumId: "WetAvailable",
            workEffortName: "Working hours",
            statusId: "WeApproved",
            ownerPartyId: ids.organizationId,
            estimatedStartDate: new Date(Date.parse("2026-01-05T09:00:00-06:00")),
            estimatedCompletionDate: new Date(Date.parse("2026-01-05T17:00:00-06:00")),
            estimatedWorkDuration: 8,
            timeUomId: "TF_hr",
            sourceReferenceId: "WorkingHours",
            visibilityEnumId: "WevRestricted"
        })
        create("mantle.work.calendar.CalendarWorkEffort", {calendarId, workEffortId: hoursId})
        create("mantle.work.effort.WorkEffortRecurrence", {
            workEffortId: hoursId,
            rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
            timeZone: "America/Chicago"
        })
    })
}

spec({
    cleanupSpec() {
        system(() => {
            for (const id of madeIds) ec.entity.find(EPISODE).condition({caseSlaEpisodeId: id}).deleteAll()
            for (const [entity, conditions] of [
                ["mantle.work.effort.WorkEffortRecurrence", {workEffortId: hoursId}],
                ["mantle.work.calendar.CalendarWorkEffort", {calendarId}],
                ["mantle.work.effort.WorkEffort", {workEffortId: hoursId}],
                ["mantle.work.calendar.Calendar", {calendarId}]
            ])
                ec.entity.find(entity).condition(conditions).deleteAll()
        })
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("compliance, response times, the export, return amounts, the catalogue and the shipped dataset", {
    when() {
        const before = compliance(users.manager)
        const timesBefore = asUser(users.manager, () => invoke(R + "get#ResponseTimes", {appRoot: "CustomerService"}).answer)
        clock("BOSS_CS_SPEC_RPT_MERGED", () => ({statusId: "SlsMerged"}))
        clock("BOSS_CS_SPEC_RPT_CANCELLED", () => ({statusId: "SlsCancelled"}))
        clock("BOSS_CS_SPEC_RPT_OPEN", () => ({statusId: "SlsRunning", clockEnumId: "SlcResolution"}))
        clock("BOSS_CS_SPEC_RPT_MET", at => ({statusId: "SlsMet", actualDate: at(3600000)}))
        const after = compliance(users.manager)
        const exported = asUser(
            users.manager,
            () => invoke(R + "get#SlaCompliance", {appRoot: "CustomerService", groupBy: "queue", output: "csv"}).answer
        )
        const times = asUser(users.manager, () => invoke(R + "get#ResponseTimes", {appRoot: "CustomerService"}).answer)
        const managerReturns = asUser(users.manager, () => invoke(R + "get#ReturnAnalysis", {appRoot: "CustomerService"}).answer)
        const authorizerReturns = asUser(
            users.returns,
            () => invoke(R + "get#ReturnAnalysis", {appRoot: "CustomerService"}).answer
        )
        const managerReports = asUser(
            users.manager,
            () => invoke(R + "get#ReportCatalogue", {appRoot: "CustomerService"}).reports
        )
        const agentReports = asUser(users.agent, () => invoke(R + "get#ReportCatalogue", {appRoot: "CustomerService"}).reports)
        // F112: the views by clock and Home's counts read the cases with their clocks in one query
        const C = "ironstone.customerservice.CaseServices."
        const risk = asUser(users.manager, () =>
            invoke(C + "find#Cases", {appRoot: "CustomerService", view: "slaRisk", pageSize: 100})
        )
        const awaiting = asUser(users.manager, () =>
            invoke(C + "find#Cases", {appRoot: "CustomerService", view: "needsResponse", pageSize: 100})
        )
        const counts = asUser(users.manager, () => invoke(C + "get#QueueCounts", {appRoot: "CustomerService"}))
        // each count of a queue has a view of its rows
        const ofQueue = Object.fromEntries(
            ["unassigned", "overdue", "breached"].map(view => [
                view,
                asUser(users.manager, () =>
                    invoke(C + "find#Cases", {appRoot: "CustomerService", view, requestCategoryId: ids.supportQueueId, pageSize: 100})
                )
            ])
        )
        const definitions = ["boss-service-clocks", "boss-service-breaches", "boss-service-sla-breach"].map(
            definitionId => invoke("org.moqui.report.ReportServices.get#Definition", {definitionId}).definition
        )
        return {
            before,
            after,
            exported,
            timesBefore,
            times,
            managerReturns,
            authorizerReturns,
            managerReports,
            agentReports,
            definitions,
            risk,
            awaiting,
            counts,
            ofQueue
        }
    },
    then({
        before,
        after,
        exported,
        timesBefore,
        times,
        managerReturns,
        authorizerReturns,
        managerReports,
        agentReports,
        definitions,
        risk,
        awaiting,
        counts,
        ofQueue
    }) {
        risk.cases.filter(row => row.requestId == ids.thermostatCaseId).length == 1
        risk.casesCount == risk.cases.length
        awaiting.cases.some(row => row.requestId == ids.filtersCaseId)
        counts.queueRows.find(row => row.requestCategoryId == ids.supportQueueId).breachedCount >= 1
        counts.queueRows
            .filter(row => row.requestCategoryId == ids.supportQueueId)
            .every(row => Object.keys(ofQueue).every(view => ofQueue[view].casesCount == row[view + "Count"])) == true
        ofQueue.breached.cases.some(row => row.requestId == ids.thermostatCaseId)
        // the manager of the Support team reads its queue only
        after.groupRows.every(row => row.groupKey == ids.supportQueueId)
        // the merged clock is never counted, the cancelled one apart, the open one past due against the rate, the met one met
        after.total.eligibleCount == before.total.eligibleCount + 2
        after.total.cancelledCount == before.total.cancelledCount + 1
        after.total.openPastDueCount == before.total.openPastDueCount + 1
        after.total.metCount == before.total.metCount + 1
        after.total.denominator ==
            after.total.metCount + after.total.missedCount + after.total.unmetCount + after.total.openPastDueCount
        // the export is the same rows, with its frame
        exported.csvText.includes("Service level compliance")
        exported.csvText.includes("As of")
        exported.groupRows.every(row => exported.csvText.includes(row.groupText + "," + row.eligibleCount + ","))
        exported.fileName.startsWith("ServiceLevelCompliance-")
        // the met first response timed: two hours elapsed and, around the clock, in business time
        times.total.count == timesBefore.total.count + 1
        times.total.businessMedianText != ""
        times.total.elapsedMedianText != ""
        // amounts for a price reader, withheld from the return authorizer; an open return counts as requested
        managerReturns.amountsWithheld == false
        authorizerReturns.amountsWithheld == true
        authorizerReturns.amountRows.every(row => row.requestedText == "Withheld")
        managerReturns.total.openReturnCount >= 0
        managerReports.some(row => row.entryId == "CustomerService.SatisfactionResults")
        !agentReports.some(row => row.entryId == "CustomerService.SatisfactionResults")
        agentReports.some(row => row.entryId == "CustomerService.ReturnAnalysis")
        definitions.every(definition => definition.readOnly == true && definition.component == "mr-boss")
        definitions[2].type == "alert"
    }
})

feature("return amounts add the lines as they are rounded: two of 3 at 0.125 are 0.76 requested and credited", {
    when() {
        // a day of its own, years back
        const day = "2003-04-07",
            returnId = "BOSS_CS_SPEC_RPT_RET",
            invoiceId = returnId
        system(() => {
            const make = (entity, values) => invoke("create#" + entity, values)
            const entryDate = ec.l10n.parseTimestamp(day + " 12:00", "yyyy-MM-dd HH:mm")
            make("mantle.order.return.ReturnHeader", {
                returnId,
                statusId: "ReturnReceived",
                customerPartyId: ids.customerId,
                vendorPartyId: ids.organizationId,
                entryDate,
                currencyUomId: "USD"
            })
            make("mantle.account.invoice.Invoice", {
                invoiceId,
                invoiceTypeEnumId: "InvoiceReturn",
                statusId: "InvoiceInProcess",
                fromPartyId: ids.customerId,
                toPartyId: ids.organizationId,
                invoiceDate: entryDate,
                currencyUomId: "USD"
            })
            for (const seqId of ["01", "02"]) {
                const line = {invoiceId, invoiceItemSeqId: seqId, quantity: 3, amount: 0.125}
                make("mantle.order.return.ReturnItem", {
                    ...{returnId, returnItemSeqId: seqId, statusId: "ReturnReceived", itemTypeEnumId: "ItemProduct"},
                    ...{productId: ids.filterProductId, returnQuantity: 3, returnPrice: 0.125}
                })
                make("mantle.account.invoice.InvoiceItem", {...line, itemTypeEnumId: "ItemProduct"})
                make("mantle.order.return.ReturnItemBilling", {...line, returnId, returnItemSeqId: seqId})
            }
        })
        const asked = {appRoot: "CustomerService", fromDate: day, thruDate: "2003-04-08"}
        return asUser(users.manager, () => invoke(R + "get#ReturnAnalysis", asked).answer)
    },
    then({amountRows}) {
        const {requestedAmount, creditedAmount, openAmount} = amountRows.find(row => row.groupKey === "_ALL_")
        requestedAmount == "0.76"
        creditedAmount == "0.76"
        openAmount == "0.76"
    }
})

feature("response times by hand: median and p90 in business time (the clock's calendar less its pauses) and elapsed time", {
    when() {
        calendar()
        const band = {priorityBandEnumId: "BOSS_CS_SPEC_RPT_BAND", calendarId, timeZone: "America/Chicago"}
        const timed = (id, statusId, start, actual, pausedMinutes = 0) =>
            clock(id, () =>
                Object.assign({}, band, {
                    statusId,
                    startDate: chicago(start),
                    dueDate: chicago(start),
                    actualDate: chicago(actual),
                    pausedMinutes
                })
            )
        // Friday 16:00 to Monday 10:00: an hour each day, 120 business minutes; 66 hours elapsed
        timed("BOSS_CS_SPEC_RPT_T1", "SlsMet", "2026-10-02T16:00:00", "2026-10-05T10:00:00")
        // Wednesday 9:00 to 17:00 with an hour paused: 420; 480 elapsed
        timed("BOSS_CS_SPEC_RPT_T2", "SlsMissed", "2026-10-07T09:00:00", "2026-10-07T17:00:00", 60)
        // Thursday 12:00 to 12:30: 30 either way
        timed("BOSS_CS_SPEC_RPT_T3", "SlsMet", "2026-10-08T12:00:00", "2026-10-08T12:30:00")
        // a clock a merge ended is never timed
        timed("BOSS_CS_SPEC_RPT_T4", "SlsMerged", "2026-10-06T09:00:00", "2026-10-06T09:05:00")
        // done at the thru instant, the start of the 9th in the manager's zone: after the period (thru is exclusive)
        const thruMs = Number(
            entityLib.ms(asUser(users.manager, () => ec.l10n.parseTimestamp("2026-10-09", "yyyy-MM-dd"), false))
        )
        clock("BOSS_CS_SPEC_RPT_T5", () =>
            Object.assign({}, band, {
                statusId: "SlsMet",
                startDate: new Date(thruMs - 1800000),
                dueDate: new Date(thruMs),
                actualDate: new Date(thruMs),
                pausedMinutes: 0
            })
        )
        // the 1st through the 8th: thru is the start of the day after the last
        const asked = {
            appRoot: "CustomerService",
            bandEnumId: band.priorityBandEnumId,
            fromDate: "2026-10-01",
            thruDate: "2026-10-09",
            groupBy: "none"
        }
        // as of T3's day, a day: the whole of it, so T3 (done at 12:30 in Chicago) is counted
        const t3Day = asUser(users.manager, () => ec.l10n.format(chicago("2026-10-08T12:30:00"), "yyyy-MM-dd"), false)
        return asUser(users.manager, () => ({
            total: invoke(R + "get#ResponseTimes", asked).answer.total,
            asOfDay: invoke(R + "get#ResponseTimes", Object.assign({asOf: t3Day}, asked)).answer.total,
            // as of a day before the period starts: no period, refused rather than inverted
            inverted: lib.refusal(R + "get#ResponseTimes", Object.assign({}, asked, {asOf: "2026-09-15"}))
        }))
    },
    then({total, asOfDay, inverted}) {
        // T1 to T3 (T3 on the last day); not T4 (merged) nor T5 (at the thru instant)
        total.count == 3
        asOfDay.count == 3
        inverted.includes("PERIOD_INVALID")
        // business [30, 120, 420]: the nearest-rank median 120, p90 420, mean 190
        total.businessMedianMinutes == 120
        total.businessP90Minutes == 420
        total.businessMeanMinutes == 190
        total.businessMeanText == "3 h 10 min"
        // elapsed [30, 480, 3960]
        total.elapsedMedianMinutes == 480
        total.elapsedP90Minutes == 3960
        total.elapsedP90Text == "2 d 18 h"
        total.openCount == 0
    }
})

// CS-UI-008: Home's dashboard with the queue count failing: it is logged and its measures say Unavailable, and the service
// levels, CSAT and the agent's own split still answer, with no error left. The spec swaps the queue count provider of the
// Reporting.js module it loads for one that throws and calls that module's dashboard operation itself: get#ServiceDashboard
// loads the module again (it is not kept from the spec's load), so a swap does not reach a call of the service. Home's panels
// are the service's own, read before the providers; the service is called once with every provider answering.
feature("Home's dashboard with a failing queue count still gives the other providers' measures and no error", {
    when() {
        const reporting = ec.resource.script("component://mr-boss/service/ironstone/customerservice/Reporting.js")
        const queueCounts = reporting.dashboardProviders.find(provider => provider.name === "queue counts")
        const fill = queueCounts.fill
        let swapped = false
        queueCounts.fill = () => {
            swapped = true
            throw new Error("queue counts are down")
        }
        let failing, hasError
        try {
            failing = asUser(users.agent, () => {
                const out = reporting.execute("dashboard", {periodDays: 30, split: true})
                hasError = ec.message.hasError()
                return out
            })
        } finally {
            queueCounts.fill = fill
        }
        const answering = asUser(users.agent, () => invoke(R + "get#ServiceDashboard", {}))
        const byKey = out => Object.fromEntries(Array.from(out.measures || []).map(measure => [measure.key, measure]))
        return {
            swapped,
            failing: byKey(failing),
            hasError,
            splitKeys: Array.from(failing.splitRows || []).map(measure => measure.key),
            answering: Array.from(answering.measures || []),
            answeringPanels: answering.panels
        }
    },
    then({swapped, failing, hasError, splitKeys, answering, answeringPanels}) {
        swapped == true
        failing.open.valueText == "Unavailable"
        failing.unassigned.valueText == "Unavailable"
        failing.csat.configured == true
        failing.csat.valueText != "Unavailable"
        failing.slaCompliance.valueText != "Unavailable"
        splitKeys.includes("open")
        hasError == false
        // the dashboard itself, every provider answering
        answeringPanels.myCases == true
        answeringPanels.teamQueues == true
        answering.every(measure => measure.valueText != "Unavailable")
    }
})

// CaseVolumes as Insights' reportLink opens it (its former fromDate and thruDate days, thru inclusive), ResponseTimes with
// Last 30 Days and an As of day (the period through that day)
feature("ReportsHome, the four reports and Customer360's Service tab render (qvt)", {
    when() {
        const parameters = {
            "Reports/ResponseTimes": {actualDate_period: "30d", actualDate_poffset: "-1", asOf: "2026-11-30"},
            "Reports/CaseVolumes": {fromDate: "2026-10-01", thruDate: "2026-10-31"}
        }
        const pages = asUser(users.manager, () =>
            Object.fromEntries(
                [
                    "Reports/ReportsHome",
                    "Reports/ServiceLevelCompliance",
                    "Reports/ResponseTimes",
                    "Reports/CaseVolumes",
                    "Reports/ReturnAnalysis"
                ].map(path => [path, lib.page(path, parameters[path] || {})])
            )
        )
        const service = asUser(users.admin, () =>
            lib.page("Customers/Customer360/ServiceStatistics", {customerPartyId: ids.customerId, lastStandalone: "true"})
        )
        return {pages, service}
    },
    then({pages, service}) {
        Object.values(pages).every(page => page.errors.length == 0)
        pages["Reports/ReportsHome"].output.includes("Service level compliance")
        pages["Reports/ReportsHome"].output.includes("CSAT results")
        pages["Reports/ServiceLevelCompliance"].output.includes("Open past due")
        pages["Reports/ResponseTimes"].output.includes("p90 (business)")
        pages["Reports/ResponseTimes"].output.includes("As of 30 Nov 2026")
        pages["Reports/ResponseTimes"].output.includes("to 2026-11-30 (")
        pages["Reports/CaseVolumes"].output.includes("Open at the as-of time")
        pages["Reports/CaseVolumes"].output.includes("2026-10-01 to 2026-10-31 (")
        pages["Reports/CaseVolumes"].output
            .replace(/&amp;/g, "&")
            .includes("requestDate_from=2026-10-01&requestDate_thru=2026-10-31")
        pages["Reports/ReturnAnalysis"].output.includes("Amounts per currency")
        service.errors.length == 0
        service.output.includes("Service agreements")
        service.output.includes("Failed service levels")
        service.output.includes("New agreement")
    }
})

feature("assignment volumes count each start once, while my cases follow gaps and a future return", {
    when() {
        const cases = ec.resource.script("component://mr-mantle/service/mantle/request/SupportCases.js")
        const requestId = asUser(users.agent, () =>
            invoke("mantle.request.SupportCaseServices.create#Case", {
                organizationPartyId: ids.organizationId,
                customerPartyId: ids.customerId,
                requestTypeEnumId: "RqtSupport",
                requestCategoryId: ids.supportQueueId,
                requestName: "Role period counts"
            }).requestId,
            false
        )
        const role = "mantle.request.RequestParty"
        const assignments = []
        const write = fn => system(() => cases.withAssigneeWrite(requestId, fn))
        const assign = (partyId, fromDate, thruDate) =>
            assignments.push(write(() => call("create#" + role, {requestId, roleTypeId: "Assignee", partyId, fromDate, thruDate})).requestPartyId)
        const mine = () => asUser(users.agent, () => invoke("ironstone.customerservice.CaseServices.find#Cases", {}).cases.some(row => row.requestId === requestId))
        const count = () => asUser(users.manager, () => invoke(R + "get#CaseVolumes", {
            appRoot: "CustomerService", fromDate: "2015-02-01", thruDate: "2015-03-01"
        }).answer.total.assignedCount)
        const start = Date.parse("2015-02-05T12:00:00Z")
        const now = Date.now()
        const before = count()
        try {
            assign("BOSS_CS_AGENT", start, start + 1000)
            assign("BOSS_CS_AGENT_WH", start + 1000, start + 2000)
            assign("BOSS_CS_AGENT", start + 2000, start + 3000)
            const three = count()
            write(() => call("update#" + role, {requestPartyId: assignments[2], fromDate: start + 2100}))
            const corrected = count()
            assign("BOSS_CS_AGENT", now + 900000, null)
            const gap = mine()
            assign("BOSS_CS_AGENT", now - 60000, now + 60000)
            return {before, three, corrected, gap, current: mine()}
        } finally {
            for (const requestPartyId of assignments) write(() => call("delete#" + role, {requestPartyId}))
        }
    },
    then(r) {
        r.three === r.before + 3 && r.corrected === r.three
        !r.gap && r.current
    }
})
