// Commons' fill-source provider (ironstone.commons.ContactServices get#FillSource, declared in screen/Commons.xml; the
// desktop's "Fill from a contact", plans/Autofill-Tools.md §3.8 in mr-moqui), through the framework's
// org.moqui.ui.ShellServices get#FillRecords as the REST route calls it: john.doe's own details first, with his party's
// primary email; his personal contact Mary Doe found by name and answered by id with her current address in its parts.
// Joe Developer's personal contact Sam Secret is never john.doe's (impl R7): neither found nor answered by id; and Mary
// is not Joe Developer's. The demo is data/demo/18Commons.xml.
// Run: ./moq test mr-boss --spec FillSource
const MARY = "BOSS_DEMO_PC_MARY",
    SAM = "BOSS_DEMO_PC_SAM"

function records(parameters) {
    const out =
        ec.service.sync().name("org.moqui.ui.ShellServices.get#FillRecords").parameters(parameters).disableAuthz().call() || {}
    const error = ec.message.hasError() ? ec.message.getErrorsString() : ""
    ec.message.clearErrors()
    return {list: Array.from(out.recordList || []), failed: Array.from(out.failedParts || []), error}
}
const fromCommons = (list, partyId) => list.find(record => record.partyId == partyId && record.sourceId == "commons.contacts")

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanup() {
        login("john.doe")
    }
})

feature("the user's own details come first; a personal contact is found by name and filled by id with the address in its parts", {
    when() {
        login("john.doe")
        const partyId = ec.user.userAccount.partyId
        const found = records({text: "Mary Doe"})
        const one = records({partyId: MARY})
        const own = records({ownOnly: true})
        return {partyId, found, one, own}
    },
    then({partyId, found, one, own}) {
        found.error == ""
        found.failed.length == 0
        found.list[0].isSelf == true
        found.list[0].partyId == partyId
        fromCommons(found.list, MARY)?.email == "mary.doe@example.com"
        one.list.length == 1
        one.list[0].fullName == "Mary Doe"
        one.list[0].address1 == "12 Elm Street"
        one.list[0].city == "Springfield"
        one.list[0].region == "IL"
        one.list[0].postalCode == "62701"
        one.list[0].countryCode == "US"
        // her mobile, the only phone she has (Contacts.spec changes its number on the same database)
        /^\+1 \d/.test(one.list[0].phone || "")
        own.list.length == 1
        own.list[0].isSelf == true
        own.list[0].sourceId == "commons.contacts"
    }
})

feature("another user's personal contact is neither found nor answered by id, and the owner's is not the other's", {
    when() {
        login("john.doe")
        const search = records({text: "Sam Secret"})
        const byId = records({partyId: SAM})
        login("joe.developer")
        const joeSam = records({partyId: SAM})
        const joeMary = records({partyId: MARY})
        return {search, byId, joeSam, joeMary}
    },
    then({search, byId, joeSam, joeMary}) {
        search.error == ""
        !search.list.some(record => record.partyId == SAM)
        byId.list.length == 0
        // the same request answers its owner: the refusal is the contact's, not the request's
        joeSam.list.length == 1
        joeSam.list[0].fullName == "Sam Secret"
        joeMary.list.length == 0
    }
})
