const S = "mantle.product.ProductImportServices.",
    // the wizard's projections are the shared screen's (Shared/DataImport, impl-admin P15), under the Products mount
    B = "ironstone.shared.DataImportServices."
function as(user, fn, on = false) {
    login(user)
    if (on) ec.artifactExecution.enableAuthz()
    else ec.artifactExecution.disableAuthz()
    try {
        return fn()
    } finally {
        ec.message.clearErrors()
        ec.artifactExecution.disableAuthz()
        login("john.doe")
    }
}
function invoke(n, p) {
    try {
        const result = call(n, p) || {},
            error = ec.message.getErrorsString()
        ec.message.clearErrors()
        return Object.assign({}, result, {error})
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
feature("the import wizard renders in #mode with guarded mapping choices", {
    where: [{mode: "qvt"}, {mode: "html"}, {mode: "tui"}],
    expect({mode}) {
        const r = as("catalog.edit", () =>
            ec.screen
                .makeTest()
                .rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode(mode)
                .withStaticData()
                .render("ProductImport", {}, null)
        )
        if (r.errorMessages.length) log.warn(r.errorMessages.join(" | "))
        r.status == 200
        r.errorMessages.length == 0
        !/Error rendering|Exception in render/.test(r.output)
    }
})
feature("the BOSS mapping form configures native work and emits one aggregate result notice for an applied run", {
    when() {
        return as("catalog.edit", () => {
            const staged = call(S + "stage#CatalogImport", {
                    kindId: "products",
                    organizationPartyId: "ORG_ZIZI_SERVICES",
                    sourceText: "Code,Name\nBOSS_IMPORT_VALID,Imported catalog product\nBOSS_IMPORT_INVALID,\n"
                }),
                first = call(B + "map#Import", {
                    appRoot: "Products",
                    operationKey: staged.operationKey,
                    mappingRevision: staged.mappingRevision,
                    mappingAction: "column",
                    sourceColumn: "Code",
                    targetField: "productId"
                }),
                mapped = call(B + "map#Import", {
                    appRoot: "Products",
                    operationKey: staged.operationKey,
                    mappingRevision: first.mappingRevision,
                    mappingAction: "column",
                    sourceColumn: "Name",
                    targetField: "productName"
                }),
                validated = call(S + "validate#CatalogImport", {
                    operationKey: staged.operationKey,
                    mappingRevision: mapped.mappingRevision
                }),
                applied = call(S + "apply#CatalogImport", {
                    operationKey: staged.operationKey,
                    inputHash: validated.inputHash
                }),
                repeated = call(S + "apply#CatalogImport", {
                    operationKey: staged.operationKey,
                    inputHash: validated.inputHash
                }),
                context = call(B + "get#ImportContext", {appRoot: "Products", operationKey: staged.operationKey}),
                notices = ec.entity
                    .find("mantle.product.ProductCatalogOperation")
                    .condition("operationType", "import-notice")
                    .disableAuthz()
                    .list()
            return {validated, applied, repeated, context, notices}
        })
    },
    then({validated, applied, repeated, context, notices}) {
        validated.validCount == 1
        validated.errorCount == 1
        applied.appliedCount == 1
        applied.attemptedCount == 1
        repeated.changedRows == 0
        context.mappingRows.length == 2
        context.previewRows.some(r => r.errorMessage)
        context.previewRows.every(r => !r.proposedText.includes("expectedLastUpdatedStamp"))
        Array.from(notices).filter(r => JSON.parse(r.requestJson).operationKey === applied.operationKey).length == 1
    }
})
feature("native import staging and source reports keep their role and owner guards", {
    when() {
        return {
            reader: as(
                "catalog.reader",
                () =>
                    invoke(S + "stage#CatalogImport", {
                        kindId: "products",
                        organizationPartyId: "ORG_ZIZI_SERVICES",
                        sourceText: "productId,productName\nDENIED,Denied\n"
                    }),
                true
            ),
            editor: as(
                "catalog.edit",
                () => call(S + "get#CatalogImportKinds", {organizationPartyId: "ORG_ZIZI_SERVICES"}),
                true
            ),
            prices: as(
                "catalog.edit",
                () =>
                    invoke(S + "stage#CatalogImport", {
                        kindId: "supplierPrices",
                        organizationPartyId: "ORG_ZIZI_SERVICES",
                        sourceText: "productId,vendorPartyId,price,priceUomId\nBOSS_PRD_OWN,BOSS_PRD_SUPPLIER,9,USD\n"
                    }),
                true
            )
        }
    },
    then({reader, editor, prices}) {
        reader.error.length > 0
        editor.kindOptions.some(r => r.value === "products")
        !editor.kindOptions.some(r => r.value === "supplierPrices")
        prices.error.length > 0
    }
})
feature("price, supplier price and stock-planning editors stage their own kinds on Products' import and no other", {
    when() {
        const sources = {
            prices: "productId,price,priceUomId\nBOSS_IMPORT_KIND_GUARD,1,USD\n",
            supplierPrices: "productId,vendorPartyId,price,priceUomId\nBOSS_IMPORT_KIND_GUARD,BOSS_PRD_SUPPLIER,1,USD\n",
            reorderRules: "productId,facilityId,minimumStock\nBOSS_IMPORT_KIND_GUARD,BOSS_IMPORT_KIND_FACILITY,1\n",
            products: "productId,productName\nBOSS_IMPORT_KIND_GUARD,Kind guard\n"
        }
        const imports = userId =>
            Array.from(
                ec.entity.find("mantle.product.ProductCatalogOperation")
                    .condition({operationType: "import", submittedByUserId: userId}).disableAuthz().list()
            ).length
        // the wizard's own stage transition under Products' mount, as the page posts it
        const stage = (username, userId, kindId) => {
            const before = imports(userId)
            const r = as(username, () => ec.screen.makeTest().rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode("html").render("ProductImport/Index/stage", {
                    organizationPartyId: "ORG_ZIZI_SERVICES", kindId, delimiter: ",", updateMode: "upsert",
                    sourceText: sources[kindId]
                }, "post"), true)
            return {staged: imports(userId) - before, errors: Array.from(r.errorMessages || []).join("; ")}
        }
        return {
            price: stage("catalog.price.edit", "BOSS_PRD_PRICE_EDIT", "prices"),
            priceCatalog: stage("catalog.price.edit", "BOSS_PRD_PRICE_EDIT", "products"),
            priceSupplier: stage("catalog.price.edit", "BOSS_PRD_PRICE_EDIT", "supplierPrices"),
            supplier: stage("catalog.supplier.price.edit", "BOSS_PRD_SUPPLIER_PRICE_EDIT", "supplierPrices"),
            supplierPrice: stage("catalog.supplier.price.edit", "BOSS_PRD_SUPPLIER_PRICE_EDIT", "prices"),
            stock: stage("catalog.stock.plan", "BOSS_PRD_STOCK_PLAN", "reorderRules"),
            stockPrice: stage("catalog.stock.plan", "BOSS_PRD_STOCK_PLAN", "prices")
        }
    },
    then(r) {
        r.price.staged == 1 && r.price.errors == ""
        r.supplier.staged == 1 && r.supplier.errors == ""
        r.stock.staged == 1 && r.stock.errors == ""
        // refused by the kind's own permission, not by the screen
        const refused = [r.priceCatalog, r.priceSupplier, r.supplierPrice, r.stockPrice]
        refused.map(x => x.staged) == [0, 0, 0, 0]
        refused.every(x => x.errors.includes("needs its own edit authority"))
    }
})
feature("import downloads return named failures rather than a successful empty CSV", {
    when() {
        const staged = as("catalog.edit", () => call(S + "stage#CatalogImport", {
            kindId: "products",
            organizationPartyId: "ORG_ZIZI_SERVICES",
            sourceText: "productId,productName\nBOSS_IMPORT_REPORT_GUARD,Private report sentinel\n"
        }))
        const download = (user, transition, parameters) => as(user, () =>
            ec.screen.makeTest().rootScreen("component://mr-boss/screen/Products.xml")
                .renderMode("html").render("ProductImport/Index/" + transition, parameters, null), true)
        return {
            holder: download("catalog.edit", "results", {operationKey: staged.operationKey}),
            otherActor: download("catalog.admin", "results", {operationKey: staged.operationKey}),
            unknownKind: download("catalog.edit", "sample", {kindId: "not-an-import-kind", organizationPartyId: "ORG_ZIZI_SERVICES"})
        }
    },
    then({holder, otherActor, unknownKind}) {
        holder.status == 200
        holder.output.includes("BOSS_IMPORT_REPORT_GUARD")
        otherActor.status >= 400
        otherActor.output.includes("Open your own catalog import")
        !otherActor.output.includes("Private report sentinel")
        unknownKind.status >= 400
        unknownKind.output.includes("Import kind is not available")
    }
})
feature("a price import sends its aggregate notice while suppressing per-row price notifications", {
    when() {
        as("john.doe", () =>
            call("create#mantle.product.Product", {
                productId: "BOSS_IMPORT_PRICE_TARGET",
                productName: "Price import target",
                ownerPartyId: "ORG_ZIZI_SERVICES",
                productTypeEnumId: "PtAsset",
                amountUomId: "OTH_ea"
            })
        )
        return as("catalog.price.edit", () => {
            const staged = call(S + "stage#CatalogImport", {
                    kindId: "prices",
                    organizationPartyId: "ORG_ZIZI_SERVICES",
                    sourceText:
                        "productId,price,priceUomId,minQuantity\nBOSS_IMPORT_PRICE_TARGET,20,USD,1\nBOSS_IMPORT_PRICE_TARGET,15,USD,10\nBOSS_IMPORT_PRICE_TARGET,10,USD,20\n"
                }),
                valid = call(S + "validate#CatalogImport", {
                    operationKey: staged.operationKey,
                    mappingRevision: staged.mappingRevision
                }),
                applied = call(S + "apply#CatalogImport", {
                    operationKey: staged.operationKey,
                    inputHash: valid.inputHash
                })
            for (const mode of ["qvt", "html", "tui"]) {
                const r = ec.screen
                    .makeTest()
                    .rootScreen("component://mr-boss/screen/Products.xml")
                    .renderMode(mode)
                    .withStaticData()
                    .render("ProductImport", {operationKey: staged.operationKey}, null)
                if (r.errorMessages.length) throw new Error(r.errorMessages.join("; "))
            }
            const priceIds = applied.importRows.map(r => r.resultRecordId),
                markers = Array.from(ec.entity.find("mantle.product.ProductCatalogOperation").disableAuthz().list())
            return {applied, priceIds, markers, importerUserId: ec.user.userId}
        })
    },
    then({applied, priceIds, markers, importerUserId}) {
        applied.appliedCount == 3
        markers.filter(
            r => r.operationType === "import-notice" && JSON.parse(r.requestJson).operationKey === applied.operationKey
        ).length == 1
        markers.filter(r => r.operationType === "price-notice" && priceIds.includes(JSON.parse(r.requestJson).productPriceId))
            .length == 0
        // the organization's other pricing staff get one summary of the import's prices, the importer none (SEC-BAP-107)
        const summaries = markers
            .filter(r => r.operationType === "price-import-notice")
            .map(r => JSON.parse(r.requestJson))
            .filter(r => r.operationKey === applied.operationKey)
        summaries.length >= 1
        summaries.every(r => r.productCount == 1)
        !summaries.some(r => r.userId === importerUserId)
    }
})
feature("an import applied in two parts sends the pricing staff a summary for each part (SEC-BAP-107 review)", {
    when() {
        return as("catalog.price.edit", () => {
            const staged = call(S + "stage#CatalogImport", {
                    kindId: "prices",
                    organizationPartyId: "ORG_ZIZI_SERVICES",
                    sourceText: "productId,price,priceUomId,minQuantity\nBOSS_IMPORT_PRICE_TARGET,30,USD,50\nBOSS_IMPORT_PRICE_TARGET,25,USD,100\n"
                }),
                valid = call(S + "validate#CatalogImport", {operationKey: staged.operationKey, mappingRevision: staged.mappingRevision})
            const summaries = () =>
                Array.from(ec.entity.find("mantle.product.ProductCatalogOperation").disableAuthz().list())
                    .filter(r => r.operationType === "price-import-notice" && JSON.parse(r.requestJson).operationKey === staged.operationKey)
                    .length
            call(S + "apply#CatalogImport", {operationKey: staged.operationKey, inputHash: valid.inputHash, selectedRowIds: "1"})
            const afterFirst = summaries()
            call(S + "apply#CatalogImport", {operationKey: staged.operationKey, inputHash: valid.inputHash, selectedRowIds: "2"})
            return {afterFirst, afterSecond: summaries()}
        })
    },
    then({afterFirst, afterSecond}) {
        afterFirst >= 1
        afterSecond > afterFirst
    }
})
