// Products shows a product's method read only (methods are edited in Manufacturing, ManufacturingLegacyMethodWalk): its BOM and
// Routing tabs offer no change, and a user who may change the method there (the administrator) is linked to the same record
// in Manufacturing, which a Products user without Manufacturing (catalog.method.walk, a method engineer and approver) is not.
// DEMO_1_1's method and routing are ProductsMethodFixtures'.
// Run: ./moq accept mr-boss --spec ProductsMethodsReadOnly
const changes = ["Import legacy components", "Approve method", "New method", "Request release", "Add operation", "Approve routing"]
// the address of the "Edit in Manufacturing" link among the method's actions (or the routing's)
const editLink = (page, actions = ".m-method-actions") =>
    page.evaluate(actions => {
        const hit = Array.from(document.querySelectorAll(actions + " a")).find(a => a.innerText.trim().endsWith("Edit in Manufacturing"))
        return hit ? hit.getAttribute("href") : null
    }, actions)
// the changes the page offers, and a render error: none when it is read only
function offered(page) {
    page.settle()
    const text = page.text()
    return changes.concat(["Error rendering", "Exception in render"]).filter(change => text.includes(change)).join(", ")
}
feature("the BOM and Routing tabs show the method read only with a link to edit it in Manufacturing", {
    expect() {
        const page = browser.newPage({user: "john.doe", viewport: {width: 1280, height: 1100}, timeout: 30})
        page.allowProblems(/userPhoto\?userId=/)
        // the administrator works in every organization: the method's is chosen
        page.goto("/qapps/Products/Products/Product360/BOM?productId=DEMO_1_1&organizationPartyId=ORG_ZIZI_RETAIL").status == 200
        page.waitFor(() => (document.querySelector(".q-page")?.innerText || "").includes("Compare dates"))
        offered(page) == ""
        editLink(page).includes("/Manufacturing/BillsOfMaterials/BillOfMaterialsDetail")
        page.getByRole("tab", {name: "Routing", exact: true}).click()
        page.waitFor(() => (document.querySelector(".q-page")?.innerText || "").includes("Released operations"))
        offered(page) == ""
        editLink(page, ".m-routing-actions").includes("/Manufacturing/Routings/RoutingDetail")
        page.locator(".m-routing-actions").getByText("Edit in Manufacturing").click()
        page.waitForURL(/\/qapps\/Manufacturing\/Routings\/RoutingDetail/)
        page.waitFor(() => (document.querySelector(".q-page")?.innerText || "").includes("Sample assembly routing"))
        page.text().includes("Add operation")
    }
})
feature("a Products user without Manufacturing reads the method with no link", {
    expect() {
        const page = browser.newPage({user: "catalog.method.walk", viewport: {width: 1280, height: 1100}, timeout: 30})
        page.allowProblems(/userPhoto\?userId=/)
        page.goto("/qapps/Products/Products/Product360/BOM?productId=DEMO_1_1").status == 200
        page.waitFor(() => (document.querySelector(".q-page")?.innerText || "").includes("Compare dates"))
        offered(page) == ""
        !page.text().includes("Edit in Manufacturing")
        editLink(page) == null
        page.getByRole("tab", {name: "Routing", exact: true}).click()
        page.waitFor(() => (document.querySelector(".q-page")?.innerText || "").includes("Released operations"))
        offered(page) == ""
        editLink(page, ".m-routing-actions") == null
    }
})
