// Organizations in Admin (impl-admin P7; design-admin §7 Organizations and OrganizationDetail): OrganizationDetail's one qvt render
// as Biziwork Retail's configuration administrator (its profile and child organization, contacts, members counted for a user who
// is not an identity operator, registered defaults and its Constitution's source), and the organization scope of the screens and
// the palette: the configuration administrator lists and finds Retail, never Biziwork Services, whose detail is not available;
// the administrative reader, without ADMIN_SETTINGS_VIEW, opens neither; a contact change is checked against the organization first
// (Retail's child organization changed, Services' refused). Mantle's rules (parents, defaults, scope) are Mantle's
// InternalOrganizations spec.
// Run: ./moq test mr-boss --spec AdminOrganizations
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {ids, users, asUser, system, invoke, page} = lib
// Retail's child organization (the returns center), in the configuration administrator's scope through its parent
const childId = "BOSS_WH_RETURNS"
const emailOf = partyId =>
    lib.system(
        () =>
            invoke("mantle.party.ContactServices.get#PartyContactInfo", {partyId, emailContactMechPurposeId: "EmailPrimary"})
                .emailAddress || ""
    )
const palette = text =>
    Array.from(invoke("ironstone.admin.ContextServices.search#Records", {text, limit: 10}).rows || []).map(row => row.recordId)

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature(
    "OrganizationDetail shows Retail's profile, contacts, members, defaults and Constitution to its configuration administrator",
    {
        when() {
            // a primary address for the Contacts box's View map (design-crosscut §3.32), removed afterwards
            const contactMechId = system(
                () =>
                    invoke("mantle.party.ContactServices.create#PostalAddress", {
                        partyId: ids.organizationId,
                        contactMechPurposeId: "PostalPrimary",
                        address1: "1 Office Way",
                        city: "Provo",
                        postalCode: "84601",
                        countryGeoId: "USA",
                        accessCode: "OFFICE-7"
                    }).contactMechId
            )
            try {
                return asUser(users.configure, () =>
                    page("Settings/OrganizationDetail", {organizationPartyId: ids.organizationId})
                )
            } finally {
                system(() => {
                    for (const entity of [
                        "mantle.party.contact.PartyContactMech",
                        "mantle.party.contact.PostalAddress",
                        "mantle.party.contact.ContactMech"
                    ])
                        ec.entity.find(entity).condition("contactMechId", contactMechId).deleteAll()
                })
            }
        },
        then({status, output, errors}) {
            status == 200
            errors.length == 0
            output.includes("Biziwork Retail") && output.includes("Biziwork Returns Center")
            output.includes("Contacts") && output.includes("Edit contacts")
            // View map of the primary address (design-crosscut §3.32)
            output.includes("1 Office Way") && output.includes("View map")
            // a door code is on file, never which
            output.includes("(one is on file)") && output.includes("Remove the door or gate code") && !output.includes("OFFICE-7")
            // members are counted, not named, for a user who is not an identity operator
            output.includes("current member(s)") && !output.includes("Add member")
            output.includes("Default Invoice Product Store ID") && output.includes("Where it is used")
            output.includes("Constitution") && output.includes("Setup")
        }
    }
)

feature("the configuration administrator's organizations are Retail's, never Services'; the reader opens none", {
    when() {
        return {
            list: asUser(users.configure, () => page("Settings/Organizations", {}, "html")),
            other: asUser(users.configure, () =>
                page("Settings/OrganizationDetail", {organizationPartyId: ids.otherOrganizationId}, "html")
            ),
            found: asUser(users.configure, () => palette("Biziwork")),
            reader: asUser(users.reader, () => page("Settings/Organizations", {}, "html")),
            readerFound: asUser(users.reader, () => palette("Biziwork")),
            contacts: asUser(users.configure, () =>
                page(
                    "Settings/OrganizationDetail/storeContacts",
                    {organizationPartyId: childId, emailAddress: "returns.p7@example.com"},
                    "html"
                )
            ),
            otherContacts: asUser(users.configure, () =>
                page(
                    "Settings/OrganizationDetail/storeContacts",
                    {organizationPartyId: ids.otherOrganizationId, emailAddress: "services.p7@example.com"},
                    "html"
                )
            )
        }
    },
    then({list, other, found, reader, readerFound, contacts, otherContacts}) {
        list.errors.length == 0 && list.output.includes("Biziwork Retail") && !list.output.includes("Biziwork Services")
        other.output.includes("Organization not available") && !other.output.includes("Edit contacts")
        found.includes(ids.organizationId) && !found.includes(ids.otherOrganizationId)
        reader.status != 200 || reader.errors.length > 0
        !readerFound.includes(ids.organizationId)
        contacts.errors.length == 0 && emailOf(childId) == "returns.p7@example.com"
        otherContacts.errors.join(" ").includes("RECORD_UNAVAILABLE") &&
            emailOf(ids.otherOrganizationId) != "services.p7@example.com"
    }
})
