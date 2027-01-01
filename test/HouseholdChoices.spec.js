// The organizations that BOSS's drop-downs, reports and settings name, for an administrator held to no organization on a server with a
// household (mr-home plan/impl-home-auto.md FA61): these services read past the entity filters. They have a business and its supplier, and
// neither a household nor what one owns, and a household's id given to them opens nothing. Mantle's own are in its spec of this name.
// Run: ./moq test mr-boss --spec HouseholdChoices
const prefix = "BHC"
const HOME = prefix + "_HOME",
    BUSINESS = prefix + "_BUS"
const {id, system, make, organization, person, as, grant} = ec.resource
    .script("component://mr-mantle/test/party/HouseholdFixture.js")
    .fixture({prefix, artifact: "ironstone.spec.HouseholdChoices", call, login})
const word = "Bhcname"
const I = "ironstone."
// which of the two an answer names, by name or by id
const named = answer => {
    const text = JSON.stringify(answer ?? null)
    return ["HOME", "BUS"].filter(name => text.includes(word + " " + name) || text.includes(prefix + "_" + name)).join()
}
const answerOf = (service, parameters) => {
    ec.message.pushErrors()
    try {
        return ec.service.sync().name(service).parameters(parameters).requireNewTransaction(true).call()
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
const asked = (service, parameters) => {
    try {
        return named(answerOf(service, parameters))
    } catch (error) {
        return "refused"
    }
}
// each is asked for what it lists
const lists = {
    accounting: [I + "accounting.AccessServices.get#Choices", {choice: "parties", term: word}],
    prices: [I + "products.CatalogServices.get#PriceOptions", {appRoot: "Products"}],
    priceLists: [I + "products.PriceListServices.get#PriceListOptions", {appRoot: "Products"}],
    supplierPrices: [I + "products.SupplierServices.get#SupplierOptions", {appRoot: "Products", organizationPartyId: BUSINESS}],
    person: [I + "projects.ResourceServices.get#PersonOverview", {partyId: id("PAT"), weeks: 1}],
    makers: [I + "warehouse.InventoryServices.get#InventoryChoices", {choice: "manufacturers", term: word}],
    owners: [I + "warehouse.ReportServices.get#ReportChoices", {choice: "owners", term: word}],
    parties: [I + "warehouse.ReportServices.get#ReportChoices", {choice: "parties", term: word}],
    carriers: [I + "warehouse.ReportServices.get#ReportChoices", {choice: "carriers", term: word}],
    suppliers: [I + "purchasing.AccessServices.get#Choices", {choice: "suppliers", term: word}]
}
// each is given the organization, or what is chosen now
const R = I + "purchasing.ReportServices."
const given = {
    supplierPrices: [I + "products.SupplierServices.get#SupplierOptions", "organizationPartyId", {appRoot: "Products"}],
    billing: [I + "projects.BillingServices.get#BillingSettings", "organizationPartyId"],
    scorecards: [R + "find#SupplierScorecards", "organizationPartyId"],
    tracker: [R + "get#ProcurementTracker", "organizationPartyId"],
    commitments: [R + "get#PurchaseCommitments", "organizationPartyId"],
    history: [R + "get#PurchaseHistory", "organizationPartyId"],
    spend: [R + "get#PurchaseSpend", "organizationPartyId"],
    valuation: [I + "warehouse.ReportServices.get#ValuationScope", "organizationPartyId"],
    accounting: [I + "accounting.AccessServices.get#Choices", "selected", {choice: "parties", term: "-"}],
    maker: [I + "warehouse.InventoryServices.get#InventoryChoices", "selected", {choice: "manufacturers", term: "-"}],
    owner: [I + "warehouse.ReportServices.get#ReportChoices", "selected", {choice: "owners", term: "-"}],
    party: [I + "warehouse.ReportServices.get#ReportChoices", "selected", {choice: "parties", term: "-"}]
}
// what the answers name that they should not, or do not name that they should
const wrong = (found, wanted) =>
    Object.entries(found)
        .filter(([name, value]) => !wanted.includes(value))
        .map(([name, value]) => name + ": " + (value || "nothing"))
        .join("; ")
// what each answers with this organization given
const withGiven = partyId =>
    Object.fromEntries(
        Object.entries(given).map(([name, [service, field, more]]) => [name, asked(service, {...more, [field]: partyId})])
    )

spec({
    setupSpec() {
        system(() => {
            organization(HOME, word + " HOME", true)
            organization(BUSINESS, word + " BUS", false)
            make("moqui.security.UserGroup", {userGroupId: prefix + "_USERS", description: "Household choices users"})
            grant(prefix, prefix + "_USERS", ["MANTLE_USER_ORG", "MANTLE_PRIVATE_CONTACT"])
            grant(prefix + "_ADMIN", "ADMIN", ["MANTLE_ACTIVE_ORG", "MANTLE_PRIVATE_CONTACT"], "AUTHZT_ALWAYS")
            // one who belongs to both
            person("PAT", BUSINESS, [HOME, BUSINESS])
            // whom each buys from, and a customer of the business that is a household and none of this server's
            for (const [name, ownerPartyId, roles] of [
                ["HOME_SHOP", HOME, ["Supplier", "Customer", "Carrier"]],
                ["BUS_SHOP", BUSINESS, ["Supplier", "Customer", "Carrier"]],
                ["CUSTOMER", BUSINESS, ["Customer", "OrgHousehold"]]
            ]) {
                const partyId = id(name)
                make("mantle.party.Party", {partyId, partyTypeEnumId: "PtyOrganization", ownerPartyId})
                make("mantle.party.Organization", {partyId, organizationName: word + " " + name})
                for (const roleTypeId of roles) make("mantle.party.PartyRole", {partyId, roleTypeId})
            }
        })
    },
    cleanup() {
        ec.message.clearErrors()
    }
})

feature("an administrator held to no organization has a business in each list, and no household", {
    when() {
        return as("john.doe", undefined, () => ({
            listed: Object.fromEntries(
                Object.entries(lists).map(([name, [service, parameters]]) => [name, asked(service, parameters)])
            ),
            customers: Array.from(answerOf(...lists.prices).priceOptions.customers, row => row.value)
        }))
    },
    then({listed, customers}) {
        wrong(listed, ["BUS"]) === ""
        customers.includes(id("CUSTOMER"))
    }
})

feature(
    "a household's id given to a report, a setting or a list as its organization names no household, and a business's is its own",
    {
        when() {
            return as("john.doe", undefined, () => ({home: withGiven(HOME), business: withGiven(BUSINESS)}))
        },
        then({home, business}) {
            wrong(home, ["", "refused"]) === ""
            wrong(business, ["BUS"]) === ""
        }
    }
)

feature("one who belongs to a household and a business reads both of themself", {
    when() {
        return as("PAT", undefined, () => ({found: asked(...lists.person)}))
    },
    then({found}) {
        found === "HOME,BUS"
    }
})
