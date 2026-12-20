const C = "ironstone.products.CatalogServices.",
    R = "mantle.product.CatalogRecordServices.",
    S = "ironstone.products.CheckServices."
function as(user, fn) {
    login(user)
    const disabled = ec.artifactExecution.disableAuthz()
    try {
        return fn()
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}
function invoke(n, p) {
    try {
        const out = call(n, p) || {},
            error = ec.message.getErrorsString()
        ec.message.clearErrors()
        return Object.assign({}, out, {error})
    } catch (e) {
        ec.message.clearErrors()
        return {error: String(e.message || e)}
    }
}
spec({
    cleanup() {
        ec.message.clearErrors()
        ec.artifactExecution.enableAuthz()
    }
})
feature("catalog checks at #path render in #mode with guarded readiness evidence", {
    where: ["CatalogChecks"].flatMap(path => ["qvt", "html", "tui"].map(mode => ({path, mode}))),
    expect({path, mode}) {
        const r = as("catalog.admin", () =>
            ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode(mode)
                .withStaticData()
                .render(
                    path,
                    {
                        runChecks: true,
                        productIds: "BOSS_CHK_EMPTY,BOSS_CHK_DUP_A,BOSS_PRD_PACK",
                        checkIds: "requiredFields,identifiers,legacyPacks"
                    },
                    null
                )
        )
        if (r.errorMessages.length) log.warn(r.errorMessages.join(" | "))
        r.status == 200
        r.errorMessages.length == 0
        !/Error rendering|Exception in render/.test(r.output)
    }
})
feature("Home incomplete counts and report retries use the same native checks without exposing prices to readers", {
    when() {
        return as("catalog.reader", () => ({
            home: call(C + "get#CatalogSummary", {}),
            report: call(S + "get#CheckContext", {
                runChecks: true,
                productIds: "BOSS_CHK_EMPTY,BOSS_CHK_DUP_A,BOSS_PRD_PACK,BOSS_PRD_OTHER",
                checkIds: "requiredFields,identifiers,legacyPacks"
            }),
            denied: invoke("mantle.product.CatalogCheckServices.validate#Catalog", {
                productIds: ["BOSS_PRD_OWN"],
                checkIds: ["estimates", "prices"]
            })
        }))
    },
    then({home, report, denied}) {
        home.summary.incomplete >= 1
        home.summary.missingPrice == null
        report.issueRows.some(r => r.checkId === "requiredFields")
        report.issueRows.some(r => r.checkId === "identifiers")
        report.issueRows.some(r => r.checkId === "legacyPacks")
        report.issueRows.some(r => r.productId === "BOSS_PRD_OTHER" && r.checkId === "record")
        !JSON.stringify(report).includes("Retail catalog sample")
        denied.error.includes("authority")
    }
})
// Big-Reviews1 (Easy-Wins A1-9): the Products today-source counts the incomplete products for a catalog editor, who may
// complete them, and gives a reader, who may not, none; another user's Today gets nothing
feature("Today counts incomplete products for a catalog editor, none for a reader or another user's Today", {
    when() {
        const today = (user, userId) =>
            as(user, () => {
                ec.artifactExecution.enableAuthz()
                return Array.from(call(C + "get#TodayItems", {userId: userId || ec.user.userId}).items || [])
            })
        const editor = today("catalog.edit")
        return {
            editor: editor.map(item => item.kind),
            incomplete: editor.find(item => item.kind == "productsincomplete") || {},
            reader: today("catalog.reader").map(item => item.kind),
            other: today("catalog.edit", "EX_JOHN_DOE").length
        }
    },
    then(r) {
        r.editor.includes("productsincomplete")
        r.incomplete.title.endsWith(" Products missing a required field")
        r.incomplete.url == "/qapps/Products/CatalogChecks?runChecks=true&checkIds=requiredFields&severity=error"
        r.reader == []
        r.other == 0
    }
})
feature("even for a price editor, price warnings are requested separately from Home and Today", {
    when() {
        return as("john.doe", () => ({
            summary: call(C + "get#CatalogSummary", {}).summary,
            items: call(C + "get#TodayItems", {userId: ec.user.userId}).items,
            report: call(S + "get#CheckContext", {runChecks: true, productIds: "BOSS_CHK_EMPTY", checkIds: "prices"})
        }))
    },
    then({summary, items, report}) {
        summary.missingPrice == null
        !items.some(item => item.kind.toLowerCase().includes("price"))
        report.issueRows.some(row => row.productId === "BOSS_CHK_EMPTY" && row.checkId === "prices")
    }
})
feature("severity-filtered check contexts count only their displayed issues and incomplete products", {
    when() {
        return as("catalog.reader", () => {
            const parameters = {
                runChecks: true,
                productIds: ["BOSS_CHK_EMPTY", "BOSS_CHK_DUP_A", "BOSS_PRD_PACK"],
                checkIds: ["requiredFields", "identifiers", "legacyPacks"]
            }
            return {
                errors: call(S + "get#CheckContext", Object.assign({}, parameters, {severity: "error"})),
                warnings: call(S + "get#CheckContext", Object.assign({}, parameters, {severity: "warning"}))
            }
        })
    },
    then({errors, warnings}) {
        errors.issueRows.length > 0
        errors.issueRows.every(row => row.severity === "error")
        errors.issueCount == errors.issueRows.length
        errors.incompleteCount == new Set(errors.issueRows.map(row => row.productId).filter(Boolean)).size
        warnings.issueRows.length > 0
        warnings.issueRows.every(row => row.severity === "warning")
        warnings.issueCount == warnings.issueRows.length
        warnings.incompleteCount == 0
    }
})
feature("check CSV retains error and warning severities without an empty retry action column", {
    when() {
        return as("catalog.reader", () => ec.screen.makeTest().rootScreen("component://mr-boss/screen/Products.xml")
            .renderMode("csv").render("CatalogChecks/Index", {
                runChecks: true, productIds: "BOSS_CHK_EMPTY,BOSS_PRD_PACK", checkIds: "requiredFields,legacyPacks"
            }, null))
    },
    then(rendered) {
        rendered.status == 200
        rendered.errorMessages.length == 0
        rendered.output.includes(",error,")
        rendered.output.includes(",warning,")
        !rendered.output.split(/\r?\n/)[0].includes("Retry")
    }
})
feature("activation uses native readiness checks and refuses a duplicate identifier without changing status", {
    when() {
        return as("catalog.edit", () => ({
            report: call("mantle.product.CatalogCheckServices.validate#Catalog", {
                productIds: ["BOSS_CHK_DUP_A"],
                checkIds: ["identifiers"]
            }),
            attempt: invoke(R + "transition#ProductStatus", {productId: "BOSS_CHK_DUP_A", statusId: "PrdActive"}),
            after: call(C + "get#ProductDetail", {productId: "BOSS_CHK_DUP_A"})
        }))
    },
    then({report, attempt, after}) {
        report.valid == false
        attempt.error.includes("already assigned")
        after.detail.product.statusId == "PrdDraft"
    }
})
