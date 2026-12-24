// What the specs of custom fields on BOSS's screens share (RecordFields, RecordFieldLists).
const {asUser, system} = ec.resource.script("component://mr-boss/test/CustomerService/CustomerServiceSpecLib.js")
const PARTY = "mantle.party.Party"
const INVOICE = "mantle.account.invoice.Invoice"
const PRODUCT = "mantle.product.Product"
const REQUEST = "mantle.request.Request"
const EMPLOYMENT = "mantle.humanres.employment.Employment"
const ORDER = "mantle.order.OrderHeader"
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

// Defines fields and ends them all when the spec is over, as an ended one is on no page of the specs after it
const ids = []
const ended = () => {
    for (const customFieldId of ids) system(() => call("org.moqui.impl.CustomFieldServices.end#CustomField", {customFieldId}))
}
;({PARTY, ORDER, INVOICE, PRODUCT, REQUEST, EMPLOYMENT, FIELD, asUser, system, define, stored, post, ids, ended})
