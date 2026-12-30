// People's hours for pay and pay adjustments screens (impl-people P24; design-people §6 HoursForPay, §8 PayAdjustments): the payroll
// operator's one html render of HoursForPay with Ines's employment opened after her period was prepared (her approved hours,
// payable and prepared, Prepare inputs and Resolve a day, her timesheet linked), the payroll approver's one html render of
// PayAdjustments' To decide with the payroll operator's adjustment waiting (its amount, Approve and Refuse), its approval at the
// revision listed alone, and the
// choices P24 adds (the pay groups of hours for pay, for payroll and for a manager whose report is paid in one, a group's periods,
// and an employment's advances), each with a selected value that is not on the page. Mantle's rules (each input once, the time
// basis, the worker invoice, the source guards, the adjustment's approval) are Mantle's PayInputs; the access case (preparing and
// adjusting payroll's, HR refused with the same parameters, Services' group missing to Retail's payroll, the screens) is
// PeoplePayrollAccess's. The usable-when walk is the acceptance PeoplePayInputsUsable. Run: ./moq test mr-boss --spec PeoplePayInputs
const lib = ec.resource.script("component://mr-boss/test/People/PeopleSpecLib.js")
const links = ec.resource.script("component://mr-boss/test/LinksLib.js")
const {ids, users, asUser, system, invoke, page, deviceRequest} = lib
const S = "mantle.humanres.PayrollInputServices."
const choices = "ironstone.people.ContextServices.get#Choices"
const options = (user, parameters) => asUser(user, () => invoke(choices, parameters)).options
const prefix = "PPL_SPEC_PIN"
const employmentId = "BOSS_PPL_INES_EMP"
const state = {}

spec({
    setupSpec() {
        login("john.doe")
        // Retail's monthly group paid from approved timesheets, its March, Ines in it, her approved week and an earning to adjust,
        // made as data: the configuration, assignment and time flows are their own phases'
        system(() => {
            state.group = prefix + "_G"
            call("create#mantle.humanres.payroll.PayrollGroup", {
                payrollGroupId: state.group,
                organizationPartyId: ids.organizationId,
                groupName: "Spec hourly staff",
                currencyUomId: "USD",
                timePeriodTypeId: "PayrollMonth",
                firstPeriodFromDay: "2026-03-01",
                periodsPerYear: 12,
                payDateOffsetDays: 5,
                prorationEnumId: "PprHours",
                timeBasisEnumId: "PtbTimesheets",
                payrollLocalizationId: "PlzDemonstration",
                liveEnabled: "N",
                fromDate: 0
            })
            const existing = ec.entity
                .find("mantle.party.time.TimePeriod")
                .condition({partyId: ids.organizationId, timePeriodTypeId: "PayrollMonth", fromDate: "2026-03-01"})
                .one()
            state.march = existing
                ? existing.timePeriodId
                : call("mantle.party.TimeServices.create#TimePeriod", {
                      partyId: ids.organizationId,
                      timePeriodTypeId: "PayrollMonth",
                      fromDate: "2026-03-01",
                      thruDate: "2026-03-31"
                  }).timePeriodId
            call("create#mantle.humanres.payroll.PayrollGroupPeriod", {
                payrollGroupId: state.group,
                timePeriodId: state.march,
                payDay: "2026-04-05"
            })
            call("create#mantle.humanres.payroll.PayrollAssignment", {
                partyRelationshipId: employmentId,
                partyId: ids.reportPartyId,
                organizationPartyId: ids.organizationId,
                payrollGroupId: state.group,
                isPrimary: "Y",
                fromDate: "2026-01-01 00:00:00"
            })
            state.timesheetId = prefix + "_TS"
            call("create#mantle.work.time.Timesheet", {
                timesheetId: state.timesheetId,
                partyId: ids.reportPartyId,
                fromDate: "2026-03-02 00:00:00",
                thruDate: "2026-03-08 23:59:59",
                statusId: "TmshApproved"
            })
            call("create#mantle.work.time.TimeEntry", {
                timeEntryId: prefix + "_TE",
                partyId: ids.reportPartyId,
                timesheetId: state.timesheetId,
                fromDate: "2026-03-03 09:00:00",
                thruDate: "2026-03-03 16:30:00",
                hours: "7.5"
            })
            state.bonus = prefix + "_C_BONUS"
            call("create#mantle.humanres.payroll.PayrollComponent", {
                payrollComponentId: state.bonus,
                organizationPartyId: ids.organizationId,
                componentCode: prefix + "_BONUS",
                componentName: "Spec bonus",
                componentKindEnumId: "PckEarning"
            })
            call("create#mantle.humanres.payroll.PayrollComponentTerm", {
                payrollComponentId: state.bonus,
                statusId: "PtsPublished",
                fromDate: 0,
                basisEnumId: "PcbAmount",
                amount: "0",
                currencyUomId: "USD"
            })
            state.advance = prefix + "_ADV"
            call("create#mantle.humanres.expense.EmployeeAdvance", {
                employeeAdvanceId: state.advance,
                partyRelationshipId: employmentId,
                partyId: ids.reportPartyId,
                organizationPartyId: ids.organizationId,
                purpose: "Spec trade fair",
                currencyUomId: "USD",
                amount: "300",
                statusId: "EasApproved"
            })
        })
        const asPayroll = (service, parameters) => asUser(users.payroll, () => system(() => invoke(service, parameters)))
        state.prepared = asPayroll(S + "prepare#Inputs", {payrollGroupId: state.group, timePeriodId: state.march})
        state.adjustment = asPayroll(S + "store#Adjustment", {
            partyRelationshipId: employmentId,
            payrollComponentId: state.bonus,
            inputDate: "2026-03-10",
            amount: "150",
            reason: "Spec inventory count"
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature(
    "HoursForPay's one html render as the payroll operator: Ines's prepared hours, her timesheet linked, Prepare inputs and Resolve a day",
    {
        when() {
            const rendered = asUser(users.payroll, () =>
                deviceRequest(
                    "apps/People/Time/HoursForPay",
                    {payrollGroupId: state.group, timePeriodId: state.march, partyRelationshipId: employmentId, lastStandalone: "-2"},
                    null,
                    "html"
                )
            )
            const out = rendered.output
            const problems = []
            for (const text of [
                "Hours for pay",
                "Spec hourly staff",
                "Approved timesheets",
                "Prepare inputs",
                "Resolve a day",
                "Hours of Ines",
                "7.5",
                "Prepared"
            ])
                if (!out.includes(text)) problems.push("no " + text)
            const timesheetHref = /href="([^"]*TimesheetDetail\?[^"]*)"/.exec(out)?.[1] || ""
            if (!/^\/q?apps\/People\/Time\/TimesheetDetail\?/.test(timesheetHref) || !timesheetHref.includes("timesheetId=" + state.timesheetId))
                problems.push("no mounted link to the prepared timesheet")
            const week = /2026-03-0\d to 2026-03-\d\d/.exec(out)
            if (!week) problems.push("week text: " + (out.match(/[^>]{0,40}TimesheetDetail[^<]{0,120}/) || [""])[0])
            return {
                status: rendered.status,
                errors: rendered.errors,
                problems,
                prepared: Array.from(state.prepared.rows || []).map(row => row.partyId + " " + row.outcome)
            }
        },
        then({status, errors, problems, prepared}) {
            status == 200
            errors.length == 0
            problems == []
            prepared == [ids.reportPartyId + " done"]
        }
    }
)

feature(
    "PayAdjustments' one html render as the payroll approver, the adjustment waiting with its amount; the hours groups, periods and advances choices",
    {
        when() {
            const rendered = asUser(users.payApprover, () => page("Payroll/PayAdjustments", {show: "decide"}, "html"))
            const out = rendered.output
            const problems = []
            for (const text of [
                "Pay adjustments",
                "Spec bonus",
                "150.00",
                "Approve",
                "Refuse",
                "Spec inventory count",
                "Waiting for"
            ])
                if (!out.includes(text)) problems.push("no " + text)
            // shown disabled with the access it needs, not offered
            if (out.includes("New adjustment") && !out.includes('aria-label="New adjustment: Needs'))
                problems.push("the approver offered New adjustment")
            const values = list => Array.from(list || []).map(option => option.value)
            // Approve selected is asked for the recent sign-in once, not told for each
            const payrollInputId = state.adjustment.payrollInputId
            const unconfirmed = asUser(users.payApprover, () => {
                signedInAgo(6)
                return page("Payroll/PayAdjustments/approveSelected", {show: "decide", selectedIds: payrollInputId})
            }).errors.join(" ")
            // who made it does not decide it, and is told why not in words
            const toldMaker = asUser(users.payroll, () => {
                ec.message.clearAll()
                page("Payroll/PayAdjustments/approveSelected", {show: "decide", selectedIds: payrollInputId})
                const told = Array.from(ec.message.messageInfos || []).map(info => String(info.message))
                ec.message.clearAll()
                return told
            })
            const {statusId} = ec.entity.find("mantle.humanres.payroll.PayrollInput").condition({payrollInputId}).disableAuthz().one()
            return {
                status: rendered.status,
                errors: rendered.errors,
                problems,
                unconfirmed: [unconfirmed.includes("Confirm it is you"), statusId],
                toldMaker,
                adjusted: state.adjustment.statusId,
                payrollGroups: values(
                    options(users.payroll, {choice: "hoursGroups", term: "zzz no match", selected: state.group})
                ),
                managerGroups: values(options(users.manager, {choice: "hoursGroups"})).includes(state.group),
                hrGroups: values(options(users.hr, {choice: "hoursGroups"})).length,
                periods: values(
                    options(users.payroll, {
                        choice: "payPeriods",
                        payrollGroupId: state.group,
                        term: "zzz",
                        selected: state.march
                    })
                ),
                advances: values(
                    options(users.payroll, {
                        choice: "payAdvances",
                        partyRelationshipId: employmentId,
                        term: "zzz",
                        selected: state.advance
                    })
                ),
                hrAdvances: values(options(users.hr, {choice: "payAdvances", partyRelationshipId: employmentId})).length
            }
        },
        then({status, errors, problems, unconfirmed, toldMaker, adjusted, payrollGroups, managerGroups, hrGroups, periods, advances, hrAdvances}) {
            status == 200
            errors == []
            problems == []
            adjusted == "PinProposed"
            unconfirmed == [true, "PinProposed"]
            toldMaker.length == 1 && toldMaker[0].startsWith("0 adjustments approved; not approved: ")
            !/server's log|Error|[A-Z]_[A-Z]+:/.test(toldMaker[0])
            payrollGroups == [state.group]
            managerGroups
            hrGroups == 0
            periods == [state.march]
            advances == [state.advance]
            hrAdvances == 0
        }
    }
)

feature("an adjustment is approved at the revision that the approver's list showed: one changed since is refused, alone and among those selected", {
    when() {
        const asPayroll = (service, parameters) => asUser(users.payroll, () => system(() => invoke(service, parameters)))
        const listed = id =>
            asUser(users.payApprover, () => system(() => invoke(S + "find#Adjustments", {show: "decide"}))).adjustments.find(
                row => row.payrollInputId === id
            )
        const now = id => {
            const input = ec.entity.find("mantle.humanres.payroll.PayrollInput").condition({payrollInputId: id}).disableAuthz().one()
            return input.statusId + " " + input.amount.toString()
        }
        const decides = (path, parameters) =>
            asUser(users.payApprover, () => links.told("apps/People/Payroll/PayAdjustments/" + path, {show: "decide", ...parameters}))
        const [changed, other] = ["150", "80"].map(
            amount =>
                asPayroll(S + "store#Adjustment", {
                    partyRelationshipId: employmentId,
                    payrollComponentId: state.bonus,
                    inputDate: "2026-03-11",
                    amount,
                    reason: "Spec revision"
                }).payrollInputId
        )
        const before = [listed(changed), listed(other)]
        const [{revision}] = before
        asPayroll(S + "store#Adjustment", {payrollInputId: changed, expectedRevision: revision, amount: "900", reason: "More"})
        const approve = row =>
            decides("decideAdjustment", {
                payrollInputId: row.payrollInputId,
                decision: "approve",
                recordRevision: row.revision
            })
        // told, no error: the page is drawn again with what it is now
        const alone = approve(before[0])
        const afterAlone = now(changed)
        const selected = decides("approveSelected", {selectedIds: before.map(row => row.leadInputId + "@" + row.revision).join(",")})
        const together = [now(changed), now(other)]
        // looked at again, it is approved as it is now
        const again = approve(listed(changed))
        return {alone, afterAlone, selected, together, again, last: now(changed)}
    },
    then({alone, afterAlone, selected, together, again, last}) {
        alone == ["This adjustment changed since it was read; open it again"]
        selected == ["1 adjustment approved; not approved: Ines Varga: This adjustment changed since it was read; open it again"]
        afterAlone == "PinProposed 900"
        together == ["PinProposed 900", "PinApproved 80"]
        again == ["Adjustment approved"]
        last == "PinApproved 900"
    }
})
