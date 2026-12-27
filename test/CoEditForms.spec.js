// The forms of BOSS that several people fill in together say whose record they are of, and can: the entity is watched, its key is
// known, and the page names a record. Read from the screens; none is rendered. Run: ./moq test mr-boss --spec CoEditForms
const forms = ec.resource.script("component://mr-mantle/test/CoEditForms.js")

feature("a form filled in together is of a watched record whose key and page are known", {
    when() {
        return forms.checkAll("mr-boss")
    },
    then({count, left, faults}) {
        count > 20
        faults.join("\n") == ""
        // the choices of these are the user's own calendars and projects, so another's choice is none of theirs
        ["EventDetails.calendarId", "RequestHeader.rootWorkEffortId", "ClaimHeader.workEffortId", "WorkHeaderEdit.projectWorkEffortId"]
            .filter(field => !left.includes(field)).join() == ""
    }
})

feature("a form that nobody could share is found", {
    when() {
        const at = "component://mr-boss/screen/NoSuch/Page.xml"
        const about = '<context record-entity="mantle.request.Request" record-id="${requestId}"/>'
        const faults = (entity, fields, more = about) => forms.check(at, MNode.parseText(null, "<screen>" + more + '<widgets><form-single name="Made" co-edit="'
            + entity + '">' + fields + "</form-single></widgets></screen>")).faults.map(fault => fault.replace(at + " Made: ", ""))
        const key = '<field name="requestId"/>'
        return {
            sound: faults("mantle.request.Request", key),
            byParameter: faults("mantle.request.Request", "", about + '<parameter name="requestId"/>'),
            none: faults("mantle.request.NoSuch", key),
            cached: faults("mantle.product.store.ProductStore", '<field name="productStoreId"/>'),
            keyless: faults("mantle.request.Request", '<field name="description"/>'),
            otherKey: faults("mantle.request.Request", '<field name="requestId" from="parentRequestId"/>'),
            pageless: faults("mantle.request.Request", key, ""),
            hidden: faults("mantle.request.Request", key, about.replace("/>", ' viewers="false"/>'))
        }
    },
    then({sound, byParameter, none, cached, keyless, otherKey, pageless, hidden}) {
        sound.length == 0 && byParameter.length == 0
        none.join() == "there is no entity mantle.request.NoSuch"
        cached.length == 1 && cached[0].includes("is not watched")
        keyless.length == 1 && keyless[0].includes("requestId")
        otherKey.length == 1 && otherKey[0].includes("requestId")
        pageless.length == 1 && pageless[0].includes("names no record")
        // who has a job offer open is shown to nobody, so a form of its page is not offered either
        hidden.length == 1 && hidden[0].includes("names no record")
    }
})
