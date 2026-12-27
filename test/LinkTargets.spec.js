// A link of a BOSS screen names a screen or a transition that is there, in one of the apps its screen is in. One that names
// nothing is drawn disabled, and a drop-down of it has no choices, as a shared record's part is in an app that did not take in its
// transition. The reader is the framework's, test/LinkReader.js there; mr-marble's spec of this name has the control.
// Run: ./moq test mr-boss --spec LinkTargets
const {unresolved} = ec.resource.script("component://framework/test/LinkReader.js")
const APPS = ["Commons", "Comms", "Sales", "Marketing", "CustomerService", "Commerce", "Products", "Purchasing", "Warehouse",
    "Manufacturing", "Maintenance", "Accounting", "People", "Projects", "Insights", "Admin"]
const SCREEN = "component://mr-boss/screen/"
const KNOWN = {
    // parts of a shared box or dialog that its condition keeps from the apps without their transition: the whole consent history
    // (consentFull) is Comms' own page's, a requirement is linked from the work it is of (wrqForWork), and an order's page
    // prepares the receipt of its own parts (prepareOrderPart)
    "component://mr-boss/template/ConsentRecord.xml": ["consentHistoryExport"],
    "component://mr-boss/template/WorkRequirementParts.xml": ["linkWorkRequirement", "unlinkWorkRequirement"],
    "component://mr-boss/template/PurchasingReceiptDetail.xml": ["purchaseReceiptChoices"]
}

feature("every link of a BOSS screen names a screen or a transition and has its id in the terminal, and every form sends the record its page is of", {
    when() {
        const mounts = Object.fromEntries(APPS.map(app => [app, `${SCREEN}${app}.xml`]))
        for (const tool of ["System", "Tools", "Dashboards"]) mounts[tool.toLowerCase()] = `component://tools/screen/${tool}.xml`
        const {count, unresolved: boss, unsent, unnamed} = unresolved(mounts, SCREEN, KNOWN)
        return {count, boss, unsent, unnamed}
    },
    then({count, boss, unsent, unnamed}) {
        count > 3000
        boss.join("\n") == ""
        unsent.join("\n") == ""
        unnamed.join("\n") == ""
    }
})
