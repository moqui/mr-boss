// The lists of Warehouse and Maintenance for an administrator held to no organization, on a server with a household (mr-home
// plan/design-home-auto.md §10.2): these finds are past the entity filters, and every organization is every business there, so they
// have a business's place and box and none of a household's, which opens by its id for nothing either.
// Run: ./moq test mr-boss --spec HouseholdStock
const prefix = "BHS"
const HOME = prefix + "_HOME",
    BUSINESS = prefix + "_BUS"
const {id, system, make, organization, as, grant} = ec.resource
    .script("component://mr-mantle/test/party/HouseholdFixture.js")
    .fixture({prefix, artifact: "ironstone.spec.HouseholdStock", call, login})
const W = "ironstone.warehouse.",
    M = "ironstone.maintenance.ContextServices.get#Choices"
const word = "Bhsplace"
// which of the two places an answer names
const named = answer => ["HOME", "BUS"].filter(name => JSON.stringify(answer ?? null).includes(word + " " + name)).join()
const asked = (service, parameters) => {
    ec.message.pushErrors()
    try {
        return named(ec.service.sync().name(service).parameters(parameters).requireNewTransaction(true).call())
    } catch (error) {
        return "refused"
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
const lists = {
    facilities: [W + "FacilityServices.get#Facilities", {text: word}],
    parents: [W + "FacilityServices.get#FacilityChoices", {choice: "parents", term: word}],
    transfers: [W + "TransferServices.get#TransferChoices", {choice: "facilities", term: word}],
    printers: [W + "ShippingServices.get#PrinterIndex", {}],
    containers: [W + "InventoryServices.find#Containers", {text: word}],
    workPlaces: [M, {choice: "workFacilities", term: word}],
    equipmentPlaces: ["mantle.product.MaintenanceResourceServices.find#MaintenanceFacilities", {text: word}],
    reported: ["mantle.work.MaintenanceServices.find#MaintenanceReportTargets", {term: word}],
    inspected: ["ironstone.manufacturing.QualityServices.get#InspectionChoices", {choice: "facilities", term: word}]
}
// what opens one place by its id
const opened = [
    W + "MoveServices.get#MoveContext",
    W + "ReportServices.get#ValuationScope",
    "mantle.work.ResourceBookingServices.get#ResourceAvailability"
]

spec({
    setupSpec() {
        system(() => {
            organization(HOME, "Jones Household", true)
            organization(BUSINESS, "Bob Jones Consulting", false)
            grant(prefix + "_ADMIN", "ADMIN", ["MANTLE_ACTIVE_ORG", "MANTLE_PRIVATE_CONTACT"], "AUTHZT_ALWAYS")
            for (const [name, ownerPartyId] of Object.entries({HOME, BUS: BUSINESS})) {
                const key = id("R_" + name)
                make("mantle.facility.Facility", {
                    facilityId: key,
                    facilityName: word + " " + name,
                    facilityTypeEnumId: "FcTpWarehouse",
                    ownerPartyId
                })
                make("mantle.product.asset.Container", {containerId: key, description: word + " " + name, facilityId: key})
            }
            // eight of the household's that a search by 9911 finds before the business's
            const [BOX, ASSET] = ["mantle.product.asset.Container", "mantle.product.asset.Asset"]
            const equipment = {assetTypeEnumId: "AstTpEquipment", statusId: "AstInUse"}
            for (let i = 1; i <= 8; i++) {
                const at = {facilityId: id("R_HOME"), serialNumber: "9911" + i}
                make(BOX, {containerId: id("A" + i), ...at})
                make(ASSET, {assetId: id("A" + i), assetName: "Thing", ownerPartyId: HOME, ...equipment, ...at})
                // one that is at no place
                make(ASSET, {
                    assetId: id("N" + i),
                    assetName: "Thing",
                    ownerPartyId: HOME,
                    ...equipment,
                    serialNumber: "9911N" + i
                })
            }
            const at = {facilityId: id("R_BUS"), serialNumber: "99110"}
            make(BOX, {containerId: id("TOTE"), ...at})
            make(ASSET, {assetId: id("TOOL"), assetName: "Tool", ownerPartyId: BUSINESS, ...equipment, ...at})
        })
    },
    cleanup() {
        ec.message.clearErrors()
    }
})

feature("an administrator held to no organization has a business's place and box in each list, and no household's", {
    when() {
        return as("john.doe", undefined, () => ({
            wrong: Object.entries(lists)
                .map(([name, [service, parameters]]) => [name, asked(service, parameters)])
                .filter(([, found]) => found !== "BUS")
                .map(([name, found]) => name + ": " + found)
                .join("; "),
            byId: ["HOME", "BUS"].map(name => opened.map(service => asked(service, {facilityId: id("R_" + name)})).join())
        }))
    },
    then({wrong, byId}) {
        wrong === ""
        !byId[0].includes("HOME")
        byId[1] === "BUS,BUS,BUS"
    }
})

feature("a search by a number has a business's tote and tool, however many of a household's have it too", {
    when() {
        const search = app => {
            const found = call("ironstone." + app + ".AccessServices.search#Records", {text: "9911", limit: 5})
            return Array.from(Object.values(found).find(Array.isArray) || [], row => row.url.replace(/^.*=/, ""))
        }
        return as("john.doe", undefined, () => ({warehouse: search("warehouse"), manufacturing: search("manufacturing")}))
    },
    then({warehouse, manufacturing}) {
        warehouse.sort() == [id("TOOL"), id("TOTE")]
        manufacturing == [id("TOOL")]
    }
})
