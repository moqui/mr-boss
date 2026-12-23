// The door or gate code of an address in the forms that change one: a contact's, a facility's and an organization's (the shop's is
// mr-pass). Who may change the address sets, replaces and removes the code and never sees it, only that there is one (in the pages
// of a contact and an organization: Contacts, AdminOrganizations). Which change of the address removes it is mr-mantle's
// RestrictedNumbers; that the one who ships sees it is WarehouseShipping's.
// Run: ./moq test mr-boss --spec DoorCodes
const PERSON = "DOOR_CODE_PERSON",
    YARD = "DOOR_CODE_YARD"
const PLACE = {address1: "1 Gate Rd", city: "Orem", postalCode: "84057", stateProvinceGeoId: "USA_UT", countryGeoId: "USA"}
function sys(run) {
    const disabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!disabled) ec.artifactExecution.enableAuthz()
    }
}
const current = (entity, by) =>
    sys(() =>
        ec.entity
            .find(entity)
            .condition(by)
            .condition("contactMechPurposeId", "PostalPrimary")
            .conditionDate("fromDate", "thruDate", null)
            .one()
    )
const codeOf = contactMechId =>
    sys(() => ec.entity.find("mantle.party.contact.PostalAddress").condition({contactMechId}).one().accessCode)
// what a person sends from the form, step by step: a code, nothing, another code, the box that removes it
function edited(app, path, base, link) {
    return [{accessCode: "GATE-1"}, {accessCode: ""}, {accessCode: "GATE-2"}, {clearAccessCode: "Y"}].map(fields => {
        const sent = {...base(), ...PLACE, ...fields}
        if (sent.facilityId && sent.clearAccessCode) sent.clearAccessCode = "true"
        const out = ec.screen
            .makeTest()
            .rootScreen("component://mr-boss/screen/" + app + ".xml")
            .render(path, sent, "post")
        const errors = Array.from(out.errorMessages || []).join(" | ")
        ec.message.clearErrors()
        return errors || codeOf(link().contactMechId)
    })
}

feature("the forms of a contact, a facility and an organization set, keep, replace and remove the door code unseen", {
    when() {
        login("john.doe")
        sys(() => {
            call("create#mantle.party.Party", {partyId: PERSON, partyTypeEnumId: "PtyPerson"})
            call("create#mantle.party.Person", {partyId: PERSON, firstName: "Dora", lastName: "Gate"})
            call("mantle.party.ContactServices.create#PostalAddress", {
                partyId: PERSON,
                contactMechPurposeId: "PostalPrimary",
                ...PLACE
            })
            call("mantle.facility.FacilityServices.create#Facility", {
                facilityId: YARD,
                facilityName: "Door code yard",
                facilityTypeEnumId: "FcTpWarehouse",
                ownerPartyId: "ORG_ZIZI_RETAIL",
                ...PLACE
            })
        })
        const person = () => current("mantle.party.contact.PartyContactMech", {partyId: PERSON})
        const yard = () => current("mantle.facility.FacilityContactMech", {facilityId: YARD})
        // as Warehouse's and Maintenance's pages of the facility are told it
        const yardSet = app => {
            const {contact} = call("ironstone." + app + ".FacilityServices.get#FacilityDetail", {facilityId: YARD})
            return [contact.accessCodeIsSet, JSON.stringify(contact).includes("GATE-")]
        }
        const company = () => current("mantle.party.contact.PartyContactMech", {partyId: "ORG_ZIZI_RETAIL"})
        return {
            contact: edited(
                "Commons",
                "Contacts/ContactDetail/contactInfoStore",
                () => ({
                    partyId: PERSON,
                    kind: "postal",
                    contactMechId: person().contactMechId,
                    partyContactMechId: person().partyContactMechId,
                    contactMechPurposeId: "PostalPrimary"
                }),
                person
            ),
            facility: edited(
                "Warehouse",
                "Locations/FacilityDetail/updateFacility",
                () => ({facilityId: YARD, facilityName: "Door code yard", ownerPartyId: "ORG_ZIZI_RETAIL"}),
                yard
            ),
            told: [
                yardSet("warehouse"),
                sys(() => call("mantle.facility.FacilityServices.update#Facility", {facilityId: YARD, accessCode: "GATE-3"})) &&
                    yardSet("warehouse"),
                yardSet("maintenance")
            ],
            organization: edited(
                "Admin",
                "Settings/OrganizationDetail/storeContacts",
                () => ({organizationPartyId: "ORG_ZIZI_RETAIL"}),
                company
            )
        }
    },
    then({contact, facility, told, organization}) {
        told ==
            [
                [false, false],
                [true, false],
                [true, false]
            ]
        contact == ["GATE-1", "GATE-1", "GATE-2", null]
        facility == ["GATE-1", "GATE-1", "GATE-2", null]
        organization == ["GATE-1", "GATE-1", "GATE-2", null]
    }
})
