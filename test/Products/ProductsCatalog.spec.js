// P2: actual user capabilities stay in force even with artifact authorization disabled for a local service call.
const C = "ironstone.products.CatalogServices."
const R = "mantle.product.CatalogRecordServices."
const S = "mantle.product.ProductServices."
function as(user, body) {
    login(user)
    const was = ec.artifactExecution.disableAuthz()
    try {
        return body()
    } finally {
        ec.message.clearErrors()
        if (!was) ec.artifactExecution.enableAuthz()
        login("john.doe")
    }
}
function invoke(name, p) {
    try {
        const out =
            ec.service
                .sync()
                .name(name)
                .parameters(p || {})
                .disableAuthz()
                .call() || {}
        const error = ec.message.getErrorsString()
        ec.message.clearErrors()
        return Object.assign({}, out, {error})
    } catch (e) {
        ec.message.clearErrors()
        return {error: String(e.message || e)}
    }
}
const product = (id, type = "PtAsset") =>
    invoke(C + "store#Product", {
        productId: id,
        productName: "P2 " + id,
        productTypeEnumId: type,
        ownerPartyId: "ORG_ZIZI_SERVICES",
        createOnly: true
    })
feature("an editor creates a draft, fills activation requirements, and transitions with an audited lifecycle", {
    when() {
        return as("catalog.edit", () => {
            const created = product("PRD_P2_LIFE")
            const cleared = invoke(C + "store#Product", {productId: created.productId, amountUomId: ""})
            const refused = invoke(R + "transition#ProductStatus", {productId: created.productId, statusId: "PrdActive"})
            const filled = invoke(C + "store#Product", {productId: created.productId, amountUomId: "OTH_ea"})
            const active = invoke(R + "transition#ProductStatus", {productId: created.productId, statusId: "PrdActive"})
            // of the custom fields, the history has the ones the user sees: specShut is for the members of no group
            const PRODUCT = "mantle.product.Product"
            for (const [fieldKey, limitToGroups] of [["specOpen", "N"], ["specShut", "Y"]]) {
                ec.entity.makeValue("moqui.entity.CustomField").setAll({customFieldId: "PRD_P2_" + fieldKey, entityName: PRODUCT, fieldKey, label: fieldKey,
                    fieldTypeEnumId: "CftText", limitToGroups}).create()
            }
            ec.entity.find(PRODUCT).condition("productId", created.productId).one()
                .set("customFields", {specOpen: "for all", specShut: "for few"}).update()
            const detail = invoke(C + "get#ProductDetail", {productId: created.productId})
            return {created, cleared, refused, filled, active, detail}
        })
    },
    then({created, cleared, refused, filled, active, detail}) {
        created.error == ""
        cleared.error == ""
        refused.error.includes("amountUomId")
        filled.error == ""
        active.error == ""
        detail.detail.product.statusId == "PrdActive"
        detail.detail.historyRows.some(row => row.changedFieldName === "statusId" && row.newValueText === "PrdActive")
        detail.detail.historyRows.some(row => row.newValueText === "for all") && !detail.detail.historyRows.some(row => row.newValueText === "for few")
    }
})
feature("identifier uniqueness and customer item codes use guarded stores and authorized search", {
    when() {
        return as("catalog.edit", () => {
            const a = product("PRD_P2_IDA"),
                b = product("PRD_P2_IDB")
            const id = invoke(C + "store#CatalogRow", {
                kind: "identifier",
                productId: a.productId,
                productIdTypeEnumId: "PidtSku",
                idValue: "P2-UNIQUE"
            })
            const collision = invoke(C + "store#CatalogRow", {
                kind: "identifier",
                productId: b.productId,
                productIdTypeEnumId: "PidtOther",
                idValue: "P2-UNIQUE"
            })
            const party = invoke(C + "store#CatalogRow", {
                kind: "party",
                productId: a.productId,
                partyId: "ORG_ZIZI_SERVICES",
                roleTypeId: "Customer",
                otherPartyItemId: "CUSTOMER-P2-CODE"
            })
            const found = invoke(C + "find#Products", {partyItemId: "CUSTOMER-P2-CODE"})
            return {a, b, id, collision, party, found}
        })
    },
    then({a, b, id, collision, party, found}) {
        a.error == ""
        b.error == ""
        id.error == ""
        collision.error.includes("already assigned")
        party.error == ""
        found.productList.map(row => row.productId) == ["PRD_P2_IDA"]
    }
})
feature("kit writes reject cycles and invalid quantities and retain all three components", {
    when() {
        return as("catalog.edit", () => {
            product("PRD_P2_KITA", "PtPickAssembly")
            product("PRD_P2_KITB", "PtPickAssembly")
            const parts = ["DEMO_SA_1", "DEMO_SA_2", "DEMO_RM_1"].map(toProductId =>
                invoke(C + "store#CatalogRow", {kind: "kit", productId: "PRD_P2_KITA", toProductId, quantity: 2})
            )
            const zero = invoke(C + "store#CatalogRow", {
                kind: "kit",
                productId: "PRD_P2_KITA",
                toProductId: "PRD_P2_KITB",
                quantity: 0
            })
            const forward = invoke(C + "store#CatalogRow", {
                kind: "kit",
                productId: "PRD_P2_KITA",
                toProductId: "PRD_P2_KITB",
                quantity: 1
            })
            const cycle = invoke(C + "store#CatalogRow", {
                kind: "kit",
                productId: "PRD_P2_KITB",
                toProductId: "PRD_P2_KITA",
                quantity: 1
            })
            const detail = invoke(C + "get#ProductDetail", {productId: "PRD_P2_KITA"})
            return {parts, zero, forward, cycle, detail}
        })
    },
    then({parts, zero, forward, cycle, detail}) {
        parts.every(row => row.error == "")
        zero.error.includes("positive")
        forward.error == ""
        cycle.error.includes("cycle")
        detail.detail.kitRows.length == 4
        detail.detail.kitAvailable != null
    }
})
feature("bulk category applies a fixed ID selection independently and reports a foreign owner by ID", {
    when() {
        return as("catalog.edit", () =>
            invoke(C + "bulk#Products", {
                productIds: ["BOSS_PRD_OWN", "BOSS_PRD_OTHER"],
                kind: "category",
                productCategoryId: "BOSS_PRD_CAT"
            })
        )
    },
    then({results, successCount, failedCount, error}) {
        error == ""
        successCount == 1
        failedCount == 1
        const other = results.find(row => row.status === "error")
        other.productId == "BOSS_PRD_OTHER" && other.error == "Catalog record BOSS_PRD_OTHER is not available for this action"
    }
})
feature("bulk Apply keeps the Through date, and End existing row ends the current row and adds none to a product without it", {
    when() {
        return as("catalog.edit", () => {
            const [withIt, without] = ["PRD_P2_BULK_A", "PRD_P2_BULK_B"].map(id => product(id).productId)
            const bulk = (productIds, p) =>
                invoke(C + "bulk#Products", {productIds, kind: "category", productCategoryId: "BOSS_PRD_CAT", ...p})
            const rows = productId =>
                ec.entity
                    .find("mantle.product.category.ProductCategoryMember")
                    .condition({productId, productCategoryId: "BOSS_PRD_CAT"})
                    .list()
            const thru = Date.now() + 86400000
            const applied = bulk([withIt], {operation: "store", thruDate: thru})
            const bounded = rows(withIt)
            const ended = bulk([withIt, without], {operation: "expire"})
            return {thru, applied, bounded, ended, after: rows(withIt), added: rows(without)}
        })
    },
    then({thru, applied, bounded, ended, after, added}) {
        applied.successCount == 1
        Number(bounded[0].thruDate) == thru
        ended.successCount == 1
        const without = ended.results.find(row => row.status === "error")
        without.productId == "PRD_P2_BULK_B" && without.error == "Product PRD_P2_BULK_B has no category BOSS_PRD_CAT in effect"
        after.length == 1
        Number(after[0].thruDate) <= Date.now()
        added.length == 0
    }
})
feature("a bulk change from the list reports its outcome as messages that survive the redirect", {
    when() {
        login("catalog.edit")
        try {
            const screens = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml")
            const posted = screens.render(
                "apps/Products/Products/List/bulk",
                {productIds: "BOSS_PRD_OWN,BOSS_PRD_OTHER", kind: "category", productCategoryId: "BOSS_PRD_CAT"},
                "post"
            )
            const next = screens.renderMode("html").render("apps/Products/Products/List", {}, null)
            return {status: posted.status, page: String(next.output || "")}
        } finally {
            ec.message.clearErrors()
            login("john.doe")
        }
    },
    then({status, page}) {
        status == 302
        page.includes("1 products updated, 1 failed")
        page.includes("BOSS_PRD_OTHER: ")
        page.includes('name="findButton"')
    }
})
feature("product choices search the whole authorized catalog and keep the selected product's label", {
    when() {
        return as("catalog.edit", () => ({
            found: invoke(C + "search#CatalogChoices", {choice: "products", term: "BOSS_PRD_OWN"}),
            selected: invoke(C + "search#CatalogChoices", {
                choice: "products",
                term: "no such product",
                selected: "BOSS_PRD_OWN"
            }),
            foreign: invoke(C + "search#CatalogChoices", {
                choice: "products",
                term: "no such product",
                selected: "BOSS_PRD_OTHER"
            }),
            virtual: invoke(C + "search#CatalogChoices", {choice: "virtualProducts", term: "", selected: "BOSS_PRD_OWN"})
        }))
    },
    then({found, selected, foreign, virtual}) {
        found.rows.some(row => row.value === "BOSS_PRD_OWN")
        selected.rows[0].value == "BOSS_PRD_OWN"
        selected.rows[0].label.includes("BOSS_PRD_OWN")
        !foreign.rows.some(row => row.value === "BOSS_PRD_OTHER")
        !virtual.rows.some(row => row.value === "BOSS_PRD_OWN")
    }
})
feature("clone copies modern dimensions without external identifiers or status and deletion preserves used masters", {
    when() {
        return as("catalog.edit", () => {
            product("PRD_P2_CLONE")
            const dimension = invoke(C + "store#CatalogRow", {
                kind: "dimension",
                productId: "PRD_P2_CLONE",
                uomDimensionTypeId: "Height",
                uomId: "LEN_m",
                value: 2
            })
            const cloned = invoke(C + "clone#Product", {
                baseProductId: "PRD_P2_CLONE",
                productId: "PRD_P2_COPIED",
                copyDimensions: true
            })
            const detail = invoke(C + "get#ProductDetail", {productId: "PRD_P2_COPIED"})
            const deleted = invoke(R + "delete#UnusedDraft", {productId: "PRD_P2_COPIED"})
            const active = invoke(R + "delete#UnusedDraft", {productId: "PRD_P2_LIFE"})
            return {dimension, cloned, detail, deleted, active}
        })
    },
    then({dimension, cloned, detail, deleted, active}) {
        dimension.error == ""
        cloned.error == ""
        detail.detail.product.statusId == "PrdDraft"
        detail.detail.dimensionRows.length == 1
        deleted.error == ""
        active.error.includes("unused drafts")
    }
})
// A stale token, a backdated start and another organization's policy are refused in mr-mantle's ProductCatalogSettings.
feature("catalog settings use dated optimistic tokens and require the administrator grant", {
    when() {
        const admin = as("catalog.admin", () => {
            const current = invoke(S + "get#CatalogSettings", {organizationPartyId: "ORG_ZIZI_SERVICES"})
            const next = invoke(S + "store#CatalogSettings", {
                organizationPartyId: "ORG_ZIZI_SERVICES",
                productCatalogSettingId: current.productCatalogSettingId, expectedRevision: current.expectedRevision, scheduleRevision: current.scheduleRevision,
                settings: {requiredFields: ["productName", "productTypeEnumId", "amountUomId"], allowCostSelfApproval: false}
            })
            return {current, next}
        })
        const editor = as("catalog.edit", () =>
            invoke(S + "store#CatalogSettings", {organizationPartyId: "ORG_ZIZI_SERVICES", settings: {}})
        )
        const reader = as("catalog.reader", () =>
            invoke(C + "store#Product", {productId: "BOSS_PRD_OWN", productName: "refused"})
        )
        return {admin, editor, reader}
    },
    then({admin, editor, reader}) {
        admin.next.error == ""
        !!admin.next.productCatalogSettingId && admin.next.productCatalogSettingId !== admin.current.productCatalogSettingId
        !!admin.next.expectedRevision && admin.next.scheduleRevision !== admin.current.scheduleRevision
        editor.error.includes("authority")
        reader.error.includes("Catalog editor")
    }
})

feature("successful dated policy saves return to current settings so the next save has a fresh token", {
    when() {
        login("john.doe")
        const organizationPartyId = "PRD_POLICY_REDIRECT_ORG"
        as("john.doe", () => {
            call("create#mantle.party.Party", {partyId: organizationPartyId, partyTypeEnumId: "PtyOrganization"})
            call("create#mantle.party.Organization", {partyId: organizationPartyId, organizationName: "Policy redirect regression"})
            call("create#mantle.party.PartyRole", {partyId: organizationPartyId, roleTypeId: "OrgInternal"})
        })
        const screens = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("tui"),
            cases = [
                {path: "Index", service: S, noun: "CatalogSettings", value: "productCatalogSettingId", field: "packagingEnabled", changed: false},
                {path: "VariantSettings", service: S, noun: "VariantSettings", value: "productVariantSettingId", field: "batchLimit", changed: 999},
                {path: "PricingSettings", service: "mantle.product.PriceServices.", noun: "PricingSettings", value: "productPricingSettingId", field: "roundingIncrement", changed: 0.02}
            ]
        const results = cases.map(item => {
            const get = parameters => invoke(item.service + "get#" + item.noun, Object.assign({organizationPartyId}, parameters)),
                base = get({}),
                asOfDate = new Date(Number(String(ec.user.nowTimestamp))).toISOString(),
                post = (current, settings, parameters) => screens.render("apps/Products/Settings/" + item.path + "/save", Object.assign({}, settings, parameters, {
                    organizationPartyId,
                    [item.value]: current[item.value], expectedRevision: current.expectedRevision, scheduleRevision: current.scheduleRevision,
                    changeReason: "Dated redirect regression"
                }), "post")
            try {
                const saved = post(base, Object.assign({}, base.settings, {[item.field]: item.changed}), {asOfDate}),
                    response = JSON.parse(String(saved.output)),
                    refreshed = get(response.screenParameters),
                    savedCurrent = get({}),
                    restored = post(refreshed, base.settings, response.screenParameters),
                    current = get({}),
                    historical = get({asOfDate})
                return {path: item.path, status: saved.status, asOfDate: response.screenParameters.asOfDate,
                    tokenFresh: String(refreshed[item.value]) === String(savedCurrent[item.value]),
                    changedValue: item.changed, refreshedValue: refreshed.settings[item.field],
                    restoreStatus: restored.status, originalValue: base.settings[item.field],
                    restoredValue: current.settings[item.field], historicalValue: historical.settings[item.field]}
            } finally {
                // Keep unrelated spec features on their original policy even when a broken redirect returns a stale token.
                const current = get({})
                invoke(item.service + "store#" + item.noun, Object.assign({}, base.settings, {
                    organizationPartyId, [item.value]: current[item.value], expectedRevision: current.expectedRevision, scheduleRevision: current.scheduleRevision, settings: base.settings,
                    changeReason: "Restore dated redirect regression"
                }))
                ec.message.clearErrors()
            }
        })
        return {results}
    },
    then({results}) {
        results.every(result => result.status == 200)
        results.every(result => result.asOfDate == "")
        results.every(result => result.restoreStatus == 200)
        results.every(result => result.tokenFresh)
        results.every(result => String(result.refreshedValue) == String(result.changedValue))
        results.every(result => String(result.restoredValue) == String(result.originalValue))
        results.every(result => String(result.historicalValue) == String(result.originalValue))
    }
})

// the settings form offers cost self approval only to a PRODUCT_COST_SELF_APPROVAL holder (SEC-BAP-106 review): a save that
// posts no value of it, as everyone else's does, keeps the stored one rather than turning it off
feature("a catalog settings save that posts no cost self approval keeps the stored value (SEC-BAP-106)", {
    when() {
        login("john.doe")
        const organizationPartyId = "PRD_SELF_APPROVAL_ORG"
        as("john.doe", () => {
            call("create#mantle.party.Party", {partyId: organizationPartyId, partyTypeEnumId: "PtyOrganization"})
            call("create#mantle.party.Organization", {partyId: organizationPartyId, organizationName: "Self approval kept"})
            call("create#mantle.party.PartyRole", {partyId: organizationPartyId, roleTypeId: "OrgInternal"})
            call("create#mantle.product.ProductCatalogSetting", {organizationPartyId, fromDate: "2000-01-01T00:00:00Z",
                allowCostSelfApproval: "Y", changeReason: "Set by an administrator"})
        })
        const get = () => invoke(S + "get#CatalogSettings", {organizationPartyId})
        const base = get()
        const posted = Object.assign({}, base.settings)
        delete posted.allowCostSelfApproval
        const saved = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode("tui")
            .render("apps/Products/Settings/Index/save", Object.assign({}, posted, {organizationPartyId, productCatalogSettingId: base.productCatalogSettingId, expectedRevision: base.expectedRevision, scheduleRevision: base.scheduleRevision,
                packagingEnabled: String(!base.settings.packagingEnabled), changeReason: "A save with no self approval field"}), "post")
        // PRD-UI-041: Catalog settings' one render (html, the history's rows): its two dated policies' dates as text, not epoch
        // milliseconds
        const page = as("john.doe", () =>
            ec.screen
                .makeTest()
                .rootScreen("component://webroot/screen/webroot.xml")
                .renderMode("html")
                .render("apps/Products/Settings/Index", {lastStandalone: "true", organizationPartyId}, null)
        )
        const pageText = String(page.output || "")
        return {
            status: saved.status,
            before: base.settings.allowCostSelfApproval,
            after: get().settings.allowCostSelfApproval,
            pageStatus: page.status,
            pageErrors: Array.from(page.errorMessages || []).concat(pageText.match(/(Error rendering|Exception in render)[^\n<]*/g) || []),
            epochs: pageText.match(/>\s*1[0-9]{12}\s*</g) || [],
            oldStart: pageText.includes(">2000-01-01") || pageText.includes(">1999-12-31")
        }
    },
    then({status, before, after, pageStatus, pageErrors, epochs, oldStart}) {
        status == 200
        before == true
        after == true
        pageStatus == 200
        pageErrors == []
        epochs == []
        oldStart == true
    }
})

feature("clone preserves scoped IDs and independently copied document bytes, meters and maintenance references", {
    when() {
        return as("catalog.edit", () => {
            const created = invoke(C + "store#Product", {
                productId: "PRD_P2_EQUIPMENT",
                productName: "Equipment template",
                productTypeEnumId: "PtAsset",
                assetTypeEnumId: "AstTpEquipment",
                ownerPartyId: "ORG_ZIZI_SERVICES",
                createOnly: true
            })
            const scoped = invoke(C + "store#CatalogRow", {
                kind: "otherIdentifier",
                productId: created.productId,
                productIdTypeEnumId: "PidtOther",
                idValue: "P2-SCOPED"
            })
            const content = invoke(C + "store#ProductContent", {
                productId: created.productId,
                productContentTypeEnumId: "PcntDescription",
                contentText: "Independent clone document"
            })
            const meter = invoke(C + "store#CatalogRow", {
                kind: "meter",
                productId: created.productId,
                productMeterTypeId: "PdMtrOdometer",
                meterUomId: "LEN_km",
                meterName: "Distance"
            })
            const maintenance = invoke(C + "store#CatalogRow", {
                kind: "maintenance",
                productId: created.productId,
                description: "Inspect",
                intervalQuantity: 100,
                intervalUomId: "LEN_km",
                intervalProductMeterId: meter.productMeterId
            })
            // rows of the base written with an outside location (SEC-BAP-138): a conf file is left out of the copy, with a warning;
            // a component's image, which a staff screen streams where it is, is named as it is; one whose file is gone is left out
            for (const [productContentId, contentLocation] of [
                ["PRD_P2_CONF", "component://mr-mantle/MoquiConf.xml"],
                ["PRD_P2_IMAGE", "component://mr-marble/screen/ssstatic/images/Sales.png"],
                ["PRD_P2_GONE", "dbresource://mantle/content/product/" + created.productId + "/content_PRD_P2_GONE/gone.txt"]
            ])
                ec.entity
                    .makeValue("mantle.product.ProductContent")
                    .setAll({productContentId, productId: created.productId, productContentTypeEnumId: "PcntImageSmall", contentLocation})
                    .create()
            const cloned = invoke(C + "clone#Product", {
                baseProductId: created.productId,
                productId: "PRD_P2_EQUIPMENT_COPY",
                copyIdentifiers: true,
                copyContent: true,
                copyEquipment: true
            })
            const detail = invoke(C + "get#ProductDetail", {productId: cloned.productId}).detail
            const original = invoke(C + "get#ProductDetail", {productId: created.productId}).detail
            const copiedLocations = Array.from(
                ec.entity.find("mantle.product.ProductContent").condition("productId", "PRD_P2_EQUIPMENT_COPY").list()
            ).map(row => row.contentLocation)
            return {
                created,
                scoped,
                content,
                meter,
                maintenance,
                cloned,
                detail,
                original,
                copiedLocations,
                warned: JSON.stringify(cloned.warnings ?? []),
                text: detail?.contentRows[0]
                    ? ec.resource.getLocationReference(detail.contentRows[0].contentLocation).getText()
                    : null,
                // the copy's file is in the new product's content folder, the only place Shop reads its text from (SEC-PSS-82)
                folder:
                    String(ec.factory.getConfValue("mantle@content-root") || "dbresource://mantle/content").replace(/\/+$/, "") +
                    "/product/PRD_P2_EQUIPMENT_COPY/"
            }
        })
    },
    then({created, scoped, content, meter, maintenance, cloned, detail, original, copiedLocations, warned, text, folder}) {
        warned.includes("Content PRD_P2_CONF is outside") && warned.includes("content PRD_P2_GONE is missing")
        !copiedLocations.includes("component://mr-mantle/MoquiConf.xml")
        copiedLocations.includes("component://mr-marble/screen/ssstatic/images/Sales.png")
        ;[created, scoped, content, meter, maintenance, cloned].every(out => out.error == "")
        detail.otherIdentifierRows.length == 1
        detail.otherIdentifierRows[0].idValue != "P2-SCOPED"
        detail.meterRows.length == 1
        detail.maintenanceRows[0].intervalProductMeterId == detail.meterRows[0].productMeterId
        detail.contentRows[0].contentLocation != original.contentRows[0].contentLocation
        text == "Independent clone document"
        String(detail.contentRows[0].contentLocation).startsWith(folder + "content_" + detail.contentRows[0].productContentId + "/")
    }
})

feature("active distinguishing identity, forged child IDs and supplier-only item codes stay protected", {
    when() {
        const fixture = as("john.doe", () => {
            call("create#mantle.product.ProductParty", {
                productId: "BOSS_PRD_OWN",
                partyId: "ZiddlemanInc",
                roleTypeId: "Supplier",
                fromDate: Date.now() - 1000,
                otherPartyItemId: "P2-SUPPLIER-ONLY"
            })
            const own = call("create#mantle.product.ProductUomDimension", {
                productId: "BOSS_PRD_OTHER",
                uomDimensionTypeId: "Height",
                uomId: "LEN_m",
                value: 1
            })
            return own.productUomDimensionId
        })
        const editor = as("catalog.edit", () => ({
            dimension: invoke(C + "store#CatalogRow", {
                kind: "dimension",
                productId: "BOSS_PRD_OWN",
                productUomDimensionId: fixture,
                uomDimensionTypeId: "Height",
                uomId: "LEN_m",
                value: 2
            }),
            feature: invoke(C + "store#CatalogRow", {
                kind: "feature",
                productId: "BOSS_PRD_OWN",
                productFeatureId: "SizeSmall",
                applTypeEnumId: "PfatDistinguishing"
            })
        }))
        const reader = as("catalog.reader", () => ({
            found: invoke(C + "find#Products", {partyItemId: "P2-SUPPLIER-ONLY"}),
            detail: invoke(C + "get#ProductDetail", {productId: "BOSS_PRD_OWN"})
        }))
        const indexed = as(
            "john.doe",
            () =>
                call("mantle.product.ProductServices.get#ProductManualDocumentData", {
                    dataDocumentId: "MantleProduct",
                    document: {
                        productId: "BOSS_PRD_OWN",
                        ownerPartyId: "ORG_ZIZI_SERVICES",
                        parties: [{otherPartyItemId: "P2-SUPPLIER-ONLY"}]
                    }
                }).document
        )
        return {editor, reader, indexed}
    },
    then({editor, reader, indexed}) {
        editor.dimension.error.includes("not on this product")
        editor.feature.error.includes("Distinguishing feature identity")
        reader.found.productList == []
        !reader.detail.detail.partyRows.some(row => row.otherPartyItemId == "P2-SUPPLIER-ONLY")
        !indexed.parties.some(row => row.otherPartyItemId == "P2-SUPPLIER-ONLY")
        indexed.parties.some(row => row.otherPartyItemId == "SERVICES-PART-01")
    }
})

feature("typed content copies an authorized drive file and refuses server paths and inaccessible drives", {
    when() {
        return as("catalog.edit", () => {
            const drive = call("org.moqui.resource.FileServices.get#UserDrives").personalDriveId
            call("org.moqui.resource.FileServices.upload#Resource", {
                driveId: drive,
                file: uploadedFile("catalog-source.txt", "Authorized catalog source")
            })
            const copied = invoke(C + "store#ProductContent", {
                productId: "BOSS_PRD_OWN",
                productContentTypeEnumId: "PcntDescription",
                sourceDriveId: drive,
                sourcePath: "catalog-source.txt"
            })
            const row = copied.productContentId
                ? ec.entity.find("mantle.product.ProductContent").condition({productContentId: copied.productContentId}).one()
                : null
            return {
                copied,
                text: row ? ec.resource.getLocationReference(row.contentLocation).getText() : null,
                raw: invoke(C + "store#ProductContent", {
                    productId: "BOSS_PRD_OWN",
                    productContentTypeEnumId: "PcntDescription",
                    contentLocation: "file:///tmp/private.txt"
                }),
                hidden: invoke(C + "store#ProductContent", {
                    productId: "BOSS_PRD_OWN",
                    productContentTypeEnumId: "PcntDescription",
                    sourceDriveId: "NO_SUCH_DRIVE",
                    sourcePath: "private.txt"
                })
            }
        })
    },
    then({copied, text, raw, hidden}) {
        copied.error == ""
        text == "Authorized catalog source"
        raw.error.includes("authorized drive")
        hidden.error != ""
    }
})

feature("catalog policy scheduling preserves as-of reads and audits while rejecting stale or duplicate starts", {
    when() {
        return as("catalog.admin", () => {
            const organizationPartyId = "ORG_ZIZI_SERVICES",
                base = invoke(S + "get#CatalogSettings", {organizationPartyId})
            const future = new Date(Number(String(ec.user.nowTimestamp)) + 600000).toISOString(),
                middle = new Date(Number(String(ec.user.nowTimestamp)) + 300000).toISOString()
            const scheduled = invoke(S + "store#CatalogSettings", {
                organizationPartyId,
                productCatalogSettingId: base.productCatalogSettingId, expectedRevision: base.expectedRevision, scheduleRevision: base.scheduleRevision,
                fromDate: future,
                settingsJson: JSON.stringify({idPolicy: "manual", variantsEnabled: false}),
                changeReason: "Scheduled manual IDs"
            })
            const staleSchedule = invoke(S + "store#CatalogSettings", {
                organizationPartyId,
                productCatalogSettingId: base.productCatalogSettingId, expectedRevision: base.expectedRevision, scheduleRevision: base.scheduleRevision,
                fromDate: middle, settings: {packagingEnabled: false}
            })
            const refreshed = invoke(S + "get#CatalogSettings", {organizationPartyId})
            const inserted = invoke(S + "store#CatalogSettings", {
                organizationPartyId,
                productCatalogSettingId: refreshed.productCatalogSettingId, expectedRevision: refreshed.expectedRevision, scheduleRevision: refreshed.scheduleRevision,
                fromDate: middle,
                settings: {packagingEnabled: false},
                changeReason: "Earlier packaging policy"
            })
            const current = invoke(S + "get#CatalogSettings", {organizationPartyId}),
                atMiddle = invoke(S + "get#CatalogSettings", {organizationPartyId, asOfDate: middle}),
                later = invoke(S + "get#CatalogSettings", {organizationPartyId, asOfDate: future})
            const duplicate = invoke(S + "store#CatalogSettings", {
                organizationPartyId,
                productCatalogSettingId: current.productCatalogSettingId, expectedRevision: current.expectedRevision, scheduleRevision: current.scheduleRevision,
                fromDate: future,
                settings: {idPolicy: "internal"}
            })
            const audits = Array.from(
                ec.entity
                    .find("moqui.entity.EntityAuditLog")
                    .condition({changedEntityName: "mantle.product.ProductCatalogSetting", changedFieldName: "thruDate"})
                    .disableAuthz()
                    .list()
            )
            return {base, scheduled, staleSchedule, inserted, current, atMiddle, later, duplicate, audits, future}
        })
    },
    then({base, scheduled, staleSchedule, inserted, current, atMiddle, later, duplicate, audits, future}) {
        scheduled.error == ""
        staleSchedule.error.includes("STALE_REVISION")
        inserted.error == ""
        current.settings.idPolicy == base.settings.idPolicy
        current.settings.packagingEnabled == base.settings.packagingEnabled
        atMiddle.settings.packagingEnabled == false
        Number(String(atMiddle.thruDate)) == Date.parse(future)
        later.settings.idPolicy == "manual"
        later.settings.variantsEnabled == false
        later.history.some(r => r.changeReason == "Scheduled manual IDs")
        audits.some(r => r.changeReason == "Earlier packaging policy")
        duplicate.error.includes("already starts")
    }
})

feature("catalog exports include the filtered find across pages and refuse more than 200 matches", {
    when() {
        const fixtureIds = []
        as("john.doe", () => {
            const create = (productId, ownerPartyId) => {
                const row = ec.entity.makeValue("mantle.product.Product")
                for (const [key, value] of Object.entries({
                    productId, productName: productId, productTypeEnumId: "PtAsset", ownerPartyId
                })) row[key] = value
                row.create()
                fixtureIds.push(productId)
            }
            for (const suffix of ["A", "B", "C"]) create("P2_EXPORT_SMALL_" + suffix, "ORG_ZIZI_SERVICES")
            create("P2_EXPORT_SMALL_FOREIGN", "ORG_ZIZI_RETAIL")
            for (let i = 0; i < 201; i++) create("P2_EXPORT_LIMIT_" + i, "ORG_ZIZI_SERVICES")
        })
        try {
            return as("catalog.edit", () => ({
                page: invoke(C + "find#Products", {text: "P2_EXPORT_SMALL", pageIndex: 1, pageSize: 1}),
                unpaged: invoke(C + "find#Products", {text: "P2_EXPORT_SMALL", pageIndex: 1, pageSize: 1, pageNoLimit: true}),
                csv: ec.screen.makeTest().rootScreen("component://mr-boss/screen/Products.xml").renderMode("csv")
                    .render("Products/List", {text: "P2_EXPORT_LIMIT", pageIndex: 1, pageSize: 1, pageNoLimit: true}, null),
                xlsx: ec.screen.makeTest().rootScreen("component://mr-boss/screen/Products.xml").renderMode("xlsx")
                    .render("Products/List", {text: "P2_EXPORT_LIMIT", pageIndex: 1, pageSize: 1, pageNoLimit: true}, null),
                large: invoke(C + "find#Products", {text: "P2_EXPORT_LIMIT", pageSize: 200, pageNoLimit: true})
            }))
        } finally {
            as("john.doe", () => ec.entity.find("mantle.product.Product").condition("productId", "in", fixtureIds).deleteAll())
        }
    },
    then({page, unpaged, csv, xlsx, large}) {
        page.productListCount == 3
        page.productList.map(row => row.productId) == ["P2_EXPORT_SMALL_B"]
        unpaged.productList.map(row => row.productId) == ["P2_EXPORT_SMALL_A", "P2_EXPORT_SMALL_B", "P2_EXPORT_SMALL_C"]
        csv.status >= 400
        csv.output.includes("Narrow product export to at most 200 matching products")
        !csv.output.includes("Product ID,Name")
        csv.errorMessages.join("\n").includes("Narrow product export to at most 200 matching products")
        xlsx.status >= 400
        JSON.parse(xlsx.output).errors.includes("Narrow product export to at most 200 matching products")
        large.error.includes("Narrow product export to at most 200 matching products")
    }
})

feature("party assignments keep their ID through corrections and enforce the product, role and period", {
    when() {
        return as("catalog.edit", () => {
            const productId = product("PRD_P2_PARTIES").productId
            const key = {productId, kind: "party", partyId: "ORG_ZIZI_SERVICES", roleTypeId: "Customer"}
            const save = values => invoke(C + "store#CatalogRow", {...key, ...values})
            const at = Number(ec.user.nowTimestamp)
            const first = save({fromDate: at - 3000, thruDate: at - 1000, otherPartyItemId: "OLD"})
            const productPartyId = first.productPartyId
            const current = save({fromDate: at - 1000, otherPartyItemId: "NEW"})
            const corrected = save({productPartyId, fromDate: at - 2000, comments: "Earlier item code"})
            const legacy = save({fromDate: at - 2000, sequenceNum: 11})
            const role = save({roleTypeId: "Manufacturer", fromDate: at - 1000})
            const mismatch = save({productPartyId, roleTypeId: "Manufacturer"})
            const foreign = save({productPartyId, productId: "BOSS_PRD_OWN"})
            const overlap = save({productPartyId, thruDate: at})
            const rows = invoke(C + "get#ProductDetail", {productId}).detail.partyRows
            const ended = save({productPartyId: current.productPartyId, operation: "expire"})
            const planned = save({fromDate: at + 60000})
            const cancelled = save({productPartyId: planned.productPartyId, operation: "expire"})
            const replacement = save({fromDate: at + 60000})
            const ambiguous = save({fromDate: at + 60000, comments: "Not a unique start"})
            return {first, current, corrected, legacy, role, mismatch, foreign, overlap, rows, ended, planned, cancelled, replacement, ambiguous}
        })
    },
    then(r) {
        r.first.productPartyId && r.first.productPartyId != r.current.productPartyId
        r.corrected.productPartyId == r.first.productPartyId && r.legacy.productPartyId == r.first.productPartyId
        r.role.productPartyId && r.role.productPartyId != r.current.productPartyId
        r.mismatch.error.includes("RECORD_UNAVAILABLE") && r.foreign.error.includes("RECORD_UNAVAILABLE")
        r.overlap.error.includes("DATED_OVERLAP")
        r.rows.length == 3
        r.rows.some(row => row.productPartyId == r.first.productPartyId && row.otherPartyItemId == "OLD" && row.sequenceNum == 11)
        r.ended.productPartyId == r.current.productPartyId
        r.planned.productPartyId && r.planned.productPartyId == r.cancelled.productPartyId
        r.replacement.productPartyId && r.replacement.productPartyId != r.planned.productPartyId
        r.ambiguous.error.includes("DATED_AMBIGUOUS")
    }
})

feature("Product360 corrects substitutes and kit components by period and refuses a different link", {
    when() {
        return as("catalog.edit", () => {
            const productId = "BOSS_ASSOC_PRODUCT"
            const toProductId = "BOSS_ASSOC_PART"
            product(productId, "PtPickAssembly")
            product(toProductId)
            const p = {productId, toProductId, quantity: 2, fromDate: "2000-01-01T00:00:00Z"}
            const productAssocTypeEnumId = "PatEquivalent"
            const sub = call(C + "store#CatalogRow", {...p, kind: "association", productAssocTypeEnumId})
            const kit = call(C + "store#CatalogRow", {...p, kind: "kit"})
            const screen = ec.screen.makeTest().rootScreen("component://mr-boss/screen/Products.xml")
            const update = (tab, params) => {
                const out = screen.render("Products/Product360/" + tab + "/updateAssociation", params, "post")
                ec.message.clearErrors()
                return out.errorMessages.join(" ")
            }
            const fromDate = "2001-01-01T00:00:00Z"
            const substitute = {...p, productAssocTypeEnumId, fromDate}
            const missing = update("Associations", substitute)
            const wrong = update("KitComponents", {...p, productAssocId: sub.productAssocId})
            const edited = update("Associations", {...substitute, productAssocId: sub.productAssocId})
            const component = update("KitComponents", {...p, fromDate, productAssocId: kit.productAssocId})
            const {detail} = call(C + "get#ProductDetail", {productId})
            return {sub, kit, missing, wrong, edited, component, detail, fromDate}
        })
    },
    then(r) {
        r.sub.productAssocId != null && r.kit.productAssocId != null
        r.missing.includes("RECORD_UNAVAILABLE")
        r.wrong.includes("RECORD_UNAVAILABLE")
        r.edited === "" && r.component === ""
        r.detail.associationRows.length === 1 && r.detail.kitRows.length === 1
        r.detail.associationRows[0].productAssocId === r.sub.productAssocId
        r.detail.kitRows[0].productAssocId === r.kit.productAssocId
        Number(r.detail.associationRows[0].fromDate) === Date.parse(r.fromDate)
        Number(r.detail.kitRows[0].fromDate) === Date.parse(r.fromDate)
    }
})
