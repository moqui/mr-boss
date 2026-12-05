// People's pay run screens (impl-people P25; design-people §8 PayRuns, PayRunDetail): the payroll operator's one html render of
// PayRunDetail's Calculate and review with Ines opened (her lines with their explanations, the progress, Leon in error with his
// reason, Calculate offered), the payroll approver's one html render of PayRuns (the run, its errors, no New pay run for the
// approver), and People's Today: the payroll exceptions are the payroll operator's alone; no People screen writes a sharedLinks
// screen path as a plain URL (PPL-UI-001). Mantle's rules (each employee in its own
// unit, the split, the approval, consumed inputs) are Mantle's PayRuns; the access case (creating a run payroll's, HR refused with
// the same parameters, Services' group missing to Retail's payroll, the screens) is PeoplePayrollAccess's. The usable-when walk is the
// acceptance PeoplePayRunsUsable. Run: ./moq test mr-boss --spec PeoplePayRuns
const lib = ec.resource.script("component://mr-boss/test/People/PeopleSpecLib.js")
const {ids, users, asUser, system, invoke, page, deviceRequest} = lib
const S = "mantle.humanres.PayrollRunServices."
const prefix = "PPL_SPEC_PRN"
const inesEmp = "BOSS_PPL_INES_EMP"
const state = {}

spec({
    setupSpec() {
        login("john.doe")
        // Retail's monthly salaried group, its April, a salary structure, Ines assigned with a salary and Leon assigned with none,
        // made as data: the configuration and assignment flows are their own phases'
        system(() => {
            state.group = prefix + "_G"
            call("create#mantle.humanres.payroll.PayrollGroup", {
                payrollGroupId: state.group,
                organizationPartyId: ids.organizationId,
                groupName: "Spec salaried staff",
                currencyUomId: "USD",
                timePeriodTypeId: "PayrollMonth",
                firstPeriodFromDate: "2026-04-01",
                periodsPerYear: 12,
                payDateOffsetDays: 0,
                prorationEnumId: "PprCalendarDays",
                timeBasisEnumId: "PtbSchedule",
                payrollLocalizationId: "PlzDemonstration",
                liveEnabled: "N",
                fromDate: 0
            })
            const existing = ec.entity
                .find("mantle.party.time.TimePeriod")
                .condition({partyId: ids.organizationId, timePeriodTypeId: "PayrollMonth", fromDate: "2026-04-01"})
                .one()
            state.april = existing
                ? existing.timePeriodId
                : call("mantle.party.TimeServices.create#TimePeriod", {
                      partyId: ids.organizationId,
                      timePeriodTypeId: "PayrollMonth",
                      fromDate: "2026-04-01",
                      thruDate: "2026-04-30"
                  }).timePeriodId
            call("create#mantle.humanres.payroll.PayrollGroupPeriod", {
                payrollGroupId: state.group,
                timePeriodId: state.april,
                payDate: "2026-04-30"
            })
            const componentId = prefix + "_C_SAL"
            call("create#mantle.humanres.payroll.PayrollComponent", {
                payrollComponentId: componentId,
                organizationPartyId: ids.organizationId,
                componentCode: prefix + "_SAL",
                componentName: "Spec monthly salary",
                componentKindEnumId: "PckEarning"
            })
            call("create#mantle.humanres.payroll.PayrollComponentTerm", {
                payrollComponentId: componentId,
                statusId: "PtsPublished",
                fromDate: 0,
                basisEnumId: "PcbFormula",
                formula: "round(annualSalary / periodsPerYear, 2)",
                inputNames: "annualSalary,periodsPerYear",
                currencyUomId: "USD"
            })
            state.structure = prefix + "_S"
            call("create#mantle.humanres.payroll.PayrollStructure", {
                payrollStructureId: state.structure,
                organizationPartyId: ids.organizationId,
                structureName: "Spec salaried",
                currencyUomId: "USD",
                payBasisEnumId: "PpbSalaried",
                statusId: "PtsPublished",
                fromDate: 0
            })
            call("create#mantle.humanres.payroll.PayrollStructureComponent", {
                payrollStructureId: state.structure,
                payrollComponentId: componentId,
                statusId: "PtsPublished",
                fromDate: 0,
                sequenceNum: 1
            })
            for (const [partyRelationshipId, partyId] of [
                [inesEmp, ids.reportPartyId],
                ["BOSS_PPL_LEON_EMP", ids.unmanagedPartyId]
            ])
                call("create#mantle.humanres.payroll.PayrollAssignment", {
                    partyRelationshipId,
                    partyId,
                    organizationPartyId: ids.organizationId,
                    payrollStructureId: state.structure,
                    payrollGroupId: state.group,
                    isPrimary: "Y",
                    fromDate: "2026-04-01 00:00:00"
                })
            call("create#mantle.humanres.employment.EmploymentSalary", {
                partyRelationshipId: inesEmp,
                fromDate: "2026-04-01 00:00:00",
                amount: "48000",
                currencyUomId: "USD",
                timePeriodTypeId: "PayrollYear"
            })
        })
        const asPayroll = (service, parameters) => asUser(users.payroll, () => system(() => invoke(service, parameters)))
        state.runId = asPayroll(S + "create#Run", {payrollGroupId: state.group, timePeriodId: state.april}).payrollRunId
        state.calculated = asPayroll(S + "calculate#Run", {payrollRunId: state.runId})
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature(
    "PayRunDetail's one html render as the payroll operator: Ines's lines explained, Leon in error, the progress, Calculate",
    {
        when() {
            const rendered = asUser(users.payroll, () =>
                page("Payroll/PayRunDetail", {payrollRunId: state.runId, step: "review", partyRelationshipId: inesEmp}, "html")
            )
            const out = rendered.output
            const problems = []
            for (const text of [
                "Pay run Spec salaried staff",
                "Calculate and review",
                "Spec monthly salary",
                "4,000.00",
                "round(annualSalary / periodsPerYear, 2)",
                "The structure pays a salary",
                "Progress",
                "Calculate",
                "Preview only",
                // P25 review: a run not approved is cancelled from its record
                "Cancel run"
            ])
                if (!out.includes(text)) problems.push("missing " + text)
            return {status: rendered.status, errors: rendered.errors, problems, calculated: state.calculated}
        },
        then({status, errors, problems, calculated}) {
            status == 200
            errors.length == 0
            problems.join("; ") == ""
            calculated.calculatedCount >= 1
            calculated.errorCount >= 1
        }
    }
)

feature("PayRuns' one html render as the payroll approver, and payroll exceptions on Today for the payroll operator alone", {
    when() {
        const rendered = asUser(users.payApprover, () =>
            deviceRequest("apps/People/Payroll/PayRuns", {payrollGroupId: state.group, lastStandalone: "-2"}, null, "html")
        )
        const today = user =>
            Array.from(
                asUser(user, () => system(() => invoke("ironstone.people.ContextServices.get#TodayItems", {}))).items || []
            )
                .filter(item => item.kind === "payroll")
                .map(item => item.title)
        return {
            status: rendered.status,
            errors: rendered.errors,
            listsRun: rendered.output.includes("Spec salaried staff"),
            runHref: rendered.output.match(/href="([^"]*PayRunDetail[^"]*)"/)?.[1],
            // shown disabled with the access it needs, not offered
            offersNew: rendered.output.includes("New pay run") && !rendered.output.includes('aria-label="New pay run: Needs'),
            payrollToday: today(users.payroll),
            approverToday: today(users.payApprover)
        }
    },
    then({status, errors, listsRun, runHref, offersNew, payrollToday, approverToday}) {
        status == 200
        errors.length == 0
        listsRun
        runHref.startsWith("/apps/People/Payroll/PayRunDetail?") || runHref.startsWith("/qapps/People/Payroll/PayRunDetail?")
        runHref.includes("payrollRunId=" + state.runId)
        !offersNew
        payrollToday.some(title => title.includes("Spec salaried staff") && title.includes("in error"))
        // no amount and no person in the item
        payrollToday.every(title => !title.includes("4,000") && !title.includes("Leon"))
        approverToday.length == 0
    }
})

// PPL-UI-001 and its R8 review: a People screen links another screen of the app through a sharedLinks value, a //People screen path
// the screen URL resolver turns into the app's URL; written as url-type="plain" the browser reads People as a host name and leaves
// the application (Goals' Back to the review, Clock's Request leave, Attendance's Time import, a claim's invoice were found so)
feature("no People screen writes a sharedLinks screen path as a plain URL", {
    when() {
        const files = []
        const walk = ref => {
            for (const entry of Array.from(ref.getDirectoryEntries() || [])) {
                if (entry.isDirectory()) walk(entry)
                else if (String(entry.getLocation()).endsWith(".xml")) files.push(entry)
            }
        }
        walk(ec.resource.getLocationReference("component://mr-boss/screen/People"))
        for (const location of ["screen/Shared/PeopleSelfService.xml", "screen/Shared/PeopleMyInterview.xml"])
            files.push(ec.resource.getLocationReference("component://mr-boss/" + location))
        const problems = []
        for (const file of files) {
            const text = String(file.getText())
            const linked = new Set()
            // a name set from an expression that reads sharedLinks, in a script or a set
            for (const found of text.matchAll(/(?:^|[\s;{(,])(\w+)\s*=(?!=)[^\n]*\bsharedLinks\b/gm)) linked.add(found[1])
            for (const found of text.matchAll(/field="(\w+)"\s+from="[^"]*\bsharedLinks\b/g)) linked.add(found[1])
            for (const found of text.matchAll(/<link\s+url="\$\{(\w+)\}"[^>]*?url-type="plain"/g))
                if (linked.has(found[1])) problems.push(String(file.getLocation()).replace(/^.*\/screen\//, "") + ": " + found[1])
        }
        return {count: files.length, problems}
    },
    then({count, problems}) {
        count > 50
        problems == []
    }
})
