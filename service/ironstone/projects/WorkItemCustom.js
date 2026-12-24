/* The custom fields of a work item in BOSS's apps: on its page, in its forms, in Projects' list and in a change of many items. Their
 * place is the item's page in each app (RecordFields.js), Projects' for its New form, its list and its imports. They are saved with
 * the item's own fields by update#WorkItem and create#WorkItem, so that the rules of the item's flow are asked of all in one save;
 * there a field is custom:key (Mantle's WorkFieldRules.js) and in a form customFields.key. What a user is told of is WorkCustomFields.js',
 * which has nothing for a client contact; what a value may be is the framework's. CC0 plus patent grant. */
const {blank} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const customs = ec.resource.script("component://mr-mantle/service/mantle/work/WorkCustomFields.js")
const itemRules = ec.resource.script("component://mr-mantle/service/mantle/work/WorkFieldRules.js")
const records = () => ec.resource.script("component://mr-boss/service/ironstone/shared/RecordFields.js")
const {PREFIX} = customs
const {CUSTOM} = itemRules
const WORK = "mantle.work.effort.WorkEffort"
const PROJECTS = "Projects/WorkItems/WorkItemDetail"
const placeIn = appRoot => records().placeOf(WORK, appRoot) || appRoot + "/-"
const nameOf = ruled => PREFIX + ruled.slice(CUSTOM.length)
const isRuled = field => field.startsWith(CUSTOM)
// The fields that a place has for the user, ended ones left out.
const fieldsAt = place =>
    customs.told().filter(({ended, screens}) => !ended && (!screens.length || Array.from(screens).includes(place)))
const mayFill = (field, item) => field.mayChange && customs.isOfType(field, item)

// ===== the forms =====

// What a form posts of them, for the custom of update#WorkItem and create#WorkItem.
const posted = parameters => Object.fromEntries(Object.entries(parameters).filter(([name]) => name.startsWith("customFields")))
/* What the rules of the item's flow make of the fields in a form, {required, readOnly} as comma lists of names, and why the read only
 * ones are: item is its row, or what a new one has. One of needed (custom:key), which a move is to fill, is not read only. */
function marksOf(item, place, needed = []) {
    const here = new Set(fieldsAt(place).map(field => CUSTOM + field.key))
    const ruled = Object.entries(here.size ? itemRules.rulesAt(item) : {}).filter(
        ([field]) => here.has(field) && !needed.includes(field)
    )
    const of = rule => ruled.filter(([, found]) => found === rule).map(([field]) => field)
    const readOnly = item.workEffortId ? of(itemRules.READ_ONLY) : []
    return {
        required: of(itemRules.REQUIRED).map(nameOf).join(","),
        readOnly: readOnly.map(nameOf).join(","),
        reasons: readOnly.map(field => itemRules.readOnlyText(field, item.statusId))
    }
}
// Whether the item's Edit form at the place has the field custom:key for the user.
const isOnForm = (ruled, item, place) => fieldsAt(place).some(field => CUSTOM + field.key === ruled && mayFill(field, item))
// The labels of those that the New form of Projects asks for, itself or by a rule (ruled, custom:key), and that have no first value: for a
// quick way to add an item.
const askedOfNew = (purposeEnumId, ruled = []) =>
    fieldsAt(PROJECTS)
        .filter(field => (field.required || ruled.includes(CUSTOM + field.key)) && field.defaultValue == null && mayFill(field, {purposeEnumId}))
        .map(customs.labelOf)

// ===== a save =====

const valueService = parameters =>
    ec.service
        .sync()
        .name("org.moqui.impl.CustomFieldServices.store#CustomFieldValues")
        .parameters({entityName: WORK, ...parameters})
        .call() || {}
const NOTHING = {changes: {}, values: {}, saved: []}
// The values as the framework takes them: with the type that the item is given, one for another type is left out.
const withType = (custom, purposeEnumId) => ({...custom, purposeEnumId})
/* What custom (posted) would change of an item, checked as a store checks it: {changes, saved} by custom:key as the rules take them,
 * and values by key; null, with the errors, when one is refused. item is its row and typeId the type that it is given with the save. */
function checked(item, custom, typeId) {
    if (!custom || !Object.keys(custom).length) return NOTHING
    const given = ec.resource.script("component://framework/service/org/moqui/impl/CustomFields.js").givenValues(custom)
    const told = new Set(customs.told().map(({key}) => key))
    // a client contact is told of none
    const unknown = Array.from(given.keys()).filter(key => !told.has(key))
    if (!told.size && unknown.length) {
        ec.message.addError(ec.resource.expand("There is no custom field ${key} that you may change", "", {key: unknown[0]}))
        return null
    }
    const purposeEnumId = typeId || item.purposeEnumId
    records().requireReach(WORK, item, custom)
    const {changedValues} = valueService({
        primaryKey: {workEffortId: item.workEffortId},
        values: withType(custom, purposeEnumId),
        checkOnly: true,
        recordValues: {purposeEnumId}
    })
    if (ec.message.hasError()) return null
    const values = {...changedValues}
    const ofRules = keys => keys.map(key => CUSTOM + key)
    // a form gives back those it shows; one of another type is not asked for
    const shown = Array.from(given.keys()).filter(key =>
        customs.told().some(field => field.key === key && customs.isOfType(field, {purposeEnumId}))
    )
    return {
        changes: Object.fromEntries(Object.entries(values).map(([key, value]) => [CUSTOM + key, value])),
        values,
        saved: ofRules(shown)
    }
}
/* Stores what checked found, after the item's type: the names of the fields that changed, null with an error. */
function store(workEffortId, custom, {values}, purposeEnumId) {
    if (!Object.keys(values).length) return []
    const {changedNames} = valueService({primaryKey: {workEffortId}, values: withType(custom, purposeEnumId)})
    return ec.message.hasError() ? null : Array.from(changedNames || [])
}
/* What a new item has of them, by custom:key for the rules: custom as its form posts it, null for one made without a form, which gets
 * the defaults and is asked for nothing else. */
function ofNew(custom, purposeEnumId) {
    const given = ec.resource.script("component://framework/service/org/moqui/impl/CustomFields.js").givenValues(custom || {})
    return itemRules.customChanges(Object.fromEntries(given), purposeEnumId)
}
// Gives an item that was just made what its New form posted: a field that the form requires is asked for.
function storeNew(workEffortId, custom, purposeEnumId) {
    records().requireReach(WORK, null, custom)
    valueService({primaryKey: {workEffortId}, values: withType(custom, purposeEnumId), screenPath: PROJECTS, isCreate: true})
}

// ===== what is shown =====

/* The facts of the item's page (WorkItemPage.js) for its fields there: one with no value is there for a page that shows all. */
function facts(item, {place, mayEdit, mayShowAll}) {
    const here = fieldsAt(place).filter(field => customs.isOfType(field, item))
    if (!here.length) return []
    const {readOnly} = mayEdit ? marksOf(item, place) : {}
    const locked = new Set(String(readOnly || "").split(","))
    return here
        .map(field => {
            const value = item.customFields?.[field.key]
            const text = customs.textOf(field, value)
            const isLocked = locked.has(field.name)
            return {
                field: field.name,
                label: customs.labelOf(field),
                text: text || "–",
                empty: !text,
                readOnly: isLocked ? itemRules.readOnlyText(CUSTOM + field.key, item.statusId) : null,
                url: field.type === "CftLink" && text ? text : null,
                // the Edit form opens at it
                focus: true,
                widget: mayEdit && field.mayChange && !isLocked ? "form" : null
            }
        })
        .filter(({empty}) => !empty || mayShowAll)
}

// ===== a change of many items =====

/* The fields that the bulk Edit offers: {options} those it can clear, {key, text}. A field for some types only is there when the list
 * is of one such type. */
const clearOptions = purposeEnumId =>
    fieldsAt(PROJECTS)
        .filter(field => mayFill(field, {purposeEnumId}) && !field.required)
        .map(field => ({key: field.name, text: customs.labelOf(field)}))
/* What the bulk Edit posts of them: a field left empty stays as it is on each item, and one of clear (a list of names) is emptied. */
function postedOfMany(parameters, clear) {
    const given = ec.resource
        .script("component://framework/service/org/moqui/impl/CustomFields.js")
        .givenValues(posted(parameters))
    const set = Array.from(given).filter(([, value]) => !blank(value) && value.length !== 0)
    return Object.fromEntries([...clear.map(name => [name, ""]), ...set.map(([key, value]) => [PREFIX + key, value])])
}

;({
    PROJECTS,
    tells: customs.tells,
    toldValues: customs.toldValues,
    placeIn,
    isRuled,
    nameOf,
    posted,
    marksOf,
    isOnForm,
    askedOfNew,
    checked,
    store,
    ofNew,
    storeNew,
    facts,
    clearOptions,
    postedOfMany,
    NOTHING
})
