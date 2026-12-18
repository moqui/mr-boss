// Maintenance reports in BOSS (impl-maintenance P17; design-maintenance §8 Reports and WorkStatusReport, §1.4 Shipped reports;
// Insights' registries, impl-insights §7): Maintenance's catalogue lists its reports to a maintenance reader, the cost report
// (P11's) to the cost reader alone, and refuses a technician and another app's user, and Insights' catalog shows the same entries;
// the registrations name existing services and screens; the shipped datasets' documents carry no amount, cost or rate and every
// shipped definition loads; Work status's and the Reports landing's one qvt render each (the supervisor's: the demo's open work by
// team, its rows opening WorkOrderDetail, the CSV and Print offered; the landing's cards and report links); each report's CSV is its
// rows alone, every outcome named (review R2); the work orders dataset read through Insights is each reader's own organization's,
// a Retail reader never Services' rows whatever they send (review R3). The counting rules are
// Mantle's MaintenanceReports; the access rule is MaintenanceRecordAccess'; the "usable when" is the acceptance MaintenanceReportsWalk.
// Run: ./moq test mr-boss --spec MaintenanceReports
const lib = ec.resource.script("component://mr-boss/test/Maintenance/MaintenanceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page} = lib
const catalogue = "ironstone.maintenance.ReportServices.get#ReportCatalogue"
const documents = ["BossMaintenanceWorkOrder", "BossMaintenanceOccurrence", "BossMaintenanceOutage"]
const definitions = [
    "boss-maintenance-work-status",
    "boss-maintenance-pm-compliance",
    "boss-maintenance-outages",
    "boss-maintenance-operations",
    "boss-maintenance-overdue-pm",
    "boss-maintenance-resource-down",
    "boss-maintenance-generation-failed"
]
const entryIdsOf = user =>
    asUser(user, () => Array.from(invoke(catalogue, {appRoot: "Maintenance"}).reports || []).map(row => row.entryId))

spec({
    setupSpec() {
        login("john.doe")
    }
})

feature(
    "the catalogue is a maintenance reader's, in Insights' catalog too; the registrations hold; the datasets carry no amount",
    {
        when() {
            const insightsEntries = Array.from(invoke("ironstone.insights.RegistryServices.find#Reports", {}).reports || [])
                .map(row => row.entryId)
                .filter(id => id.startsWith("Maintenance."))
            const registered = system(() => ({
                catalog: Array.from(
                    ec.entity.find("ironstone.insights.ReportCatalogEntry").condition("ownerAppCode", "Maintenance").list()
                ),
                metrics: Array.from(
                    ec.entity.find("ironstone.insights.MetricRegistration").condition("ownerAppCode", "Maintenance").list()
                ),
                providers: Array.from(
                    ec.entity.find("ironstone.insights.AttentionProvider").condition("ownerAppCode", "Maintenance").list()
                ),
                classes: Array.from(
                    ec.entity.find("ironstone.insights.DatasetClass").condition("domainOwner", "Maintenance").list()
                ),
                fields: Array.from(
                    ec.entity.find("moqui.entity.document.DataDocumentField").condition("dataDocumentId", "in", documents).list()
                ).map(row => row.fieldNameAlias || String(row.fieldPath).split(":").pop())
            }))
            const problems = []
            for (const row of registered.metrics)
                if (!ec.service.getServiceDefinition(row.serviceName)) problems.push(row.metricRegistrationId + " names " + row.serviceName)
            for (const row of registered.providers)
                if (!ec.service.getServiceDefinition(row.countService))
                    problems.push(row.attentionProviderKey + " names " + row.countService)
            for (const row of registered.catalog.concat(registered.providers)) {
                const parts = String(row.routePath).split("/")
                const parent = ec.resource.getLocationReference(
                    "component://mr-boss/screen/" + parts.slice(0, -1).join("/") + ".xml"
                )
                const file = ec.resource.getLocationReference("component://mr-boss/screen/" + row.routePath + ".xml")
                if (!file.getExists() && !String(parent.getText()).includes('name="' + parts[parts.length - 1] + '"'))
                    problems.push((row.reportCatalogEntryId || row.attentionProviderKey) + " opens " + row.routePath)
            }
            const loaded = definitions.map(definitionId => {
                const found = invoke("org.moqui.report.ReportServices.get#Definition", {definitionId}).definition || {}
                return definitionId + " " + found.type
            })
            return {
                reader: entryIdsOf(users.reader),
                supervisor: entryIdsOf(users.supervisor),
                cost: entryIdsOf(users.cost),
                tech: asUser(users.tech, () => refusal(catalogue, {appRoot: "Maintenance"})),
                otherApp: asUser(users.otherApp, () => refusal(catalogue, {appRoot: "Maintenance"})),
                insightsEntries,
                registered,
                problems,
                loaded
            }
        },
        then({reader, supervisor, cost, tech, otherApp, insightsEntries, registered, problems, loaded}) {
            reader == ["Maintenance.WorkStatus", "Maintenance.PreventiveCompliance"]
            supervisor == reader
            // the cost entry is the cost reader's alone (P11's report)
            cost == ["Maintenance.WorkStatus", "Maintenance.PreventiveCompliance", "Maintenance.Cost"]
            tech.includes("PERMISSION_DENIED")
            otherApp != ""
            // the system administrator, who reads maintenance work, sees the same entries in Insights' catalog
            insightsEntries.sort() == ["Maintenance.Cost", "Maintenance.PreventiveCompliance", "Maintenance.WorkStatus"]
            registered.metrics.map(row => row.metricRegistrationId).sort() ==
                ["Maintenance.Backlog", "Maintenance.OnTimePm", "Maintenance.OverduePm"]
            registered.providers.length == 3
            registered.classes.length == 3
            problems == []
            // restricted values: no amount, cost, rate or price in any shipped document
            registered.fields.length > 30
            registered.fields.filter(name => /amount|cost|price|^rate|Rate[A-Z]|Rate$/i.test(name) && !/Date$/.test(name)) == []
            loaded ==
                [
                    "boss-maintenance-work-status dataset",
                    "boss-maintenance-pm-compliance dataset",
                    "boss-maintenance-outages dataset",
                    "boss-maintenance-operations dashboard",
                    "boss-maintenance-overdue-pm alert",
                    "boss-maintenance-resource-down alert",
                    "boss-maintenance-generation-failed alert"
                ]
        }
    }
)

feature("Work status's and the Reports landing's one render each, as the supervisor", {
    when() {
        const status = asUser(users.supervisor, () =>
            page("Reports/WorkStatusReport", {lastStandalone: "true", organizationPartyId: ids.organizationId})
        )
        // the landing's period (its date-period field) opens each report with the report's own date-period field
        const overview = asUser(users.supervisor, () =>
            page("Reports/Overview", {lastStandalone: "true", reportDate_from: "2026-08-01", reportDate_thru: "2026-10-31"})
        )
        // the operations dashboard (Big-Reviews1 6.9, D-2): the supervisor reads its datasets; the technician none, so nothing
        const techPanels = asUser(users.tech, () =>
            system(() =>
                invoke("ironstone.shared.ReportEmbedServices.get#EmbeddablePanels", {definitionId: "boss-maintenance-operations"})
            )
        )
        return {status, overview, techPanels}
    },
    then({status, overview, techPanels}) {
        status.errors == []
        status.output.includes("Totals")
        status.output.includes("By team")
        status.output.includes("Facilities maintenance")
        // the demo's air handler leak is open: backlog, a row; the rows export as CSV
        status.output.includes(ids.inProgressOrderId)
        status.output.includes("renderMode=csv")
        status.output.includes("Print")
        // Print is a screen link to this report's print view with its options, in a new window, not a literal /apps URL
        const printLink = /<[^<>]*href="[^"]*\/Reports\/WorkStatusReport\?[^"]*renderMode=html-print[^"]*"[^<>]*>/
        const print = (status.output.replace(/&amp;/g, "&").match(printLink) || [""])[0]
        print.includes("organizationPartyId=" + ids.organizationId) && print.includes("pageNoLimit=true")
        print.includes('target="_blank"')
        !status.output.includes("/apps/Maintenance/Reports/WorkStatusReport")
        !/amount|cost/i.test(status.output.replace(/costCenter|Cost centre/g, ""))
        overview.errors == []
        overview.output.includes("Work status · backlog now")
        overview.output.includes("PM compliance · on time")
        overview.output.includes("Downtime · resources down")
        overview.output.includes("Reports/WorkStatusReport")
        const landing = overview.output.replace(/&amp;/g, "&")
        landing.includes("WorkStatusReport?statusDate_from=2026-08-01&statusDate_thru=2026-10-31")
        landing.includes("PreventiveComplianceReport?dueDate_from=2026-08-01&dueDate_thru=2026-10-31")
        !landing.includes("reportDate_from=2026-08-01&")
        // the cards and the report links are screen paths from the landing, not literal /qapps URLs
        overview.output.includes("/Equipment/Downtime?open=true") && !overview.output.includes("/qapps/Maintenance/")
        overview.output.includes("Maintenance operations") && overview.output.includes("Work orders by status")
        !overview.output.includes("Not available")
        techPanels.panelIds == [] && techPanels.panelCount == 3
    }
})

// Review R2: an export is the report's rows alone (no totals' list before them, whose conditional labels left blank cells), with the
// columns of the form and no other, and PM compliance names each outcome (its render-mode cell wrote nothing in a CSV)
feature("each report's CSV is its rows alone, every column named and filled", {
    when() {
        const csv = (path, parameters) =>
            asUser(users.supervisor, () =>
                page(path, Object.assign({pageNoLimit: "true", lastStandalone: "true"}, parameters), "csv")
            )
        // a CSV starts with a UTF-8 BOM, so Excel reads it as UTF-8; the rows are what follows it
        const lines = out => out.output.replace(/^\uFEFF/, "").split("\n").filter(line => line.trim())
        const status = csv("Reports/WorkStatusReport", {organizationPartyId: ids.organizationId})
        // the due period's thru day is in it: November's obligation, due 2026-11-14 09:00 America/Chicago, on its last day
        const compliance = csv("Reports/PreventiveComplianceReport", {dueDate_from: "2026-08-01", dueDate_thru: "2026-11-14"})
        return {
            status: lines(status),
            statusBom: status.output.startsWith("\uFEFF") && !status.output.slice(1).includes("\uFEFF"),
            statusErrors: status.errors,
            compliance: lines(compliance),
            complianceErrors: compliance.errors
        }
    },
    then({status, statusBom, statusErrors, compliance, complianceErrors}) {
        statusErrors == []
        statusBom
        status[0] == "Work order,Name,State at the end,Counted as,For,Team,Technicians,Due,Days open,Source,Kind,Organization"
        status.some(line => line.startsWith(ids.inProgressOrderId + ","))
        !status.some(line => /^(Measure|Group),/.test(line))
        !/amount|cost/i.test(status.join("\n"))
        complianceErrors == []
        compliance[0] == "Plan,For,Due,Outcome,Satisfied,Work order,Note"
        // the demo filter plan's August, September and October obligations: on time, late and skipped, each named, and
        // November's, due on the period's last day (a period through the day before leaves it out: MaintenancePlans)
        compliance.length == 5
        compliance.slice(1, 4).map(line => line.split(",")[3]) == ["On time", "Late", "Skipped"]
        compliance[4].split(",")[2].startsWith("2026-11-14")
    }
})

// Review R3: the work orders dataset through Insights is scoped by Mantle's organization row filter on the document's
// organization: Retail's Insights reader reads Retail's work orders and never Services', whatever filter they send, and
// Services' reader Services' alone. The documents are indexed here (the demo's air handler leak and a
// spec-local Retail work order's document), the Retail one deleted at the end.
feature("the work orders dataset is each reader's own organization's, through Insights", {
    when() {
        const R = "org.moqui.report.ReportServices."
        const retailDocId = "MNT_RPT_RETAIL_DOC"
        const datasetId = "boss-maintenance-work-status"
        const range = {from: "now-1d", thru: "now+1d"}
        system(() => {
            const services = Array.from(
                ec.entity.getDataDocuments("BossMaintenanceWorkOrder", {workEffortId: ids.inProgressOrderId})
            )
            const retail = Object.assign({}, services[0], {
                _id: retailDocId,
                workEffortId: retailDocId,
                workEffortName: "Retail forklift spec work",
                organizationPartyId: ids.otherOrganizationId,
                assetId: ids.otherAssetId,
                facilityId: ids.otherFacilityId
            })
            ec.search.indexDocuments(services.concat([retail]))
        })
        const seen = (user, extra) =>
            asUser(user, () => {
                const out = invoke(R + "query#Documents", Object.assign({datasetId, pageSize: 200}, range, extra || {}))
                return Array.from(out.hits || [])
                    .map(hit => hit.body?.workEffortId)
                    .filter(id => id === ids.inProgressOrderId || id === retailDocId)
                    .sort()
                    .join(",")
            })
        // Big-Reviews1 (Easy-Wins D-4): the work order's equipment under Insights' records, its work orders from the same
        // dataset as the reader reads it: Services' reader sees the order, Retail's reader the record not available
        const assetId = system(
            () =>
                ec.entity
                    .find("mantle.work.maintenance.MaintenanceWorkOrder")
                    .condition("workEffortId", ids.inProgressOrderId)
                    .one().assetId
        )
        const equipment = user =>
            asUser(
                user,
                () =>
                    invoke("ironstone.insights.DrillServices.get#Record", {recordType: "EquipmentDetail", recordId: assetId})
                        .record || {}
            )
        try {
            const own = equipment("insights.services")
            const other = equipment("insights.reader")
            return {
                retailDocId,
                retail: seen("insights.reader"),
                forged: seen("insights.reader", {queryString: "organizationPartyId:" + ids.organizationId}),
                services: seen("insights.services"),
                ownFound: own.recordFound,
                ownOrders: Array.from(own.sources || [])
                    .filter(source => source.title == "Maintenance work orders")
                    .flatMap(source => Array.from(source.rows || []).map(row => JSON.stringify(row)))
                    .join(" "),
                otherFound: !!other.recordFound
            }
        } finally {
            system(() => ec.search.deleteDocument("BossMaintenanceWorkOrder", retailDocId))
        }
    },
    then({retailDocId, retail, forged, services, ownFound, ownOrders, otherFound}) {
        retail == retailDocId
        // asking for Services' rows by name finds none of them
        forged == ""
        services == ids.inProgressOrderId
        ownFound == true
        ownOrders.includes(ids.inProgressOrderId)
        otherFound == false
    }
})
