// The custom fields of records in BOSS's lists and in the forms of a new one (service/ironstone/shared/RecordFields.js finds and
// storeNew; mr-mantle's CustomFieldFind.js): a list finds and orders by a field as its type, by its address or a saved find, and not at
// all by one its user does not see; a new record is made with its fields; and each screen answers the options of a user or party.
// Demo data of Sales, Customer Service, Accounting and Products. Run: ./moq test mr-boss --spec RecordFieldLists
const {PARTY, ORDER, INVOICE, PRODUCT, REQUEST, asUser, system, define, ids, ended} = ec.resource.script(
    "component://mr-boss/test/Shared/RecordFieldsSpecLib.js"
)

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec: ended
})

feature("each page, list and form with a user or party field answers its options", {
    when() {
        const without = [
            "Sales/Accounts/Customer360/SalesOverview",
            "Sales/Accounts/ContactDetail",
            "Sales/Accounts/Accounts",
            "Sales/QuickCreate/NewAccount",
            "CustomerService/Customers/Customer360/ServiceOverview",
            "CustomerService/Cases/CaseDetail",
            "CustomerService/Cases/Cases",
            "CustomerService/Cases/NewCase",
            "Accounting/Receivables/Customer360/Contact",
            "Accounting/Receivables/InvoiceDetail/Overview",
            "Accounting/Receivables/Invoices",
            "Products/Products/Product360/Summary",
            "Products/Products/List",
            "Products/Products/NewProduct",
            "People/Employees/Employee360",
            "Sales/Orders/Orders",
            "Sales/Orders/OrderDetail",
            "CustomerService/Orders/Orders",
            "CustomerService/Orders/OrderDetail",
            "Commerce/Orders/OrderDetail",
            "Projects/WorkItems/WorkItemDetail",
            "Projects/WorkItems/List",
            "Projects/WorkItems/NewItem"
        ].filter(path => {
            const [app, ...rest] = path.split("/")
            const test = ec.screen.makeTest().rootScreen(`component://mr-boss/screen/${app}.xml`)
            const out = test.render(
                [...rest, "recordFieldOptions"].join("/"),
                {type: "CftParty", term: "Contoso", productId: "BOSS_PRD_OWN"},
                null
            )
            return !/^\s*\[/.test(String(out.output || "")) || Array.from(out.errorMessages || []).length
        })
        return {without}
    },
    then({without}) {
        without == []
    }
})

feature("a list finds and orders by a custom field as its type, and by one its user does not see not at all: ${app}", {
    where: [
        {
            app: "Sales",
            list: "Accounts/Accounts",
            entityName: PARTY,
            key: "partyId",
            low: "BOSS_SAL_ACC_WINGTIP",
            high: "BOSS_SAL_ACC_CONTOSO",
            user: "sales.manager"
        },
        {
            app: "Products",
            list: "Products/List",
            entityName: PRODUCT,
            key: "productId",
            low: "BOSS_PRD_OWN",
            high: "BOSS_PRD_DRAFT",
            user: "catalog.edit"
        },
        {
            app: "CustomerService",
            list: "Cases/Cases",
            parameters: {view: "all"},
            entityName: REQUEST,
            key: "requestId",
            low: "BOSS_CS_CASE_THERMO",
            high: "BOSS_CS_CASE_FILTERS",
            user: "customerservice.manager"
        },
        {
            app: "CustomerService",
            list: "Orders/Orders",
            parameters: {list: "all"},
            entityName: ORDER,
            key: "orderId",
            low: "BOSS_CS_SO_PICK",
            high: "BOSS_CS_SO_PACKED",
            user: "customerservice.agent"
        },
        {
            app: "Sales",
            list: "Orders/Orders",
            entityName: ORDER,
            key: "orderId",
            low: "BOSS_CS_SO_PICK",
            high: "BOSS_CS_SO_PACKED",
            user: "sales.manager"
        },
        {
            app: "Accounting",
            list: "Receivables/Invoices",
            parameters: {organizationPartyId: "BOSS_ACCT_ORG"},
            entityName: INVOICE,
            key: "invoiceId",
            low: "BOSS_ACCT_AR_FINALIZED",
            high: "BOSS_ACCT_INVOICE",
            user: "finance.ar"
        }
    ],
    when({app, list, parameters = {}, entityName, key, low, high, user}) {
        // two lists of one record have a field each
        const [load, shut] = ["load" + app, "shut" + app]
        ids.push(define(entityName, load, {label: "Tested load", fieldTypeEnumId: "CftDecimal", showInList: "Y", isFilter: "Y"}))
        ids.push(
            define(entityName, shut, {limitToGroups: "Y", userGroups: [{userGroupId: "ADMIN", mayChange: "Y"}], isFilter: "Y"})
        )
        const put = (id, value) =>
            system(() => {
                const row = ec.entity.find(entityName).condition(key, id).one()
                row.set("customFields", {[load + ":number-decimal"]: value, [shut]: "secret " + id}).update()
            })
        put(low, "9")
        put(high, "10")
        const show = more =>
            asUser(user, () => {
                const out = ec.screen
                    .makeTest()
                    .rootScreen(`component://mr-boss/screen/${app}.xml`)
                    .renderMode("csv")
                    .render(list, {...parameters, pageSize: "20", ...more}, null)
                return String(out.output || "")
            })
        const name = "customFields." + load
        const found = {[name + "_from"]: "1", orderByField: "-" + name}
        const all = show(found)
        // the same find, saved: its values and its order are in the context alone
        const formListFindId = "BOSS_RF_" + app + entityName.split(".").pop()
        system(() => {
            const make = (entity, values) =>
                ec.entity
                    .makeValue("moqui.screen.form." + entity)
                    .setAll({formListFindId, ...values})
                    .create()
            make("FormListFind", {description: "Loads", formLocation: app + "/" + list, orderByField: found.orderByField})
            make("FormListFindField", {fieldName: name + "_from", fieldValue: "1"})
            make("FormListFindUserGroup", {userGroupId: "ALL_USERS"})
        })
        const rowsOf = text => text.split("\n").filter(line => line.trim())
        const cells = rowsOf(all).map(line => Array.from(line.matchAll(/("(?:[^"]|"")*"|[^",]*)(?:,|\r?$)/g), match => match[1]))
        const column = cells[0].indexOf("Tested load")
        const customs = asUser(user, () =>
            ec.resource
                .script("component://mr-mantle/service/mantle/record/CustomFieldFind.js")
                .of(entityName, {
                    values: {
                        [name + ":id"]: "9",
                        orderByField: "-" + name + ":id,customFields." + shut,
                        ["customFields." + shut]: "x"
                    }
                })
        )
        return {
            shown: cells.map(row => row[column]).join(),
            saved: show({formListFindId}) === all,
            // the names with a type, as the entity engine has them, and those of a field that the user does not see
            spelled: [Object.keys(customs.given).join(), customs.orderBy.join()],
            wanted: [name, "-" + name + ":number-decimal"],
            nine: rowsOf(show({[name]: "9.0"})).length - 1,
            // a field limited to others is no column, and a find by it is a find of everything
            isShown: all.includes("secret") || all.includes(shut),
            isBlind: show({["customFields." + shut]: "secret " + low}) === show({["customFields." + shut]: "other"})
        }
    },
    then({shown, saved, spelled, wanted, nine, isShown, isBlind}) {
        saved == true
        spelled == wanted
        // the greater number first, not the later text
        shown == "Tested load,10,9"
        nine == 1
        isShown == false
        isBlind == true
    }
})

feature("a new ${record} is made with its custom fields, and not without one that its form requires", {
    where: [
        {
            record: "account",
            app: "Sales",
            path: "Accounts/Accounts/createAccount",
            entityName: PARTY,
            key: "partyId",
            user: "sales.rep",
            name: "organizationName",
            values: {partyTypeEnumId: "PtyOrganization", organizationPartyId: "ORG_ZIZI_RETAIL", roleTypeId: "Customer"},
            nameOf: "mantle.party.Organization"
        },
        {
            record: "order",
            app: "Sales",
            path: "Orders/Orders/createSalesOrder",
            entityName: ORDER,
            key: "orderId",
            user: "sales.rep",
            name: "orderName",
            values: {organizationPartyId: "ORG_ZIZI_RETAIL", customerPartyId: "BOSS_SAL_ACC_WINGTIP"},
            nameOf: ORDER
        },
        {
            record: "product",
            app: "Products",
            path: "Products/NewProduct/create",
            entityName: PRODUCT,
            key: "productId",
            user: "catalog.edit",
            name: "productName",
            values: {productTypeEnumId: "PtAsset", ownerPartyId: "ORG_ZIZI_SERVICES", amountUomId: "OTH_ea"},
            nameOf: PRODUCT
        },
        {
            record: "case",
            app: "CustomerService",
            path: "Cases/NewCase/createCase",
            entityName: REQUEST,
            key: "requestId",
            user: "customerservice.agent",
            name: "requestName",
            values: {
                organizationPartyId: "ORG_ZIZI_RETAIL",
                customerPartyId: "CustJqp",
                requestCategoryId: "BOSS_CS_Q_SUPPORT",
                requestTypeEnumId: "RqtSupport"
            },
            // the case is a colleague's as it is made
            forAnother: {assigneePartyId: "BOSS_CS_MANAGER"},
            nameOf: REQUEST
        }
    ],
    when({record, app, path, entityName, key, user, name, values, forAnother = {}, nameOf}) {
        ids.push(define(entityName, "bossAsked", {label: "Asked " + record, isRequired: "Y"}))
        ids.push(define(entityName, "bossFirst", {defaultValue: "first"}))
        const customFieldsScreen = system(() =>
            ec.resource.script("component://mr-boss/service/ironstone/shared/RecordFields.js").placeOf(entityName, app)
        )
        const send = (label, more) =>
            asUser(user, () => {
                const out = ec.screen
                    .makeTest()
                    .rootScreen(`component://mr-boss/screen/${app}.xml`)
                    .render(path, {...values, [name]: label, customFieldsScreen, ...more}, "post")
                return Array.from(out.errorMessages || []).join(" | ")
            })
        const made = label =>
            system(() => Array.from(ec.entity.find(nameOf).condition(name, label).useCache(false).list(), row => row[key]))
        const without = send("Boss without", {"customFields.bossAsked": ""})
        const withIt = send("Boss with", {"customFields.bossAsked": "yes", ...forAnother})
        const [id] = made("Boss with")
        const fields = id && system(() => ec.entity.find(entityName).condition(key, id).useCache(false).one().customFields)
        // the specs after this one make such records
        for (const customFieldId of ids.slice(-2))
            system(() => call("org.moqui.impl.CustomFieldServices.end#CustomField", {customFieldId}))
        return {without, notMade: made("Boss without").length, withIt, asked: fields?.bossAsked, first: fields?.bossFirst}
    },
    then({without, notMade, withIt, asked, first}) {
        without.includes("is required") == true
        notMade == 0
        withIt == ""
        asked == "yes"
        first == "first"
    }
})

feature("a form for a new account that is sent again changes no field of the account it made", {
    when() {
        ids.push(define(PARTY, "bossAgain"))
        const send = bossAgain =>
            asUser("sales.rep", () => {
                const test = ec.screen.makeTest().rootScreen("component://mr-boss/screen/Sales.xml")
                const values = {partyTypeEnumId: "PtyOrganization", organizationPartyId: "ORG_ZIZI_RETAIL", roleTypeId: "Customer"}
                const out = test.render(
                    "Accounts/Accounts/createAccount",
                    {
                        ...values,
                        organizationName: "Boss again",
                        operationKey: "BOSS_RF_AGAIN",
                        customFieldsScreen: "Sales/Accounts/Customer360",
                        "customFields.bossAgain": bossAgain
                    },
                    "post"
                )
                return Array.from(out.errorMessages || []).join(" | ")
            })
        const errors = [send("first"), send("second")]
        const made = system(() =>
            Array.from(ec.entity.find("mantle.party.PartyDetail").condition("organizationName", "Boss again").list(), ({partyId}) =>
                ec.entity.find(PARTY).condition("partyId", partyId).useCache(false).one()
            )
        )
        return {errors, values: made.map(({customFields}) => customFields?.bossAgain)}
    },
    then({errors, values}) {
        errors == ["", ""]
        values == ["first"]
    }
})
