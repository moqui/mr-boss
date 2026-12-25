// The custom fields of records on BOSS's screens (mr-moqui docs/data/Custom-Fields.md): where each record shows them and who may
// change them there. The definitions, the limits to groups, the checks of a value and the history are the framework's.
//
// A place is a record's page in an app, by its path under the apps root. A field that is defined for a place is on that page, on the
// app's forms of the record and in its list, which all name the place as their screen-path; a field for no place is on every one.
// A place is about where a field is shown and keeps nothing secret.
//
// Nothing here is authority but requireChange, which each save asks: the record as its page checks it, by the rule of the
// record's own changes. Such a field is the company's own note and no agreed term, so an approved order's or an issued invoice's
// changes too.
const {find, one, blank} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const L = (words, values) => ec.resource.expand(words, "", values || {})
const PARTY = "mantle.party.Party"
const PRODUCT = "mantle.product.Product"
const INVOICE = "mantle.account.invoice.Invoice"
const REQUEST = "mantle.request.Request"
const EMPLOYMENT = "mantle.humanres.employment.Employment"
const WORK = "mantle.work.effort.WorkEffort"
const ORDER = "mantle.order.OrderHeader"

// What people call a record of each
const RECORD_LABELS = {
    [PARTY]: "Customer or contact",
    [PRODUCT]: "Product",
    [INVOICE]: "Invoice",
    [REQUEST]: "Case",
    [EMPLOYMENT]: "Employee",
    [WORK]: "Work item",
    [ORDER]: "Order"
}

const denied = (reason, message) =>
    ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js").denied(reason, message)
// A check of an app or of Mantle that is a service: its answer, its refusal thrown
function asked(name, parameters, apart = false) {
    const out = ec.service.sync().name(name).parameters(parameters).requireNewTransaction(apart).call() || {}
    if (!ec.message.hasError()) return out
    const refusal = ec.message.getErrorsString()
    ec.message.clearErrors()
    throw new Error(refusal)
}
// A person or an organization, by the rule for who corrects its name and contact information, but nobody their own: others keep
// these facts about them. checkSeen(partyId, values) refuses one that the app does not show the user.
const partyEdit = checkSeen => (partyId, inSave, values) => {
    if (inSave) checkSeen(partyId, values)
    if (partyId === ec.user.userAccount?.partyId) denied("OWN_PARTY", "The fields of your own record are changed by someone else")
    ec.resource.script("component://mr-mantle/service/mantle/party/PartyNotes.js").requirePartyEdit(partyId, true)
}

const checkRecord = (service, appRoot, recordType) => partyId => asked(service, {appRoot, recordType, recordId: partyId})
// A customer of an organization in Accounting: by who edits its receivables, as its finance details are, or by the rule of partyEdit.
// Its name and contact information stay with that rule alone.
const customerEdit = (partyId, inSave, values) => {
    const isOwn = partyId === ec.user.userAccount?.partyId
    const {has} = ec.resource.script("component://mr-mantle/service/mantle/Access.js")
    if (!isOwn && has("RECEIVABLE_EDIT") && customerOrganization(partyId, values?.organizationPartyId, "RECEIVABLE_EDIT")) return
    partyEdit((id, posted) => {
        if (!customerOrganization(id, posted?.organizationPartyId)) denied("RECORD_UNAVAILABLE", "This customer is not available")
    })(partyId, inSave, values)
}
const inSales = recordType => checkRecord("ironstone.sales.ContextServices.check#Record", "Sales", recordType)
// The organization that the page of a customer in Accounting is of: the one that is named, else the active one or the first of the
// user's that has the customer, as the form of a box does not name it. With a permission, one where the user has that too.
function customerOrganization(customerPartyId, organizationPartyId, permission = null) {
    const {userOrgIds, activeOrgId} = ec.resource.script("component://mr-mantle/service/mantle/Access.js").organizations()
    const candidates = blank(organizationPartyId)
        ? new Set([activeOrgId, ...Array.from(userOrgIds || [])])
        : [organizationPartyId]
    // each in a transaction of its own, as a refusal undoes the one it is in
    const isOf = organization => {
        try {
            asked(
                "mantle.account.CustomerFinanceServices.check#CustomerScope",
                {organizationPartyId: organization, customerPartyId, permission},
                true
            )
            return true
        } catch (error) {
            ec.message.clearErrors()
            return false
        }
    }
    return Array.from(candidates).find(organization => !blank(organization) && isOf(organization)) || null
}

// By path: the entity; the name of its records there, in the plural; isOffered, false where no field is defined for it alone; back,
// what the page's address needs, of the record and of what the form posted (its key when left out); requireChange(id, inSave, values),
// which refuses who may not change the record there. With inSave it checks that the user sees the record in the app too, and locks it;
// a page that asks has checked that. values are what the form posted.
// A sales order on its page in an app: one the app's own service of the page finds for the user (OrderPageApps.js), and by the rule of
// who edits an order of its organization. Approved, it changes too, and its revision and approval stay.
const orderPlace = appRoot => ({
    entityName: ORDER,
    records: "Orders",
    requireChange: (orderId, inSave) => {
        if (inSave) {
            const {record} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderPageApps.js").appOf(appRoot)
            if (!asked(record, {appRoot, orderId, approvalWarnings: false}).orderFound)
                denied("RECORD_UNAVAILABLE", "This order is not available")
        }
        ec.resource.script("component://mr-mantle/service/mantle/order/OrderNotes.js").inScope(orderId, null, true)
    }
})
// The page of a work item has no box: its fields are among its facts and in its Edit form, and are saved with its own (WorkItemCustom.js).
const workPlace = (records = "Work items") => ({
    entityName: WORK,
    records,
    requireChange: () => denied("PLACE_UNAVAILABLE", "This page has no fields to save")
})
const PLACES = {
    "Sales/Accounts/Customer360": {
        entityName: PARTY,
        records: "Customers",
        back: ({partyId}) => ({customerPartyId: partyId}),
        requireChange: partyEdit(inSales("account"))
    },
    "Sales/Accounts/ContactDetail": {
        entityName: PARTY,
        records: "Contacts",
        requireChange: partyEdit(inSales("contact"))
    },
    "CustomerService/Customers/Customer360": {
        entityName: PARTY,
        records: "Customers",
        back: ({partyId}) => ({customerPartyId: partyId}),
        requireChange: partyEdit(
            checkRecord("ironstone.customerservice.AccessServices.check#Record", "CustomerService", "customer")
        )
    },
    "Accounting/Receivables/Customer360": {
        entityName: PARTY,
        records: "Customers",
        back: ({partyId}, {organizationPartyId}) => ({
            customerPartyId: partyId,
            organizationPartyId: customerOrganization(partyId, organizationPartyId)
        }),
        requireChange: customerEdit
    },
    "Accounting/Receivables/InvoiceDetail": {
        entityName: INVOICE,
        records: "Customer invoices",
        back: ({invoiceId, fromPartyId}) => ({invoiceId, recordId: invoiceId, organizationPartyId: fromPartyId}),
        requireChange: (invoiceId, inSave) => {
            ec.resource
                .script("component://mr-mantle/service/mantle/account/InvoiceWorkflowLib.js")
                .writeInvoice({invoiceId}, inSave)
        }
    },
    "CustomerService/Cases/CaseDetail": {
        entityName: REQUEST,
        records: "Cases",
        back: ({requestId}) => ({requestId, tab: "overview"}),
        requireChange: requestId => {
            const service = ec.resource.script("component://mr-boss/service/ironstone/customerservice/CustomerService.js")
            service.requireCaseEdit(service.required(), requestId)
        }
    },
    "People/Employees/Employee360": {
        entityName: EMPLOYMENT,
        records: "Employees",
        back: ({partyRelationshipId}) => ({
            partyRelationshipId,
            partyId: one("mantle.party.PartyRelationship", {partyRelationshipId})?.fromPartyId
        }),
        requireChange: partyRelationshipId => {
            if (!asked("mantle.humanres.PeopleServices.check#EmploymentAccess", {partyRelationshipId}).canEdit)
                denied("PERMISSION_DENIED", "Changing an employment needs HR editing at its employer")
        }
    },
    "Sales/Orders/OrderDetail": orderPlace("Sales"),
    "CustomerService/Orders/OrderDetail": orderPlace("CustomerService"),
    "Commerce/Orders/OrderDetail": orderPlace("Commerce"),
    "Projects/WorkItems/WorkItemDetail": workPlace(),
    "Commons/Tasks/TaskDetail": workPlace("Tasks"),
    "CustomerService/Cases/WorkItemDetail": workPlace(),
    "Sales/Pipeline/WorkItemDetail": workPlace(),
    "People/Tasks/WorkItemDetail": workPlace("Tasks"),
    "Manufacturing/WorkCenters/WorkItemDetail": workPlace(),
    "Maintenance/WorkOrders/WorkItemDetail": workPlace()
}
const appOf = path => String(path).split("/")[0]
// Product 360 in each app that shows it; the catalog's own check knows the apps that change it
const PRODUCT_PATHS = [
    "Products/Products/Product360",
    "Commerce/Merchandising/Product360",
    "Sales/Products/Product360",
    "CustomerService/Availability/Product360",
    "Purchasing/Products/Product360",
    "Warehouse/Inventory/Product360",
    "Manufacturing/BillsOfMaterials/Product360",
    "Maintenance/Equipment/Product360",
    "Accounting/Records/Product360"
]
// Those where the catalog is edited, the only ones that are offered for a field: on the others nobody could fill it
const CATALOG_APPS = ["Products", "Commerce", "Maintenance"]
const paths = () => [...Object.keys(PLACES), ...PRODUCT_PATHS]
const productPlace = path => ({
    entityName: PRODUCT,
    records: "Products",
    isOffered: CATALOG_APPS.includes(appOf(path)),
    requireChange: productId => {
        const parameters = {appRoot: appOf(path), recordId: productId, need: "catalogEdit", checkOnly: true}
        if (!asked("ironstone.products.CatalogServices.get#CatalogRecord", parameters).record)
            denied("PERMISSION_DENIED", "Changing a product needs catalog editing in an app that has it")
    }
})
// What is at a path; null when it is no place
const placeAt = path => (Object.hasOwn(PLACES, path) ? PLACES[path] : PRODUCT_PATHS.includes(path) ? productPlace(path) : null)

const keyOf = entityName => ec.entity.getEntityDefinition(entityName).getPkFieldNames()[0]
// The place of a record of the entity in the app; null when the app has none. An app has one place for an entity, the first.
const placeOf = (entityName, appRoot) =>
    paths().find(path => appOf(path) === appRoot && placeAt(path).entityName === entityName) || null

// Whether requireChange lets the user change the record there, without an error left behind.
function mayChange(path, id) {
    ec.message.pushErrors()
    try {
        placeAt(path).requireChange(id, false)
        return !ec.message.hasError()
    } catch (error) {
        if (!error.moquiRefusal)
            ec.logger.warn(`Whether ${path} ${id} may be changed is not known, so it is shown to read: ${error.message}`)
        return false
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// What the box of a record's page shows: {path, record, readOnly}; null when the user sees no field of the record there, which
// reads nothing while none is defined. The page has checked that the user sees the record.
function shownAt(path, id) {
    if (!path || blank(id)) return null
    const {entityName} = placeAt(path)
    const here = Array.from(ec.entity.getCustomFields(entityName)).filter(
        ({ended, screens}) => !ended && (!screens.length || screens.includes(path))
    )
    if (!here.length) return null
    const record = find(entityName, {[keyOf(entityName)]: id})
        .useCache(false)
        .one()
    const fields = here.filter(
        ({typeFieldName, recordTypes}) => !typeFieldName || !recordTypes.length || recordTypes.includes(record?.[typeFieldName])
    )
    if (!record || !fields.length) return null
    return {path, record, readOnly: !fields.some(field => field.mayChange) || !mayChange(path, id)}
}

const shown = (entityName, appRoot, id) => shownAt(placeOf(entityName, appRoot), id)

// What the list of the app's records passes to its find (Mantle's CustomFieldFind.js) and has as the screen-path of its fields:
// {place, values, filtered, kept}, whether the find has one of them. An app with no place for them shows the shared fields.
function finds(entityName, appRoot) {
    const {asked: askedOf, forgetUntold} = ec.resource.script("component://mr-mantle/service/mantle/record/CustomFieldFind.js")
    forgetUntold(ec.entity.getCustomFields(entityName))
    // the context has the request's parameters, and those of a saved find in place of them
    const names = Array.from(ec.context.keySet()).filter(name => name.startsWith("customFields.") || name === "orderByField")
    const values = Object.fromEntries(names.map(name => [name, ec.context.get(name)]))
    const place = placeOf(entityName, appRoot) || appRoot + "/-"
    // kept: those of the find by their names, for a link of the list and what comes back to it
    const kept = Object.fromEntries(askedOf(names, name => values[name]).map(name => [name, String(values[name])]))
    return {place, values, filtered: Object.keys(kept).length > 0, kept}
}

// Saves what the box's form posted, for one who may change the record at the place the form was on: {back}, the parameters of
// the page. The app is the one the form was sent to, so a place of another app is none.
function store({appRoot, values}) {
    const path = String(values?.customFieldsScreen || "")
    const place = appOf(path) === appRoot ? placeAt(path) : null
    if (!place) denied("PLACE_UNAVAILABLE", "This page has no fields to save")
    const key = keyOf(place.entityName)
    const id = values[key]
    if (blank(id)) denied("RECORD_UNAVAILABLE", "The record is not named")
    place.requireChange(id, true, values)
    requireReach(place.entityName, one(place.entityName, {[key]: id}), values)
    // its refusals are of the fields by name, so they stay as they are
    ec.service
        .sync()
        .name("org.moqui.impl.CustomFieldServices.store#CustomFieldValues")
        .parameters({entityName: place.entityName, primaryKey: {[key]: id}, values, screenPath: path})
        .call()
    const record = one(place.entityName, {[key]: id})
    return {back: place.back ? place.back(record, values) : {[key]: id}}
}

// Gives a record that was just made the values that its form in the app posted, and the defaults of the rest; what the form requires is
// asked for. In the transaction that made it, so an error leaves no record. Who may make a record gives it its fields, a case for a
// colleague's too, so its own service has made the check: a caller passes no record that was there before.
function storeNew({appRoot, entityName, recordId, values}) {
    const path = placeOf(entityName, appRoot)
    const here = Array.from(ec.entity.getCustomFields(entityName, true)).some(
        ({ended, screens}) => !ended && (!screens.length || screens.includes(path))
    )
    if (!path || !here) return {}
    const primaryKey = {[keyOf(entityName)]: recordId}
    requireReach(entityName, null, values)
    ec.service
        .sync()
        .name("org.moqui.impl.CustomFieldServices.store#CustomFieldValues")
        .parameters({entityName, primaryKey, values, screenPath: path, isCreate: true})
        .call()
    return {}
}

// ===== the people a field names =====

const partyNotes = () => ec.resource.script("component://mr-mantle/service/mantle/party/PartyNotes.js")
const partyOf = (type, id) => (type === "CftUser" ? one("moqui.security.UserAccount", {userId: id})?.partyId : id)
// Whether the user may choose the user or party: one they read, as the page then shows its name
const reaches = (type, id) => {
    const partyId = partyOf(type, id)
    return !blank(partyId) && partyNotes().reads(partyId)
}
// Refuses a user or party that the user may not choose, in the words of one that is not there; what the record has now stays. The
// values are read as the framework reads them, however a field's name is written.
function requireReach(entityName, record, values) {
    const given = ec.resource.script("component://framework/service/org/moqui/impl/CustomFields.js").givenValues(values)
    for (const {key, type} of Array.from(ec.entity.getCustomFields(entityName))) {
        if (!["CftUser", "CftParty"].includes(type) || !given.has(key)) continue
        const id = String(given.get(key) ?? "").trim()
        if (!id || id === record?.customFields?.[key]) continue
        // a username, which the framework takes where no user has it as an ID
        const USER = "moqui.security.UserAccount"
        const userId = type === "CftUser" && (one(USER, {userId: id}) || one(USER, {username: id}))?.userId
        if (!reaches(type, userId || id))
            denied("RECORD_UNAVAILABLE", L(type === "CftUser" ? "There is no user ${id}" : "There is no party ${id}", {id}))
    }
}
// The users or parties that a field may name, as a drop-down's options (options-transition of auto-fields-custom)
function recordOptions({type, term}) {
    const words = String(term || "").trim()
    if (type === "CftUser") {
        const found = asked("ironstone.shared.ChatterServices.search#Users", {term: words, limit: 20}).userList || []
        return {
            optionList: Array.from(found)
                .filter(({value}) => reaches(type, value))
                .map(({value, label}) => ({value, label}))
        }
    }
    if (type !== "CftParty") return {optionList: []}
    const factory = ec.entity.conditionFactory
    const named = ["organizationName", "firstName", "lastName", "pseudoId"].map(name =>
        factory.makeCondition(name, "contains", words, false, true)
    )
    const query = ec.entity.find("mantle.party.PartyDetail").condition("disabled", "not-equals", "Y", true)
    if (words) query.condition(factory.makeCondition(named, "or"))
    const rows = Array.from(query.orderBy("^organizationName,^firstName,^lastName").limit(60).list())
    return {
        optionList: rows
            .filter(({partyId}) => reaches(type, partyId))
            .slice(0, 20)
            .map(row => ({value: row.partyId, label: ec.resource.expand("PartyNameTemplate", "", row.getMap())}))
    }
}

// ===== who defines the fields of an app =====

// The apps with a place: their title, and the permission that changes the app's settings; none for Projects, which knows its managers
// itself, and for Commons, whose tasks only a general administrator gives fields
const APPS = {
    Accounting: ["Accounting", "ACCOUNTING_ADMIN"],
    Commerce: ["Commerce", "COMMERCE_STORE_EDIT"],
    Commons: ["Commons", null],
    CustomerService: ["Customer Service", "SUPPORT_POLICY_EDIT"],
    Maintenance: ["Maintenance", "MAINTENANCE_SETTINGS_EDIT"],
    Manufacturing: ["Manufacturing", "PRODUCTION_POLICY_EDIT"],
    People: ["People", "PEOPLE_CONFIGURE"],
    Products: ["Products", "PRODUCT_CATALOG_ADMIN"],
    Projects: ["Projects", null],
    Sales: ["Sales", "SALES_CONFIGURE"]
}
const appAccess = () => ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")
const holds = permission => ec.resource.script("component://mr-mantle/service/mantle/Access.js").has(permission)
// Whether the user changes the app's settings, or every custom field: Settings shows them the tab
const managesProjects = () =>
    ec.resource.script("component://mr-boss/service/ironstone/projects/ProjectAccess.js").manager("Settings")
const changesSettings = app =>
    ec.user.hasPermission("CUSTOM_FIELD_ADMIN") ||
    (app === "Projects" ? managesProjects() : !!APPS[app][1] && holds(APPS[app][1]))
// What get#ManagedScreens answers for every app of BOSS at once, whichever app asks: the places the user may define fields for,
// all of them for a general administrator, each one they can open, and the groups that Admin has for those apps.
function managedScreens() {
    const all = ec.user.hasPermission("CUSTOM_FIELD_ADMIN")
    const apps = Object.keys(APPS).filter(
        app => all || (changesSettings(app) && appAccess().mayOpen(app + "/Settings/CustomFields"))
    )
    const places = paths().filter(
        path => apps.includes(appOf(path)) && placeAt(path).isOffered !== false && appAccess().mayOpen(path)
    )
    const bundles = apps.length
        ? Array.from(
              find("moqui.security.CapabilityBundle")
                  .condition(
                      "appName",
                      "in",
                      apps.map(app => APPS[app][0])
                  )
                  .list()
          )
        : []
    const groupIds = bundles.filter(({disabled}) => disabled !== "Y").map(({userGroupId}) => userGroupId)
    const groups = groupIds.length
        ? Array.from(find("moqui.security.UserGroup").condition("userGroupId", "in", groupIds).list())
        : []
    const labelOf = path =>
        L("${records} in ${app}", {records: L(placeAt(path).records), app: L(APPS[appOf(path)]?.[0] || appOf(path))})
    return {
        screenList: places.map(path => ({screenPath: path, label: labelOf(path), entityNames: [placeAt(path).entityName]})),
        screenLabels: Object.fromEntries(paths().map(path => [path, labelOf(path)])),
        groupList: groups.map(({userGroupId, description}) => ({userGroupId, label: L(description || userGroupId)})),
        recordLabels: Object.fromEntries(Object.entries(RECORD_LABELS).map(([entityName, label]) => [entityName, L(label)]))
    }
}

const operations = {store, storeNew, recordOptions, managedScreens}
;({
    paths,
    placeAt,
    appOf,
    placeOf,
    shownAt,
    shown,
    finds,
    changesSettings,
    requireReach,
    execute: (op, parameters) => operations[op](parameters)
})
