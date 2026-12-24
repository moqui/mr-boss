// A saved find by a custom field that its reader is not told of: the page of each list that has custom fields shows them neither the
// field's name, nor the value searched for, nor the order, in a link, a form or anywhere else (mr-mantle's CustomFieldFind.js untold).
// Demo data of Sales, Customer Service, Accounting, Products and Projects. Authorization stays on.
// Run: ./moq test mr-boss --spec SavedFindFields
const {PARTY, ORDER, INVOICE, PRODUCT, REQUEST, system, define, ids, ended} = ec.resource.script(
    "component://mr-boss/test/Shared/RecordFieldsSpecLib.js"
)
const {render, as} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const WORK = "mantle.work.effort.WorkEffort"
const [HUSH, OPEN] = ["bossHushed", "bossOpen"]

spec({
    setupSpec() {
        login("john.doe")
        for (const entityName of [PARTY, ORDER, INVOICE, PRODUCT, REQUEST, WORK])
            ids.push(
                define(entityName, HUSH, {
                    isFilter: "Y",
                    showInList: "Y",
                    limitToGroups: "Y",
                    userGroups: [{userGroupId: "ADMIN", mayChange: "Y"}]
                })
            )
        ids.push(define(WORK, OPEN, {isFilter: "Y", showInList: "Y"}))
        // one find for every list, shared with everybody: what a list shows of it is by the list
        const make = (entity, values) =>
            call("create#moqui.screen.form." + entity, {formListFindId: "BOSS_SAVED_FIND", ...values})
        system(() => {
            make("FormListFind", {
                description: "By the reader's own fields",
                formLocation: "BOSS_SAVED_FIND",
                orderByField: "-customFields." + HUSH
            })
            for (const [key, fieldValue] of [
                [HUSH, "searchedHushed"],
                [OPEN, "searchedOpen"]
            ])
                make("FormListFindField", {fieldName: "customFields." + key, fieldValue, fieldOperator: "contains"})
            // no list groups by a custom field, but an address may say so
            make("FormListFindField", {fieldName: "groupBy", fieldValue: "customFields." + HUSH})
            make("FormListFindUserGroup", {userGroupId: "ALL_USERS"})
        })
    },
    cleanupSpec: ended
})

feature("the page of ${path} for ${user} has of a saved find what that user is told of: ${told}", {
    where: [
        {path: "Sales/Accounts/Accounts", user: "sales.rep", told: []},
        {path: "Sales/Orders/Orders", user: "sales.rep", told: []},
        {path: "CustomerService/Orders/Orders", user: "customerservice.orderdesk", told: []},
        {path: "CustomerService/Cases/Cases", user: "customerservice.agent", told: []},
        {path: "Accounting/Receivables/Invoices", user: "finance.ar", told: []},
        {path: "Products/Products/List", user: "catalog.edit", told: []},
        {path: "Projects/WorkItems/List", user: "joe.developer", told: [OPEN]},
        // a client contact is told of no field at all
        {path: "Projects/WorkItems/List", user: "sheldon.acme", told: []},
        {path: "Projects/WorkItems/List", user: "john.doe", told: [HUSH, OPEN]}
    ],
    when({path, user}) {
        const page = as(user, () => render("apps/" + path, {formListFindId: "BOSS_SAVED_FIND"}))
        const has = [
            [HUSH, "searchedHushed"],
            [OPEN, "searchedOpen"]
        ].filter(([key, value]) => page.output.includes(key) || page.output.includes(value))
        return {errors: page.errors, broken: page.broken, length: page.output.length, has: has.map(([key]) => key)}
    },
    then({errors, broken, length, has, told}) {
        errors == ""
        broken == false
        length > 5000
        has == told
    }
})

feature("a find that a form posts back keeps the fields its user is told of", {
    when() {
        const json = JSON.stringify({
            list: "all",
            orderByField: `priority,-customFields.${HUSH}`,
            ["customFields." + HUSH]: "a",
            ["customFields." + HUSH + "_op"]: "contains",
            ["customFields." + OPEN]: "b"
        })
        const {kept} = ec.resource.script("component://mr-boss/service/ironstone/projects/WorkItemFind.js")
        const of = user => as(user, () => Object.entries(kept(json)).filter(([, value]) => value !== "").map(String).sort())
        return {joe: of("joe.developer"), john: of("john.doe")}
    },
    then({joe, john}) {
        joe == [`customFields.${OPEN},b`, "list,all", "orderByField,priority"]
        john.length == 5
    }
})
