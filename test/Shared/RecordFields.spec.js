// The custom fields of records on BOSS's pages (service/ironstone/shared/RecordFields.js): each page's box saves for one who may
// change the record there and refuses one who reads it alone and one of another organization, a page saves for its own app only,
// and a field names a user or party that its user sees. What a field may hold, who sees it and what a save compares are the
// framework's (the spec CustomFields of tools). Demo data of Sales, Customer Service, Accounting, Products and People.
// Run: ./moq test mr-boss --spec RecordFields
const {asUser, system} = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const PARTY = "mantle.party.Party"
const INVOICE = "mantle.account.invoice.Invoice"
const PRODUCT = "mantle.product.Product"
const REQUEST = "mantle.request.Request"
const EMPLOYMENT = "mantle.humanres.employment.Employment"
const FIELD = "bossNote"
const define = (entityName, fieldKey, more = {}) =>
    system(() =>
        call("org.moqui.impl.CustomFieldServices.store#CustomField", {
            entityName,
            fieldKey,
            label: "Boss " + fieldKey,
            fieldTypeEnumId: "CftText",
            ...more
        })
    ).customFieldId
const stored = (entityName, key, id) =>
    system(() => ec.entity.find(entityName).condition(key, id).useCache(false).one().customFields?.[FIELD] ?? null)
// What the box of a page posts, sent to the page's own transition as the user: "" when it saved, else the refusal
const post = (username, tab, place, values) =>
    asUser(username, () => {
        const [app, ...path] = tab.split("/")
        const out = ec.screen
            .makeTest()
            .rootScreen(`component://mr-boss/screen/${app}.xml`)
            .render(
                [...path, "storeRecordFields"].join("/"),
                {customFieldsScreen: place, customFieldsRead: "{}", ...values},
                "post"
            )
        return (
            Array.from(out.errorMessages || []).join(" | ") ||
            String(out.output || "").match(/PERMISSION_DENIED|_UNAVAILABLE/)?.[0] ||
            ""
        )
    })
let ids = []

spec({
    setupSpec() {
        login("john.doe")
        ids = [PARTY, INVOICE, PRODUCT, REQUEST, EMPLOYMENT].map(entityName => define(entityName, FIELD))
    },
    // an ended field is on no page of the specs after this one
    cleanupSpec() {
        for (const customFieldId of ids) system(() => call("org.moqui.impl.CustomFieldServices.end#CustomField", {customFieldId}))
    }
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
            holder: "john.doe",
            reader: "finance.read",
            other: "finance.ar"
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
        return {
            ofAnotherApp: send("CustomerService/Customers/Customer360", {["customFields." + FIELD]: "x"}),
            ofNone: send("Sales/Home", {["customFields." + FIELD]: "x"}),
            // Biziwork Sales' account, which the rep of Retail does not see, and one that is not there
            unseen: name("BOSS_SAL_ACC_FABRIKAM"),
            missing: name("BOSS_NO_PARTY"),
            seen: name("BOSS_SAL_ACC_WINGTIP"),
            partner: system(
                () => ec.entity.find(PARTY).condition("partyId", "BOSS_SAL_ACC_CONTOSO").useCache(false).one().customFields
            )
        }
    },
    then({ofAnotherApp, ofNone, unseen, missing, seen, partner}) {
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
