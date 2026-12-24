// Every Accounting route renders real fixtures, including shared mounts and reviewed statement snapshots; a .qvue screen (no qvt in
// its render-modes) answers its component in qvue, as the shell asks for it.
const root = "component://mr-boss/screen/Accounting.xml"
const helper = ec.resource.script("component://mr-boss/test/Accounting/AccountingSpecLib.js")

spec({
    setup() {
        login("john.doe")
        ec.artifactExecution.disableAuthz()
    }
})
feature("all implemented Accounting screens render their fixture content in qvt and tui", {
    when() {
        const files = [],
            failures = []
        const fixtures = helper.routeFixtures()
        ec.resource.getLocationReference(root).walkChildTree(files, null)
        const screens = files.filter(file => file.location.endsWith(".xml") && file.path !== "Accounting")
        const pathOf = file => file.path.substring("Accounting/".length)
        const paths = new Set(screens.map(pathOf))
        const qvuePaths = new Set(
            screens
                .filter(file => /render-modes="vue,qvue[",]/.test(ec.resource.getLocationReference(file.location).getText()))
                .map(pathOf)
        )
        // Shared Customer360 is mounted by screen location, so a filesystem walk alone misses it and its tabs.
        for (const path of Object.keys(fixtures)) paths.add(path)
        for (const path of paths) {
            const fixture = fixtures[path]
            const parameters = Object.assign(
                {organizationPartyId: helper.ids.organizationPartyId, lastStandalone: "-2"},
                fixture?.parameters || {}
            )
            for (const mode of [qvuePaths.has(path) ? "qvue" : "qvt", "tui"]) {
                const renderer = ec.screen.makeTest().rootScreen(root).renderMode(mode)
                if (mode === "qvt") renderer.withStaticData()
                const rendered = renderer.render(path, parameters, null)
                const output = String(rendered.output || "")
                if (
                    rendered.status !== 200 ||
                    rendered.errorMessages.length ||
                    /Error rendering|Exception in render/.test(output)
                )
                    failures.push(path + " " + mode + ": " + rendered.status + " " + rendered.errorMessages.join(" | "))
                if (fixture && !output.includes(fixture.text))
                    failures.push(path + " " + mode + ": no " + JSON.stringify(fixture.text))
                if (mode === "qvue" && !output.includes("module.exports")) failures.push(path + " qvue: no component")
                // the qvt of a server-static screen is its template with each state it may show: html has the one it shows
                const shown =
                    fixture && mode === "qvt" && /\bqvtStatic\b/.test(output) ? helper.page(path, parameters, "html").output : output
                if (fixture && /(?:Invoice|Customer|Payment) (?:not available|is unavailable)/.test(shown))
                    failures.push(path + " " + mode + ": fixture record is unavailable")
                if (mode === "tui") {
                    try {
                        JSON.parse(output)
                    } catch (error) {
                        failures.push(path + " invalid TUI JSON: " + output.slice(0, 100))
                    }
                }
                ec.message.clearErrors()
            }
        }
        if (failures.length) log.warn(`Accounting screen failures:\n${failures.join("\n")}`)
        return {failures}
    },
    then({failures}) {
        failures == []
    }
})

feature("issued payment documents render their actual frozen receipt in html and print", {
    when() {
        const failures = []
        for (const mode of ["html", "html-print"]) {
            const result = helper.page(
                "Payments/PaymentPrint",
                {
                    paymentId: helper.ids.paymentDeliveredId,
                    outputType: "receipt"
                },
                mode
            )
            if (
                result.status !== 200 ||
                result.errors.length ||
                !result.output.includes(helper.ids.paymentDeliveredId) ||
                result.output.includes("This payment document is not available")
            )
                failures.push(mode + ": issued receipt missing or render failed")
        }
        return {failures}
    },
    then({failures}) {
        failures == []
    }
})

feature("invoice and reviewed statement print outputs contain the actual finalized document", {
    when() {
        const fixtures = helper.routeFixtures()
        const failures = []
        for (const path of ["Receivables/InvoicePrint", "Receivables/StatementPrint"]) {
            for (const mode of ["html", "html-print"]) {
                const rendered = helper.page(path, fixtures[path].parameters, mode)
                if (rendered.status !== 200 || rendered.errors.length || !rendered.output.includes(helper.ids.finalizedInvoiceId))
                    failures.push(path + " " + mode + ": finalized invoice missing or render failed")
                if (
                    rendered.output.includes("Preview a statement before printing") ||
                    rendered.output.includes("Invoice not available")
                )
                    failures.push(path + " " + mode + ": empty or unavailable print")
            }
        }
        return {failures}
    },
    then({failures}) {
        failures == []
    }
})
