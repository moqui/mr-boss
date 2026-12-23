/* This software is in the public domain under CC0 1.0 Universal plus a Grant of Patent License. */
// Who a ringing number is, for an app's call-context provider (org.moqui.comms.ProviderInterfaces.call#Context): the parties with a
// current phone number like it (its last seven digits in the stored number, checked against the whole number when it has a
// country code), as every app's call context reads them (Purchasing, Sales, Marketing, Maintenance, Commerce, and Accounting, People,
// Projects and Warehouse through CallContexts.js; Big-Reviews1 6.11, D-10), under the caller's entity filters; and the
// organizations those parties are a current contact, employee, agent or representative of. A caller id can be faked: a provider
// answers only records the user may read anyway, through the app's own find. An employee's private number names them only to
// themselves and HR (Mantle's PersonPrivacy.js).
const {shownContacts} = ec.resource.script("component://mr-mantle/service/mantle/party/PersonPrivacy.js")
const callerRelationships = ["PrtContact", "PrtEmployee", "PrtAgent", "PrtRepresentative"]

function partiesOfNumber(number) {
    const wanted = String(number || "").replace(/[^0-9+]/g, "")
    const digits = wanted.replace(/\D/g, "")
    if (digits.length < 7) return []
    const factory = ec.entity.conditionFactory
    const last7 = digits.slice(-7)
    const written = [last7, ...["-", " ", "."].map(separator => last7.slice(0, 3) + separator + last7.slice(3))]
    const partyIds = new Set()
    for (const row of shownContacts(
        ec.entity
            .find("mantle.party.contact.PartyContactMechTelecomNumber")
            .condition(
                factory.makeCondition(
                    written.map(form => factory.makeCondition("contactNumber", "like", "%" + form + "%")),
                    "or"
                )
            )
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .limit(60)
            .list()
    )) {
        const local = String(row.areaCode || "") + String(row.contactNumber || "")
        const countryCode = String(row.countryCode || "").replace(/\D/g, "")
        const e164 = countryCode ? "+" + countryCode + local.replace(/\D/g, "") : null
        if (!e164 || e164 === wanted || e164.replace(/\D/g, "").endsWith(digits.slice(-10))) partyIds.add(row.partyId)
    }
    return Array.from(partyIds)
}

// The parties of the number and the organizations they speak for, the parties first, at most limit (20).
function callerParties(number, limit = 20) {
    const partyIds = partiesOfNumber(number)
    if (!partyIds.length) return []
    const found = new Set(partyIds)
    for (const row of Array.from(
        ec.entity
            .find("mantle.party.PartyRelationship")
            .condition("fromPartyId", "in", partyIds)
            .condition("relationshipTypeEnumId", "in", callerRelationships)
            .conditionDate("fromDate", "thruDate", ec.user.nowTimestamp)
            .limit(60)
            .list()
    ))
        found.add(row.toPartyId)
    return Array.from(found).slice(0, limit)
}

;({partiesOfNumber, callerParties})
