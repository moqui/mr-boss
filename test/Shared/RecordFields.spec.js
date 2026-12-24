// The custom fields of records on BOSS's pages (service/ironstone/shared/RecordFields.js): each page's box saves for one who may
// change the record there and refuses one who reads it alone and one of another organization, a page saves for its own app only,
// and a field names a user or party that its user sees. What a field may hold, who sees it and what a save compares are the
// framework's (the spec CustomFields of tools). Demo data of Sales, Customer Service, Accounting, Products and People.
// Run: ./moq test mr-boss --spec RecordFields
const {PARTY, ORDER, INVOICE, PRODUCT, REQUEST, EMPLOYMENT, FIELD, asUser, system, define, stored, post, ids, ended} =
    ec.resource.script("component://mr-boss/test/Shared/RecordFieldsSpecLib.js")

spec({
    setupSpec() {
        login("john.doe")
        ids.push(...[PARTY, ORDER, INVOICE, PRODUCT, REQUEST, EMPLOYMENT].map(entityName => define(entityName, FIELD)))
    },
    cleanupSpec: ended
})

feature("the box saves for who may change the record on the page: ${tab}", {
    where: [
        {
            tab: "Sales/Accounts/Customer360/SalesOverview",
            place: "Sales/Accounts/Customer360",
            entityName: PARTY,
            key: "partyId",
            id: "BOSS_SAL_ACC_WINGTIP",
            holder: "sales.rep",
            reader: "sales.reader",
            other: "sales.rep3"
        },
        {
            tab: "Sales/Accounts/ContactDetail",
            place: "Sales/Accounts/ContactDetail",
            entityName: PARTY,
            key: "partyId",
            id: "BOSS_SAL_CON_DANA",
            holder: "sales.rep",
            reader: "sales.reader",
            other: "sales.rep3"
        },
        {
            tab: "CustomerService/Customers/Customer360/ServiceOverview",
            place: "CustomerService/Customers/Customer360",
            entityName: PARTY,
            key: "partyId",
            id: "JoeDist",
            holder: "john.doe",
            reader: "customerservice.agent",
            other: "customerservice.services"
        },
        {
            tab: "Accounting/Receivables/Customer360/Contact",
            place: "Accounting/Receivables/Customer360",
            entityName: PARTY,
            key: "partyId",
            id: "ORG_ACME",
            // by Accounting's own right on a customer, without that of changing its name and contact information
            holder: "finance.ar",
            reader: "finance.read",
            other: "finance.ap"
        },
        // issued: its fields change all the same
        {
            tab: "Accounting/Receivables/InvoiceDetail/Overview",
            place: "Accounting/Receivables/InvoiceDetail",
            entityName: INVOICE,
            key: "invoiceId",
            id: "BOSS_ACCT_AR_FINALIZED",
            holder: "finance.ar",
            reader: "finance.read",
            other: "customerservice.agent"
        },
        {
            tab: "Products/Products/Product360/Summary",
            place: "Products/Products/Product360",
            entityName: PRODUCT,
            key: "productId",
            id: "BOSS_PRD_OWN",
            holder: "catalog.edit",
            reader: "catalog.reader",
            other: "sales.rep"
        },
        {
            tab: "CustomerService/Cases/CaseDetail",
            place: "CustomerService/Cases/CaseDetail",
            entityName: REQUEST,
            key: "requestId",
            id: "BOSS_CS_CASE_THERMO",
            holder: "customerservice.agent",
            reader: "customerservice.read",
            other: "customerservice.services"
        },
        // approved: its fields change all the same
        {
            tab: "CustomerService/Orders/OrderDetail",
            place: "CustomerService/Orders/OrderDetail",
            entityName: ORDER,
            key: "orderId",
            id: "BOSS_CS_SO_PICK",
            holder: "customerservice.orderdesk",
            reader: "customerservice.agent",
            other: "customerservice.services"
        },
        {
            tab: "Sales/Orders/OrderDetail",
            place: "Sales/Orders/OrderDetail",
            entityName: ORDER,
            key: "orderId",
            id: "BOSS_CS_SO_DELIVERED",
            holder: "sales.manager",
            reader: "sales.reader",
            other: "sales.rep3"
        },
        {
            tab: "Commerce/Orders/OrderDetail",
            place: "Commerce/Orders/OrderDetail",
            entityName: ORDER,
            key: "orderId",
            id: "BOSS_CS_SO_HELD",
            holder: "john.doe",
            reader: "commerce.manager",
            other: "commerce.services"
        },
        {
            tab: "People/Employees/Employee360",
            place: "People/Employees/Employee360",
            entityName: EMPLOYMENT,
            key: "partyRelationshipId",
            id: "BOSS_PPL_TOMAS_EMP",
            holder: "people.hr",
            reader: "people.reader",
            other: "people.manager"
        }
    ],
    when({tab, place, entityName, key, id, holder, reader, other}) {
        const send = (username, value) => post(username, tab, place, {[key]: id, ["customFields." + FIELD]: value})
        const refused = [send(reader, "read"), send(other, "other")]
        return {refused, before: stored(entityName, key, id), saved: send(holder, "written"), after: stored(entityName, key, id)}
    },
    then({refused, before, saved, after}) {
        refused.every(text => text !== "") == true
        before == null
        saved == ""
        after == "written"
    }
})

feature("a page saves for its own app, and a field names a party that its user sees", {
    when() {
        const place = "Sales/Accounts/Customer360"
        const partyKey = "bossPartner"
        ids.push(define(PARTY, partyKey, {fieldTypeEnumId: "CftParty", screens: [place]}))
        const send = (customFieldsScreen, values) =>
            post("sales.rep", place + "/SalesOverview", customFieldsScreen, {partyId: "BOSS_SAL_ACC_CONTOSO", ...values})
        const name = partyId => send(place, {["customFields." + partyKey]: partyId})
        const made = partyId =>
            asUser("sales.rep", () => {
                const test = ec.screen.makeTest().rootScreen("component://mr-boss/screen/Sales.xml")
                const values = {
                    partyTypeEnumId: "PtyOrganization",
                    organizationPartyId: "ORG_ZIZI_RETAIL",
                    roleTypeId: "Customer"
                }
                const out = test.render(
                    "Accounts/Accounts/createAccount",
                    {
                        ...values,
                        organizationName: "Boss spelled",
                        customFieldsScreen: place,
                        ["customFields." + partyKey + ":id"]: partyId
                    },
                    "post"
                )
                return Array.from(out.errorMessages || []).join(" | ")
            })
        return {
            ofAnotherApp: send("CustomerService/Customers/Customer360", {["customFields." + FIELD]: "x"}),
            ofNone: send("Sales/Home", {["customFields." + FIELD]: "x"}),
            // Biziwork Sales' account, which the rep of Retail does not see, and one that is not there
            unseen: name("BOSS_SAL_ACC_FABRIKAM"),
            missing: name("BOSS_NO_PARTY"),
            // the other names that a field's value may be given under
            spelled: ["BOSS_SAL_ACC_FABRIKAM", "BOSS_NO_PARTY"].flatMap(partyId => [
                send(place, {["customFields." + partyKey + ":id"]: partyId}),
                send(place, {["customFields." + partyKey]: "", ["customFields." + partyKey + ":id"]: partyId}),
                send(place, {customFields: {[partyKey]: partyId}}),
                send(place, {customFields: {[partyKey + ":id"]: partyId}}),
                made(partyId)
            ]),
            seen: name("BOSS_SAL_ACC_WINGTIP"),
            partner: system(
                () => ec.entity.find(PARTY).condition("partyId", "BOSS_SAL_ACC_CONTOSO").useCache(false).one().customFields
            )
        }
    },
    then({ofAnotherApp, ofNone, unseen, missing, spelled, seen, partner}) {
        // one that is not there and one that the user does not see get the same words
        spelled.every(text => /There is no party BOSS_(SAL_ACC_FABRIKAM|NO_PARTY)/.test(text)) == true
        new Set(spelled.concat(unseen, missing).map(text => text.replace(/BOSS_(SAL_ACC_FABRIKAM|NO_PARTY)/g, "ID"))).size == 1
        ofAnotherApp.includes("PLACE_UNAVAILABLE") == true
        ofNone.includes("PLACE_UNAVAILABLE") == true
        unseen.includes("There is no party BOSS_SAL_ACC_FABRIKAM") == true
        missing.includes("There is no party BOSS_NO_PARTY") == true
        seen == ""
        partner.bossPartner == "BOSS_SAL_ACC_WINGTIP"
        partner[FIELD] == null
    }
})

feature("a page shows the fields that are on it and for the record's type, to read where the user may not change the record", {
    when() {
        const place = "Sales/Accounts/ContactDetail"
        ids.push(define(EMPLOYMENT, "bossElsewhere", {screens: ["People/Employees/Employee360"]}))
        ids.push(define(PARTY, "bossPersons", {typeFieldName: "partyTypeEnumId", recordTypes: ["PtyPerson"], screens: [place]}))
        const {shownAt, shown, paths} = ec.resource.script("component://mr-boss/service/ironstone/shared/RecordFields.js")
        const plain = found => found && {path: found.path, readOnly: found.readOnly}
        system(() => call("org.moqui.impl.CustomFieldServices.end#CustomField", {customFieldId: ids[0]}))
        try {
            return {
                person: plain(shownAt(place, "BOSS_SAL_CON_DANA")),
                organization: plain(shownAt(place, "BOSS_SAL_ACC_WINGTIP")),
                noField: plain(shownAt("CustomerService/Customers/Customer360", "JoeDist")),
                // an app with no place for the record
                noPlace: plain(shown(PRODUCT, "Projects", "BOSS_PRD_OWN")),
                reader: asUser("catalog.reader", () => plain(shown(PRODUCT, "Products", "BOSS_PRD_OWN"))),
                notScreens: paths().filter(path => ec.screen.pathTarget("", "apps/" + path) !== "screen")
            }
        } finally {
            system(() => call("org.moqui.impl.CustomFieldServices.end#CustomField", {customFieldId: ids[0], restore: true}))
        }
    },
    then({person, organization, noField, noPlace, reader, notScreens}) {
        person == {path: "Sales/Accounts/ContactDetail", readOnly: false}
        organization == null
        noField == null
        noPlace == null
        reader == {path: "Products/Products/Product360", readOnly: true}
        notScreens == []
    }
})

feature("in Accounting the fields of a customer change, and not those of another party or of the user's own", {
    when() {
        const place = "Accounting/Receivables/Customer360"
        const send = (username, partyId, more) =>
            post(username, place + "/Contact", place, {partyId, ["customFields." + FIELD]: "credit", ...more})
        const kept = () => stored(PARTY, "partyId", "BOSS_ACCT_AR")
        const before = kept()
        return {
            own: send("finance.ar", "BOSS_ACCT_AR"),
            ownAsAdmin: send(
                "john.doe",
                system(() => ec.user.userAccount.partyId)
            ),
            unchanged: kept() === before,
            // an account of Sales that has bought nothing of the organization
            elsewhere: send("john.doe", "BOSS_SAL_ACC_WINGTIP", {organizationPartyId: "BOSS_ACCT_ORG"}),
            clerkElsewhere: [{organizationPartyId: "BOSS_ACCT_ORG"}, {}].map(more => send("finance.ar", "BOSS_SAL_ACC_WINGTIP", more)),
            // what the page offers them, and what stays theirs who correct a customer's record
            offered: ["finance.ar", "finance.read"].map(username =>
                asUser(
                    username,
                    () =>
                        ec.resource
                            .script("component://mr-boss/service/ironstone/shared/RecordFields.js")
                            .shown(PARTY, "Accounting", "ORG_ACME")?.readOnly
                )
            ),
            isEditor: asUser("finance.ar", () => {
                ec.message.pushErrors()
                try {
                    ec.resource
                        .script("component://mr-mantle/service/mantle/party/PartyNotes.js")
                        .requirePartyEdit("ORG_ACME", true)
                    return true
                } catch (error) {
                    return false
                } finally {
                    ec.message.clearErrors()
                    ec.message.popErrors()
                }
            })
        }
    },
    then({own, ownAsAdmin, unchanged, elsewhere, clerkElsewhere, offered, isEditor}) {
        own != ""
        ownAsAdmin != ""
        unchanged == true
        elsewhere.includes("_UNAVAILABLE") == true
        clerkElsewhere.every(text => text !== "") == true
        offered == [false, true]
        isEditor == false
    }
})

feature("who changes an app's settings defines the fields of its records, and of no other app", {
    when() {
        const settings = (username, app, values) =>
            asUser(username, () => {
                const test = ec.screen.makeTest().rootScreen(`component://mr-boss/screen/${app}.xml`)
                const out = test.render(
                    "Settings/CustomFields/EditField/storeField",
                    {entityName: PARTY, fieldTypeEnumId: "CftText", ...values},
                    "post"
                )
                return Array.from(out.errorMessages || []).join(" | ")
            })
        const offered = (username, app) =>
            asUser(username, () => {
                const test = ec.screen.makeTest().rootScreen(`component://mr-boss/screen/${app}.xml`)
                const out = test.render("Settings/CustomFields/EditField/choices", {choice: "screens", entityName: PARTY}, null)
                return Array.from(JSON.parse(out.output || "[]"), ({label}) => label).sort()
            })
        const made = () =>
            system(() =>
                Array.from(
                    ec.entity.find("moqui.entity.CustomField").condition("label", "like", "Route %").useCache(false).list()
                )
            )
        const own = settings("sales.admin", "Sales", {
            label: "Route day",
            screens: "Sales/Accounts/Customer360",
            limitToGroups: "Y",
            seeGroups: "BOSS_SALES_ADMIN"
        })
        const out = {
            own,
            made: made()
                .map(({fieldKey, isAdminLimit}) => fieldKey + isAdminLimit)
                .join(),
            offeredToSales: offered("sales.admin", "Sales"),
            offeredToAll: offered("john.doe", "Admin").length,
            // of another app, of every page, with a group of another app, and by one who changes no settings
            otherApp: settings("sales.admin", "Sales", {label: "Route a", screens: "CustomerService/Customers/Customer360"}),
            shared: settings("sales.admin", "Sales", {label: "Route b"}),
            otherGroup: settings("sales.admin", "Sales", {
                label: "Route c",
                screens: "Sales/Accounts/Customer360",
                limitToGroups: "Y",
                seeGroups: "BOSS_PEOPLE_ADMIN"
            }),
            rep: settings("sales.rep", "Sales", {label: "Route d", screens: "Sales/Accounts/Customer360"})
        }
        ids.push(...made().map(({customFieldId}) => customFieldId))
        return {...out, count: made().length}
    },
    then({own, made, offeredToSales, offeredToAll, otherApp, shared, otherGroup, rep, count}) {
        own == ""
        made == "routeDayN"
        offeredToSales == ["Contacts in Sales", "Customers in Sales"]
        offeredToAll >= 4
        otherApp.includes("You do not manage the custom fields of") == true
        shared.includes("Choose where it shows") == true
        otherGroup != ""
        rep != ""
        count == 1
    }
})

feature("a field of an approved order changes with who and when in its Changes log, and its revision and approval stay", {
    when() {
        const place = "CustomerService/Orders/OrderDetail"
        const orderId = "BOSS_CS_SO_PACKED"
        const read = () => system(() => ec.entity.find(ORDER).condition("orderId", orderId).useCache(false).one())
        ids.push(
            define(ORDER, "bossGate", {
                label: "Gate",
                fieldTypeEnumId: "CftChoice",
                options: [
                    {optionValue: "n", label: "North gate"},
                    {optionValue: "s", label: "South gate"}
                ]
            })
        )
        ids.push(define(ORDER, "bossHidden", {limitToGroups: "Y", userGroups: [{userGroupId: "ADMIN", mayChange: "Y"}]}))
        const before = read()
        const saved = post("customerservice.orderdesk", place, place, {orderId, "customFields.bossGate": "n"})
        system(() => read().set("customFields", {bossHidden: "for us"}).update())
        const history = asUser("customerservice.orderdesk", () =>
            ec.resource
                .script("component://mr-mantle/service/mantle/order/SalesQuotes.js")
                .history(orderId, "salesOrder")
                .map(({fieldText, newText, userName}) => [fieldText, newText, userName !== ""].join())
        )
        const after = read()
        return {
            saved,
            history,
            status: after.statusId,
            sameRevision: String(before.orderRevision) === String(after.orderRevision),
            was: before.statusId
        }
    },
    then({saved, history, status, sameRevision, was}) {
        saved == ""
        history[0] == "Gate,North gate,true"
        history.some(text => text.includes("bossHidden") || text.includes("for us")) == false
        status == was
        sameRevision == true
    }
})

feature("a history names a changed custom field by its label, and has no change of one its reader does not see: ${service}", {
    where: [
        {
            service: "ironstone.accounting.ReceivableServices.get#InvoiceContext",
            parameters: {organizationPartyId: "BOSS_ACCT_ORG", invoiceId: "BOSS_ACCT_AR_FINALIZED"},
            entityName: INVOICE,
            key: "invoiceId",
            user: "finance.ar",
            namesOf: out => out.receivable.history.map(row => row.changedFieldName)
        },
        {
            service: "ironstone.products.CatalogServices.get#ProductDetail",
            parameters: {productId: "BOSS_PRD_OWN"},
            entityName: PRODUCT,
            key: "productId",
            user: "catalog.edit",
            namesOf: out => out.detail.historyRows.map(row => row.changedFieldName)
        },
        {
            service: "ironstone.warehouse.InventoryServices.get#AssetAudit",
            parameters: {assetId: "BOSS_WH_LOT_AVAIL"},
            entityName: "mantle.product.asset.Asset",
            key: "assetId",
            user: "warehouse.read",
            namesOf: out => out.auditRows.map(row => row.fieldText)
        }
    ],
    when({service, parameters, entityName, key, user, namesOf}) {
        ids.push(define(entityName, "bossDock", {label: "Loading dock"}))
        ids.push(
            define(entityName, "bossHush", {
                label: "Hushed",
                limitToGroups: "Y",
                userGroups: [{userGroupId: "ADMIN", mayChange: "Y"}]
            })
        )
        system(() =>
            ec.entity
                .find(entityName)
                .condition(key, parameters[key])
                .one()
                .set("customFields", {bossDock: "4", bossHush: "secret"})
                .update()
        )
        const names = asUser(user, () => Array.from(namesOf(call(service, parameters))))
        return {names}
    },
    then({names}) {
        names.includes("Loading dock") == true
        names.some(name => /hush|customFields/i.test(name)) == false
    }
})
