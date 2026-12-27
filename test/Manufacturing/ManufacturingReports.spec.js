// Manufacturing reports (impl-manufacturing P16, design-manufacturing §9 and Home's Kpis): Home shows the plant's Kpis this
// month, each opening its report with the same filters, and counts the work orders completed this month; a production reader
// gets the cost report's quantities and no money columns on screen and in the export, a financial reader the amounts; each
// report renders with its scope and as-of time, and the performance report its factors and downtime. On the demo data (demo/24Manufacturing.xml, demo/44Warehouse.xml).
// Run: ./moq test mr-boss --spec ManufacturingReports
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, invoke} = lib
const reports = [
    "WorkOrderStatusReport",
    "MaterialReport",
    "OperationPerformanceReport",
    "LossReport",
    "QualityReport",
    "ProductionCostReport",
    "BillOfMaterialsVarianceReport",
    "PlanningReport"
]
const plant = {facilityId: ids.plantId}
const home = user => asUser(user, () => invoke("ironstone.manufacturing.HomeServices.get#Home", {appRoot: "Manufacturing"}))
// the header of the export's work order rows (the totals come first)
const header = csv =>
    (
        String(csv.output || "")
            .split("\n")
            .find(line => line.startsWith("Work order,")) || ""
    ).split(",")

spec({
    setup() {
        ec.artifactExecution.disableAuthz()
    },
    cleanup() {
        ec.artifactExecution.enableAuthz()
    }
})

feature("Home shows the plant's Kpis this month, each opening its report with the same filters, and counts the completed", {
    when() {
        const reader = home(users.read)
        const finance = home(users.finance)
        const planner = home(users.plan)
        // Home's one html render, as the planner (a production reader without financial read, with Supply planning)
        const page = asUser(users.plan, () => lib.page("Home", {}, "html"))
        const oee = (reader.kpis || []).find(kpi => kpi.kpiId == "oee") || {}
        const shortList = asUser(users.read, () =>
            lib.system(() => invoke("mantle.work.ProductionServices.find#ProductionOrders", {short: "Y", facilityId: reader.plantId}))
        )
        // the hours booked of the planner's Home, and those of the page it opens for the same plant and days
        const utilization = (planner.kpis || []).find(kpi => kpi.kpiId == "utilization") || {}
        const filters = Object.fromEntries(
            String(utilization.url || "")
                .split("?")[1]
                ?.split("&")
                .map(pair => pair.split("=").map(decodeURIComponent)) || []
        )
        const capacity = asUser(users.plan, () => lib.page("Planning/Capacity", filters, "csv"))
        return {reader, finance, page, oee, shortList, utilization, filters, capacity, plannedPlantId: planner.plantId}
    },
    then({reader, finance, page, oee, shortList, utilization, filters, capacity, plannedPlantId}) {
        reader.kpis.map(kpi => kpi.kpiId) == ["completed", "onTime", "oee", "utilization", "scrapRate"]
        // each with its number and what it is of, for who draws it and does not print it
        reader.kpis.every(kpi => kpi.asOf != null && typeof kpi.complete == "boolean" && kpi.value !== undefined)
        reader.kpis.find(kpi => kpi.kpiId == "completed").valueText == String(reader.kpis.find(kpi => kpi.kpiId == "completed").value)
        reader.kpis.filter(kpi => kpi.kpiId != "utilization").every(kpi => kpi.url.startsWith("/qapps/Manufacturing/Reports/"))
        reader.kpis.every(kpi => kpi.valueText != "")
        // utilization is Capacity's, by the names of its filters, and no link for a reader, who may not open Planning
        reader.kpis.find(kpi => kpi.kpiId == "utilization").url == null
        utilization.url.startsWith("/qapps/Manufacturing/Planning/Capacity?")
        filters.plantId == plannedPlantId && filters.loadDate_from != null && filters.loadDate_thru != null
        capacity.errors == [] && capacity.output.includes("Utilization")
        oee.url.startsWith("/qapps/Manufacturing/Reports/OperationPerformanceReport?")
        !reader.plantId || oee.url.includes("facilityId=" + reader.plantId)
        // the month as the days of the report's date-period field
        oee.url.includes("eventDate_from=") && oee.url.includes("eventDate_thru=")
        reader.summary.completedCount != null
        reader.completedLink.includes("WorkOrderStatusReport") && reader.completedLink.includes("completedDate_from=")
        reader.kpiStatus.withheldText.includes("WIP value")
        // WIP value is the financial reader's only, never a zero for others
        finance.kpis.some(kpi => kpi.kpiId == "wipValue")
        page.errors == []
        page.output.includes("On-time completion")
        page.output.includes("Scrap rate")
        // the work order cards are screen paths beside Home, not literal /qapps URLs (R8), each at the plant that was counted
        ["late=Y", "short=Y", "statusId=WeInProgress"].every(filter =>
            new RegExp('href="(?:/[^/"][^"]*)?/WorkOrders/Find\\?(?=[^"]*' + filter + '["&])(?=[^"]*facilityId=[^"&]+["&])').test(page.output)
        )
        !page.output.includes('href="/qapps/Manufacturing/WorkOrders/Find')
        // the short ones' list has as many as the card says
        shortList.orderRowsCount == reader.summary.shortCount
        // of how many open ones, and whether these are all
        reader.summary.shortTruncated == false && reader.summary.shortCheckedCount == reader.summary.openCount
        page.output.includes("Left out without financial read: WIP value")
        // the planner's link to the plant's supply plan (SUPPLY_PLAN_RUN)
        page.output.includes("Supply planning")
    }
})

feature(
    "a reader gets the cost report's quantities and no money columns, on screen and in the export; a financial reader the amounts",
    {
        when() {
            const parameters = Object.assign({basis: "open"}, plant)
            const render = (user, mode) =>
                asUser(user, () =>
                    lib.page("Reports/ProductionCostReport", Object.assign({pageNoLimit: "true"}, parameters), mode)
                )
            return {
                readerHtml: render(users.read, "html"),
                financeHtml: render(users.finance, "html"),
                readerCsv: render(users.read, "csv"),
                financeCsv: render(users.finance, "csv"),
                // the shell's qvt and the terminal's tui, and the loss and BOM variance reports' money columns
                readerQvt: render(users.read, "qvt"),
                readerTui: render(users.read, "tui"),
                financeTui: render(users.finance, "tui"),
                readerVariance: asUser(users.read, () => lib.page("Reports/BillOfMaterialsVarianceReport", plant, "html")),
                financeVariance: asUser(users.finance, () => lib.page("Reports/BillOfMaterialsVarianceReport", plant, "html"))
            }
        },
        then({
            readerHtml,
            financeHtml,
            readerCsv,
            financeCsv,
            readerQvt,
            readerTui,
            financeTui,
            readerVariance,
            financeVariance
        }) {
            readerQvt.errors == [] && readerQvt.output.includes("Cost close")
            readerTui.errors == [] && readerTui.output.includes("Cost close")
            !readerQvt.output.includes("Allocated to output") && !readerQvt.output.includes("Overhead")
            !readerTui.output.includes("Allocated to output") && !readerTui.output.includes("Overhead")
            financeTui.output.includes("Allocated to output")
            readerVariance.errors == [] && !readerVariance.output.includes("Usage variance")
            financeVariance.output.includes("Usage variance")
            readerHtml.errors == []
            readerHtml.output.includes("Cost close")
            !readerHtml.output.includes("Allocated to output")
            readerHtml.output.includes("Left out without financial read")
            financeHtml.errors == []
            financeHtml.output.includes("Allocated to output")
            // the export: the same columns as the screen
            readerCsv.errors == []
            header(readerCsv).includes("Good") && header(readerCsv).includes("Cost close")
            !header(readerCsv).includes("Material") &&
                !header(readerCsv).includes("WIP") &&
                !header(readerCsv).includes("Variance")
            header(financeCsv).includes("Material") &&
                header(financeCsv).includes("WIP") &&
                header(financeCsv).includes("Variance")
        }
    }
)

feature("each report renders for a reader with its scope and as-of time, and the performance report its factors", {
    when() {
        const failures = []
        for (const name of reports) {
            const page = asUser(users.read, () => lib.page("Reports/" + name, plant, "html"))
            if (page.errors.length || !page.output.includes("As of") || !page.output.includes("Show report"))
                failures.push(name + ": " + (page.errors.join(" | ") || "no scope or parameters"))
        }
        const performance = asUser(users.read, () => lib.page("Reports/OperationPerformanceReport", plant, "html"))
        const index = asUser(users.read, () => lib.page("Reports/ReportIndex", {}, "html"))
        return {failures, performance, index}
    },
    then({failures, performance, index}) {
        failures.join("\n") == ""
        performance.output.includes("Availability")
        performance.output.includes("Machine") && performance.output.includes("Downtime by reason")
        index.errors == []
        reports.length == 8
        index.output.includes("BOM variance") && index.output.includes("their cost needs financial read")
    }
})

// P17 (design-manufacturing §11 "Reports and plan snapshots"): each report and Capacity link their print, which renders the
// same filters' scope and rows as html-print
feature("each report and Capacity print with the same filters as html-print", {
    when() {
        const failures = []
        for (const name of reports) {
            const screen = asUser(users.read, () => lib.page("Reports/" + name, plant, "html"))
            const print = asUser(users.read, () => lib.page("Reports/" + name, plant, "html-print"))
            if (!screen.output.includes("renderMode=html-print")) failures.push(name + ": no Print link")
            if (print.errors.length || !print.output.includes("As of") || !print.output.includes(ids.plantId))
                failures.push(name + " print: " + (print.errors.join(" | ") || "no scope"))
        }
        // Capacity's Print link is checked on ManufacturingSchedule's html render
        const capacityPrint = asUser(users.schedule, () => lib.page("Planning/Capacity", {plantId: ids.plantId}, "html-print"))
        return {failures, capacityPrint}
    },
    then({failures, capacityPrint}) {
        failures.join("\n") == ""
        capacityPrint.errors == []
        capacityPrint.output.includes("Assembly line A")
    }
})
