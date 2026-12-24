feature("an editor moves one category edge, retains the other parent and manages a feature group", {
    expect() {
        const page = browser.newPage({user: "catalog.edit", viewport: {width: 1280, height: 1000}, timeout: 30})
        page.allowProblems(/userPhoto\?userId=/)
        const stamp = Date.now(),
            destination = "P3_BROWSER_C_" + stamp
        page.goto("/qapps/Products/Categories/NewCategory").status == 200
        page.fill("input[name=productCategoryId]", destination)
        page.fill("input[name=categoryName]", "Browser destination")
        page.locator("#NewCategory").getByRole("button", {name: "Create", exact: true}).click()
        page.waitForURL(/CategoryDetail/)
        page.goto("/qapps/Products/Categories/CategoryDetail/Parents?productCategoryId=BOSS_PRD_CAT")
        // the Move action of the BOSS_PRD_PARENT_A row: its nearest ancestor that names that parent and no other
        page.evaluate(() => {
            const button = Array.from(document.querySelectorAll("button")).find(candidate => {
                if (!candidate.innerText.trim().endsWith("Move")) return false
                let row = candidate.parentElement
                while (row && !row.innerText.includes("BOSS_PRD_PARENT")) row = row.parentElement
                return !!row && row.innerText.includes("BOSS_PRD_PARENT_A") && !row.innerText.includes("BOSS_PRD_PARENT_B")
            })
            button.click()
            return true
        }) == true
        const dialog = page.getByRole("dialog")
        dialog.getByLabel("New parent", {exact: true}).click()
        page.getByRole("option", {name: "Browser destination", exact: true}).click()
        dialog.getByRole("button", {name: "Move selected edge", exact: true}).click()
        page.waitFor(() => !document.querySelector("[role=dialog]"))
        page.text().includes("BOSS_PRD_PARENT_B")
        page.text().includes(destination)
        page.goto("/qapps/Products/Categories?text=Services%20catalog")
        page.waitFor(
            destination => {
                const paths = Array.from(document.querySelectorAll("[data-tree-key]"))
                    .map(row => JSON.parse(decodeURIComponent(row.dataset.treeKey)))
                    .filter(parts => parts[parts.length - 1][0] === "BOSS_PRD_CAT")
                return (
                    paths.length === 2 &&
                    paths.some(parts => parts[parts.length - 2][0] === "BOSS_PRD_PARENT_B") &&
                    paths.some(parts => parts[parts.length - 2][0] === destination)
                )
            },
            {arg: destination}
        )
        const childKey = page.evaluate(
            () =>
                Array.from(document.querySelectorAll("[data-tree-key]")).find(row => {
                    const p = JSON.parse(decodeURIComponent(row.dataset.treeKey))
                    return p.length > 1 && p[p.length - 1][0] === "BOSS_PRD_CAT" && p[p.length - 2][0] === "BOSS_PRD_PARENT_B"
                }).dataset.treeKey
        )
        // Tab moves a row for one who works in the tree: the row is reached with the arrows
        page.locator('[data-tree-key="' + childKey + '"]').focus()
        const onChild = expected => page.waitFor(([key, expected]) => (document.activeElement?.dataset.treeKey === key) === expected,
            {arg: [childKey, expected]})
        page.keyboard.press("ArrowUp")
        onChild(false)
        page.keyboard.press("ArrowDown")
        onChild(true)
        page.keyboard.press("Shift+Tab")
        // the move asks in the in-app confirmation (moqui.confirmAction), which names both parents; Cancel leaves it
        page.waitFor(() => !!document.querySelector(".q-dialog-plugin"))
        const confirmation = page.evaluate(() => document.querySelector(".q-dialog-plugin").innerText)
        confirmation.includes("Industries") && confirmation.includes("Services catalog")
        page.locator(".q-dialog-plugin").getByRole("button", {name: "Cancel", exact: true}).click()
        page.waitFor(() => !document.querySelector(".q-dialog-plugin"))
        const featureId = "P3_BROWSER_F_" + stamp
        page.goto("/qapps/Products/Features/NewFeature")
        page.fill("input[name=productFeatureId]", featureId)
        page.fill("input[name=description]", "Browser finish")
        page.locator("#NewFeature").getByRole("button", {name: "Create", exact: true}).click()
        page.waitForURL(/FeatureDetail/)
        const groupId = "P3_BROWSER_G_" + stamp
        page.goto("/qapps/Products/Features/FeatureGroups/NewGroup")
        page.fill("input[name=productFeatureGroupId]", groupId)
        page.fill("input[name=description]", "Browser group")
        page.locator("#NewFeatureGroup").getByRole("button", {name: "Create", exact: true}).click()
        page.waitForURL(/FeatureGroupDetail/)
        page.goto("/qapps/Products/Features/FeatureGroups/FeatureGroupDetail/Features?productFeatureGroupId=" + groupId)
        page.getByRole("button", {name: "Add feature", exact: true}).click()
        const groupDialog = page.getByRole("dialog")
        groupDialog.getByLabel("Feature", {exact: true}).click()
        page.getByRole("option", {name: "Browser finish", exact: true}).click()
        groupDialog.getByRole("button", {name: "Save", exact: true}).click()
        page.waitFor(() => !document.querySelector("[role=dialog]"))
        page.text().includes(featureId)
    }
})
