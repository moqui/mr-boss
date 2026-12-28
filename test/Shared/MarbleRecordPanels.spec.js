// BOSS's record panels on Marble's record screens (mr-marble plan/MR-Upgrade.md D4; screen-extend/mr-marble/,
// template/marble/RecordPanels.js, data/BossSetupData17MarbleRecordPanels.xml): a Marble Sell user who is a BOSS user is
// offered Chatter and RecordFiles (the one qvt render of Edit Customer, which no other spec renders in qvt), served under
// Marble's root, and reads the panel of their organization's order
// and nothing of another organization's; a MarbleErpFull user with no BOSS group, whom Marble's root grant would let in, is
// not offered them and a direct request for them is refused with a plain word, never an error of the panel's services.
// Skipped where mr-marble is not installed. Run: ./moq test mr-boss --spec MarbleRecordPanels
const webroot = "component://webroot/screen/webroot.xml"
const BOSSY = "SPEC_MRP_BOSSY"
const FULL = "SPEC_MRP_FULL"
const ORG = "SPEC_MRP_ORG"
const OTHER = "SPEC_MRP_OTHER"
const marble = () => !!ec.resource.getLocationReference("component://mr-marble/screen/marble.xml")?.exists

function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
const make = (entity, values) =>
    sys(() =>
        ec.service
            .sync()
            .name("create#" + entity)
            .parameters(values)
            .call()
    )
function as(userId, run) {
    login(userId.toLowerCase())
    const wasDisabled = ec.artifactExecution.authzDisabled()
    ec.artifactExecution.enableAuthz()
    try {
        return run()
    } finally {
        ec.message.clearErrors()
        if (wasDisabled) ec.artifactExecution.disableAuthz()
        login("john.doe")
    }
}
function request(path, parameters, mode) {
    let test = ec.screen.makeTest().rootScreen(webroot)
    if (mode) test = test.renderMode(mode)
    const str = test.render(path, parameters, null)
    const output = String(str.output || "")
    let json = null
    try {
        json = JSON.parse(output)
    } catch (err) {
        json = null
    }
    const errors = Array.from(str.errorMessages || []).join(" | ")
    ec.message.clearErrors()
    return {status: str.status, errors, output, json}
}
const order = orderId => ({recordEntity: "mantle.order.OrderHeader", recordId: orderId})
const offered = () => ec.resource.script("component://mr-boss/template/marble/RecordPanels.js").offered(false, "qvt")

spec({
    setupSpec() {
        login("john.doe")
        if (!marble() || sys(() => ec.entity.find("moqui.security.UserAccount").condition("userId", BOSSY).one())) return
        for (const [userId, groups] of [
            [BOSSY, ["MarbleErpSell", "BOSS_USERS"]],
            [FULL, ["MarbleErpFull"]]
        ]) {
            make("mantle.party.Party", {partyId: userId, partyTypeEnumId: "PtyPerson"})
            make("mantle.party.Person", {partyId: userId, firstName: "Spec", lastName: userId})
            make("moqui.security.UserAccount", {
                userId,
                username: userId.toLowerCase(),
                partyId: userId,
                currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394",
                passwordHashType: "SHA"
            })
            for (const userGroupId of groups) make("moqui.security.UserGroupMember", {userGroupId, userId, fromDate: 0})
        }
        for (const org of [ORG, OTHER]) {
            make("mantle.party.Party", {partyId: org, partyTypeEnumId: "PtyOrganization"})
            make("mantle.party.Organization", {partyId: org, organizationName: "Spec " + org})
            make("mantle.party.PartyRole", {partyId: org, roleTypeId: "OrgInternal"})
            make("mantle.order.OrderHeader", {
                orderId: org + "_SO",
                orderName: "Spec order",
                statusId: "OrderPlaced",
                entryDate: ec.user.nowTimestamp,
                currencyUomId: "USD"
            })
            make("mantle.order.OrderPart", {
                orderId: org + "_SO",
                orderPartSeqId: "01",
                vendorPartyId: org,
                customerPartyId: FULL,
                statusId: "OrderPlaced"
            })
        }
        // a customer of the organization, whose Edit Customer the Sell user opens
        make("mantle.party.Party", {partyId: "SPEC_MRP_CUST", partyTypeEnumId: "PtyOrganization", ownerPartyId: ORG})
        make("mantle.party.Organization", {partyId: "SPEC_MRP_CUST", organizationName: "Spec customer"})
        make("mantle.party.PartyRole", {partyId: "SPEC_MRP_CUST", roleTypeId: "Customer"})
        for (const fromPartyId of [BOSSY, FULL])
            make("mantle.party.PartyRelationship", {
                relationshipTypeEnumId: "PrtAgent",
                fromPartyId,
                toPartyId: ORG,
                toRoleTypeId: "OrgInternal",
                fromDate: 0
            })
    },
    cleanup() {
        login("john.doe")
    }
})

feature(
    "a Marble user who is a BOSS user gets the panels of their organization's order and nothing of another's; a Marble user alone is refused them plainly",
    {
        when() {
            if (!marble()) return {skipped: true}
            return {
                skipped: false,
                bossy: as(BOSSY, () => ({
                    offered: offered(),
                    detail: request(
                        "apps/marble/Customer/EditCustomer",
                        {partyId: "SPEC_MRP_CUST", lastStandalone: "true"},
                        "qvt"
                    ),
                    // a policy of a mounted screen (ScreenMount.js) is a root's, never a request's
                    own: request("apps/marble/Chatter/chatterData", {...order(ORG + "_SO"), mountPolicy: {hide: ["recordMail"]}}),
                    other: request("apps/marble/Chatter/chatterData", order(OTHER + "_SO")),
                    files: request("apps/marble/RecordFiles/filesData", order(ORG + "_SO"))
                })),
                full: as(FULL, () => ({
                    offered: offered(),
                    panel: request("apps/marble/Chatter/chatterData", order(ORG + "_SO"))
                }))
            }
        },
        then({skipped, bossy, full}) {
            skipped || bossy.offered == true
            skipped || bossy.detail.errors == ""
            skipped || /<m-chatter[^>]*id="BossRecordChatter"[^>]*record-id="SPEC_MRP_CUST"/.test(bossy.detail.output)
            skipped || bossy.detail.output.includes('id="BossRecordFiles"')
            // Marble's own Notes box is where a party's notes are written: the chatter offers no Log note
            skipped || /<m-chatter[^>]*hide="log"/.test(bossy.detail.output)
            skipped || bossy.own.json?.visible == true
            skipped || /Compose$/.test(bossy.own.json?.composePage) == true
            skipped || bossy.other.json?.visible == false
            skipped || bossy.files.errors == ""
            skipped || bossy.files.json?.visible == true
            skipped || full.offered == false
            skipped || full.panel.errors.includes("Notes and files are kept in Commons")
            skipped || full.panel.json?.visible == null
        }
    }
)

// each extend's anchor is an element of its Marble screen by that name or id: a widgets-extend that finds none adds nothing
// and says nothing, so a renamed anchor fails here (the files read as text; nothing renders)
const EXTENDED = [
    "Order/OrderDetail",
    "Accounting/Invoice/EditInvoice",
    "Accounting/Payment/EditPayment",
    "Shipment/ShipmentDetail",
    "Return/EditReturn",
    "Party/EditParty",
    "Customer/EditCustomer",
    "Supplier/EditSupplier",
    "Catalog/Product/EditProduct",
    "Project/EditProject",
    "Task/TaskSummary"
]
feature("each of the eleven extends names an anchor its Marble record screen has, and adds the panels' section", {
    when() {
        if (!marble()) return {skipped: true, problems: []}
        const text = location => String(ec.resource.getLocationReference(location)?.getText() || "")
        const problems = []
        for (const path of EXTENDED) {
            const extend = text("component://mr-boss/screen-extend/mr-marble/screen/SimpleScreens/" + path + ".xml")
            const anchor = (extend.match(/<widgets-extend name="([^"]+)"/) || [])[1]
            const screen = text("component://mr-marble/screen/SimpleScreens/" + path + ".xml")
            if (!anchor || !extend.includes('<section name="BossRecordPanels"')) problems.push(path + ": no panels section")
            else if (!new RegExp(`\\s(name|id)="${anchor}"`).test(screen)) problems.push(path + ": no element " + anchor)
        }
        return {skipped: false, problems}
    },
    then({skipped, problems}) {
        skipped || problems.join("; ") == ""
    }
})
