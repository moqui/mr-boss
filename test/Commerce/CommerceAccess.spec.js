// Commerce access (impl-commerce §2, §4, P1; design-commerce §1.1): who may open Commerce, the menu, providers and launcher (the
// reader, a capability group and the administrator), Home's one render (qvt), the capabilities from the Mantle permissions and the area authorizations, the organization
// and store scope (a store-limited staff member's stores) through the services and the COMMERCE_STORE filter, the record
// check against another organization's, an unassigned and forged ids, a capability on a record, record links, the areas a
// group guards, and the paths around the Mantle services that no Commerce group reaches: the Mantle REST store paths and the
// raw store mutators. One feature per rule, each case of it a line of its problems, with artifact authorization enabled.
// The Mantle services' own permission checks are Mantle's. The access and isolation walk is the acceptance
// CommerceFoundationWalk. A later phase adds a case only for an access rule it adds, and its providers to the menu feature.
// Run: ./moq test mr-boss --spec Commerce/CommerceAccess
const lib = ec.resource.script("component://mr-boss/test/Commerce/CommerceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, shell} = lib
const context = "ironstone.commerce.ContextServices."
// a refusal of a user without Commerce: the service is not authorized for them, or it refuses them
const refused = message => /COMMERCE_UNAVAILABLE|is not authorized/.test(message)
const values = result => Array.from(result.options || []).map(row => row.value)
const fixture = "component://mr-boss/test/screens/CommerceStoreRows.xml"

spec({
    setupSpec() {
        // the store-filter fixture's authorization: the root user group's, with the root's filter sets and COMMERCE_STORE
        login("john.doe")
        system(() => {
            const create = (name, parameters) =>
                ec.service
                    .sync()
                    .name("create#" + name)
                    .parameters(parameters)
                    .call()
            create("moqui.security.ArtifactGroup", {artifactGroupId: "COMMERCE_STORE_TEST"})
            create("moqui.security.ArtifactGroupMember", {
                artifactGroupId: "COMMERCE_STORE_TEST",
                artifactName: fixture,
                artifactTypeEnumId: "AT_XML_SCREEN",
                inheritAuthz: "Y"
            })
            create("moqui.security.ArtifactAuthz", {
                artifactAuthzId: "COMMERCE_STORE_TEST",
                artifactGroupId: "COMMERCE_STORE_TEST",
                userGroupId: "BOSS_COMMERCE",
                authzTypeEnumId: "AUTHZT_ALLOW",
                authzActionEnumId: "AUTHZA_ALL"
            })
            for (const entityFilterSetId of ["MANTLE_USER_ORG", "MANTLE_PRIVATE_CONTACT", "COMMERCE_STORE"])
                create("moqui.security.ArtifactAuthzFilter", {artifactAuthzId: "COMMERCE_STORE_TEST", entityFilterSetId})
            // a group the staff member's store is in, and one it has left
            const store = ec.entity.find("mantle.product.store.ProductStore").condition("productStoreId", ids.storeId).disableAuthz().one()
            const G = "mantle.product.store.ProductStoreGroup"
            for (const [productStoreGroupId, thruDate] of [["COMMERCE_GROUP_NOW", null], ["COMMERCE_GROUP_PAST", Date.now() - 86400000]]) {
                create(G, {productStoreGroupId, description: productStoreGroupId})
                create(G + "Party", {productStoreGroupId, partyId: store.organizationPartyId, roleTypeId: "OrgInternal", fromDate: 0})
                create(G + "Member", {productStoreGroupId, productStoreId: ids.storeId, fromDate: 0, thruDate})
            }
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

// A screen render's refusal as the user, nothing of its content: "" when it opens, else its status and errors, which for a
// refusal name the authorization
function screenRefusal(user, path) {
    const rendered = asUser(user, () => lib.page(path, {}, "html"))
    return rendered.status === 200 && rendered.errors.length === 0 ? "" : rendered.status + " " + rendered.errors.join(" | ")
}
const unauthorized = message => /^40[13] |is not authorized/.test(message)

feature(
    "a Commerce user gets the context; another app's user, a Projects client and a PASS public account are refused it and the app",
    {
        when() {
            const problems = []
            const shared = user => asUser(user, () => refusal(context + "get#SharedContext", {}))
            // the reader, manager and administrator get it in the capabilities feature
            for (const user of [users.storeStaff, users.services]) {
                const message = shared(user)
                if (message !== "") problems.push(`${user} is refused the context: ${message}`)
            }
            // a PASS public account (Customer Service's Support demo contact) holds no BOSS group
            for (const user of ["customerservice.read", "sheldon.acme", "dana@joesdist.example.com"]) {
                const message = shared(user)
                if (!refused(message)) problems.push(`${user} gets the context: ${message || "accepted"}`)
            }
            const otherRoot = asUser(users.read, () => refusal(context + "get#SharedContext", {appRoot: "Warehouse"}))
            if (!otherRoot.includes("COMMERCE_CONTEXT")) problems.push(`another root's context is given: ${otherRoot}`)
            for (const user of ["sheldon.acme", "dana@joesdist.example.com"]) {
                const home = screenRefusal(user, "Home")
                if (!unauthorized(home)) problems.push(`${user} opens Home: ${home || "opened"}`)
            }
            return {problems}
        },
        then({problems}) {
            problems.join("\n") == ""
        }
    }
)

// A case's internal notes are read in Customer Service: Commerce opens the panels of a store, and none of a request.
feature("Commerce opens the notes and files panels of a store, and none of a request", {
    when() {
        const panel = (path, recordEntity, recordId) => {
            const out = ec.screen
                .makeTest()
                .rootScreen("component://webroot/screen/webroot.xml")
                .render("apps/Commerce/" + path, {recordEntity, recordId}, "get")
            ec.message.clearErrors()
            return Array.from(out.errorMessages || []).join("\n")
        }
        const requestId = system(() => ec.entity.find("mantle.request.support.CaseProfile").limit(1).list()[0].requestId)
        return asUser(users.manager, () => ({
            store: panel("Chatter/timeline", "mantle.product.store.ProductStore", ids.storeId),
            notes: panel("Chatter/timeline", "mantle.request.Request", requestId),
            files: panel("RecordFiles/filesData", "mantle.request.Request", requestId),
            card: panel("Chatter/recordCard", "mantle.request.Request", requestId)
        }))
    },
    then({store, notes, files, card}) {
        store == ""
        notes.includes("RECORD_PANEL_UNAVAILABLE")
        files.includes("RECORD_PANEL_UNAVAILABLE")
        card == ""
    }
})

// the menu of design §1.2; Home, Stores, Merchandising and Promotions open to every Commerce user, the others by group
// (BOSS_COM_<Area>)
const order = [
    "Home",
    "Stores",
    "Merchandising",
    "Website",
    "Orders",
    "Customers",
    "Promotions",
    "Integrations",
    "Reports",
    "Settings"
]
const open = ["Home", "Stores", "Merchandising", "Promotions"]
const menuOf = extra => order.filter(name => open.includes(name) || extra.includes(name))

// Big-Reviews1 2.4 (Q16): an always-allow on the Commerce root passes every area below it, the areas' denies of the root user group
// included, as the framework's inheritance does (shared/AppAccess.js). The reader, in BOSS_COMMERCE alone, is denied Settings; with
// a spec-local group always-allowed the root, Settings is theirs.
feature("an always-allow on the Commerce root passes an area's deny", {
    when() {
        const settings = () =>
            asUser(users.read, () => ec.resource.script("component://mr-boss/service/ironstone/commerce/Commerce.js").scope())
                .capabilities.settings
        const group = "COM_SPEC_ROOT_ALWAYS"
        const userId = system(() => ec.entity.find("moqui.security.UserAccount").condition("username", users.read).one().userId)
        const before = settings()
        system(() => {
            ec.service.sync().name("create#moqui.security.UserGroup").parameters({userGroupId: group}).call()
            ec.service
                .sync()
                .name("create#moqui.security.ArtifactAuthz")
                .parameters({
                    artifactAuthzId: group,
                    userGroupId: group,
                    artifactGroupId: "BOSS_COMMERCE",
                    authzTypeEnumId: "AUTHZT_ALWAYS",
                    authzActionEnumId: "AUTHZA_ALL"
                })
                .call()
            ec.service
                .sync()
                .name("create#moqui.security.UserGroupMember")
                .parameters({userGroupId: group, userId, fromDate: ec.user.nowTimestamp})
                .call()
        })
        try {
            return {before, always: settings()}
        } finally {
            system(() => {
                ec.entity.find("moqui.security.UserGroupMember").condition("userGroupId", group).deleteAll()
                ec.entity.find("moqui.security.ArtifactAuthz").condition("artifactAuthzId", group).deleteAll()
                ec.entity.find("moqui.security.UserGroup").condition("userGroupId", group).deleteAll()
            })
        }
    },
    then({before, always}) {
        before === false
        always === true
    }
})

feature("the Commerce menu and providers follow the areas' groups; the launcher shows it to its users only", {
    when() {
        // the reader (no guarded area), a capability group's member (its areas) and the administrator (every area); each
        // group's areas are its area capabilities, from the same authorizations, in the capabilities feature
        const rows = [
            {user: users.read, extra: []},
            {user: users.operator, extra: ["Orders", "Customers", "Reports"]},
            {user: users.admin, extra: order}
        ]
        const problems = []
        const shells = {}
        for (const {user, extra} of rows) {
            const found = (shells[user] = shell(user))
            if (found.status != 200) problems.push(`${user}'s menu: ${found.status}`)
            if (JSON.stringify(found.names) !== JSON.stringify(menuOf(extra)))
                problems.push(`${user}'s menu is ${found.names}, not ${menuOf(extra)}`)
            if ((found.providers?.quickCreate || []).length) problems.push(`${user} is offered quick create`)
            if (!(found.providers?.paletteSources || []).some(source => source.group === "Commerce"))
                problems.push(`${user} has no Commerce palette source`)
            if (!(found.providers?.keymaps || []).some(keymap => keymap.scope === "commerce"))
                problems.push(`${user} has no commerce key scope`)
            // P15 (F111): Product360's "Summarize recent reviews" among the Assist prompts of design §1.4
            if (!(found.providers?.assistPrompts || []).some(prompt => String(prompt.url).includes("Merchandising/Product360")))
                problems.push(`${user} has no Product360 prompt`)
        }
        // the launcher: the reader has Commerce and no other business app; another app's user has no Commerce
        const readerApps = shells[users.read].apps
        if (!readerApps.includes("Commerce")) problems.push(`the reader's launcher has no Commerce: ${readerApps}`)
        const business = [
            "Products",
            "Accounting",
            "Manufacturing",
            "Warehouse",
            "Projects",
            "Sales",
            "Purchasing",
            "CustomerService"
        ]
        const otherApps = readerApps.filter(app => business.includes(app))
        if (otherApps.length) problems.push(`the reader's launcher has ${otherApps}`)
        if (shell("customerservice.read").apps.includes("Commerce")) problems.push("customerservice.read has Commerce")
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

feature("Home shows the work, the reviews to decide and the period for the reader's store, and refuses another organization's", {
    when() {
        return {
            own: asUser(users.read, () => lib.page("Home", {productStoreId: ids.storeId})),
            other: asUser(users.read, () => lib.page("Home", {productStoreId: ids.otherStoreId}))
        }
    },
    then({own, other}) {
        own.status == 200
        own.errors == []
        own.output.includes("Work to do")
        own.output.includes("Payment holds")
        own.output.includes("Net sales")
        own.output.includes("Reviews to decide")
        own.output.includes("Biziwork Retail Store,")
        !own.output.includes("New store")
        // impl-marketing P15: the store's site sells for it, so Home counts its visits from Marketing's tracking
        own.output.includes("Visits")
        other.status == 200
        other.output.includes("Store " + ids.otherStoreId + " is not available to you.")
        !other.output.includes("Biziwork Digital Store")
    }
})

const capabilityNames = [
    "view",
    "storeEdit",
    "merchandise",
    "publish",
    "themeEdit",
    "themeCode",
    "themePublish",
    "orderView",
    "recovery",
    "promotionEdit",
    "channelOperate",
    "subscriptionManage",
    "catalogView",
    "priceView",
    "website",
    "orders",
    "customers",
    "integrations",
    "reports",
    "settings"
]
const reader = ["view", "catalogView"]
const capabilityUsers = [
    {user: users.read, granted: reader},
    {
        user: users.manager,
        granted: reader.concat(["storeEdit", "orderView", "promotionEdit", "priceView", "orders", "customers", "reports", "settings"])
    },
    {user: users.merchandiser, granted: reader.concat(["merchandise", "priceView", "website"])},
    {user: users.designer, granted: reader.concat(["themeEdit", "website"])},
    {user: users.developer, granted: reader.concat(["themeEdit", "themeCode", "website"])},
    {user: users.publisher, granted: reader.concat(["publish", "themePublish", "website"])},
    {user: users.operator, granted: reader.concat(["orderView", "recovery", "priceView", "orders", "customers", "reports"])},
    {user: users.channel, granted: reader.concat(["channelOperate", "integrations", "reports"])},
    {user: users.subscriptions, granted: reader.concat(["orderView", "subscriptionManage", "orders", "customers", "reports"])},
    {user: users.admin, granted: capabilityNames}
]
feature("each group holds exactly the capabilities of its permissions and areas, the administrator every one", {
    when() {
        const problems = []
        for (const {user, granted} of capabilityUsers) {
            const capabilities = asUser(user, () => invoke(context + "get#SharedContext", {}).capabilities)
            const held = capabilityNames.filter(name => capabilities[name])
            const expected = capabilityNames.filter(name => granted.includes(name))
            if (JSON.stringify(held) !== JSON.stringify(expected)) problems.push(`${user} holds ${held}, not ${expected}`)
            if (capabilities.read !== true) problems.push(`${user} does not read`)
        }
        const admin = asUser(users.admin, () => invoke(context + "get#SharedContext", {}))
        if (admin.allOrganizations !== true) problems.push("the administrator is not in every organization")
        return {problems}
    },
    then({problems}) {
        problems.join("\n") == ""
    }
})

feature(
    "a user's stores are their organization's, and a store-limited staff member's only theirs, in every service and the filter",
    {
        when() {
            const problems = []
            const scope = user => asUser(user, () => invoke(context + "get#StoreScope", {}))
            const choices = (user, extra = {}) =>
                asUser(user, () => values(invoke(context + "get#Choices", Object.assign({choice: "stores"}, extra))))
            const palette = (user, text) =>
                asUser(user, () => invoke(context + "search#Records", {text, limit: 20}).rows.map(row => row.recordId))
            const filtered = user =>
                asUser(user, () => {
                    const result = ec.screen.makeTest().rootScreen(fixture).render("rows", {}, "get")
                    if (result.errorMessages.length) throw new Error(result.errorMessages.join(" | "))
                    return JSON.parse(result.output)
                })
            // an unlimited user's scope is every store of their organizations, which other specs may add to in a full run:
            // it must hold the demo store and never the other organization's; a store-limited one's is exactly theirs
            const wrong = (list, own, other, limited) =>
                limited
                    ? JSON.stringify([...(list || [])].sort()) !== JSON.stringify(own)
                    : !own.every(id => (list || []).includes(id)) || (list || []).includes(other)
            for (const [user, own, other, limited] of [
                [users.read, [ids.storeId], ids.otherStoreId, false],
                [users.services, [ids.otherStoreId], ids.storeId, false],
                // a member of both organizations, assigned POPC_DEFAULT only
                [users.storeStaff, [ids.storeId], ids.otherStoreId, true]
            ]) {
                const found = scope(user)
                if (wrong(found.storeIds, own, other, limited)) problems.push(`${user}'s stores: ${found.storeIds}`)
                if (found.storeLimited !== limited) problems.push(`${user} limited: ${found.storeLimited}`)
                const offered = choices(user, {term: "biziwork"})
                if (wrong(offered, own, other, limited)) problems.push(`${user} is offered ${offered}`)
                const searched = palette(user, "store")
                if (wrong(searched, own, other, limited)) problems.push(`${user}'s palette: ${searched}`)
                const rows = filtered(user)
                if (wrong(rows.stores, own, other, limited))
                    problems.push(`${user}'s filtered stores: ${rows.stores}`)
                if (limited && rows.groups.join() !== "COMMERCE_GROUP_NOW") problems.push(`${user}'s store groups: ${rows.groups}`)
                if (rows.filters.includes("COMMERCE_STORE") !== limited)
                    problems.push(`${user}'s store filter applies: ${rows.filters}`)
            }
            // a selected store outside the page: the reader's own, never the other organization's or an unassigned one
            const selected = (user, storeId) => choices(user, {term: "zzz-none", selected: storeId}).includes(storeId)
            if (!selected(users.read, ids.storeId)) problems.push("the reader's selected store is left out")
            if (selected(users.read, ids.otherStoreId)) problems.push("the reader gets the other organization's selected store")
            if (selected(users.storeStaff, ids.otherStoreId)) problems.push("the staff member gets an unassigned selected store")
            const unknown = asUser(users.read, () => refusal(context + "get#Choices", {choice: "everything"}))
            if (!unknown.includes("Unknown Commerce choice")) problems.push(`an unknown choice: ${unknown || "accepted"}`)
            return {problems}
        },
        then({problems}) {
            problems.join("\n") == ""
        }
    }
)

feature("a narrower Commerce filter also limits a direct store lookup and choices", {
    when() {
        return asUser(users.read, () => {
            const store = {recordType: "store", recordId: ids.storeId}
            const before = refusal(context + "check#Record", store)
            const previous = ec.user.context.commerceStoreIds
            try {
                ec.user.context.commerceStoreIds = ["_NA_"]
                const after = refusal(context + "check#Record", store)
                const choices = values(invoke(context + "get#Choices", {choice: "stores", selected: ids.storeId}))
                return {before, after, choices}
            } finally {
                if (previous == null) delete ec.user.context.commerceStoreIds
                else ec.user.context.commerceStoreIds = previous
            }
        })
    },
    then({before, after, choices}) {
        before == ""
        after.includes("RECORD_UNAVAILABLE")
        choices == []
    }
})

// each record type: one of Retail's and ones the reader does not reach (another organization's, unassigned, of no store)
const records = [
    {recordType: "store", own: ids.storeId, others: [ids.otherStoreId, ids.accountingStoreId]},
    {recordType: "site", own: ids.siteId, others: [ids.otherSiteId]},
    {recordType: "order", own: ids.storeOrderId, others: [ids.noStoreOrderId]},
    {recordType: "customer", own: ids.customerId, others: [ids.otherCustomerId, ids.organizationId]}
]
feature(
    "another organization's, an unassigned or a forged record is refused like a missing one; a capability is its permission's",
    {
        when() {
            const problems = []
            const check = (recordType, recordId, capability) =>
                refusal(context + "check#Record", {recordType, recordId, capability})
            asUser(users.read, () => {
                for (const {recordType, own, others} of records) {
                    const ownMessage = check(recordType, own)
                    if (ownMessage !== "") problems.push(`the reader is refused its ${recordType} ${own}: ${ownMessage}`)
                    for (const recordId of others.concat(["BOSS_COM_FORGED"])) {
                        const message = check(recordType, recordId)
                        if (!message.includes("RECORD_UNAVAILABLE"))
                            problems.push(`the reader reaches ${recordType} ${recordId}: ${message || "accepted"}`)
                    }
                }
                // an open order is a cart, not an order; an unknown kind is refused
                if (!check("cart", ids.storeOrderId).includes("RECORD_UNAVAILABLE")) problems.push("a placed order is a cart")
                if (!check("everything", ids.storeId).includes("RECORD_UNAVAILABLE")) problems.push("an unknown record type")
            })
            asUser(users.services, () => {
                if (check("store", ids.otherStoreId) !== "") problems.push("services is refused its own store")
                if (check("site", ids.otherSiteId) !== "") problems.push("services is refused its own site")
                if (!check("store", ids.storeId).includes("RECORD_UNAVAILABLE")) problems.push("services reaches Retail's store")
            })
            // the staff member, of both organizations: their store, its order and its site (ZIZI_SHOP's Shop mount targets
            // POPC_DEFAULT, Shop P1); not the unassigned store, nor a site with no store of theirs (ZIZI_DIGITAL's)
            asUser(users.storeStaff, () => {
                if (check("store", ids.storeId) !== "") problems.push("the staff member is refused their store")
                if (check("order", ids.storeOrderId) !== "") problems.push("the staff member is refused their store's order")
                if (check("site", ids.siteId) !== "") problems.push("the staff member is refused their store's site")
                for (const [recordType, recordId] of [
                    ["store", ids.otherStoreId],
                    ["site", ids.otherSiteId]
                ])
                    if (!check(recordType, recordId).includes("RECORD_UNAVAILABLE"))
                        problems.push(`the staff member reaches ${recordType} ${recordId}`)
            })
            // a capability on the same record: the holder passes, the user without its permission is refused
            for (const [capability, holder, without] of [
                ["storeEdit", users.manager, users.read],
                ["themePublish", users.publisher, users.designer]
            ]) {
                const held = asUser(holder, () => check("store", ids.storeId, capability))
                if (held !== "") problems.push(`${holder} is refused ${capability}: ${held}`)
                const message = asUser(without, () => check("store", ids.storeId, capability))
                if (!message.includes("PERMISSION_DENIED"))
                    problems.push(`${without} is not refused ${capability}: ${message || "accepted"}`)
            }
            const unknownCapability = asUser(users.read, () => check("store", ids.storeId, "everything"))
            if (!unknownCapability.includes("Unknown Commerce capability"))
                problems.push(`an unknown capability: ${unknownCapability || "accepted"}`)
            return {problems}
        },
        then({problems}) {
            problems.join("\n") == ""
        }
    }
)

feature(
    "a store's record link opens Commerce for its users only; the guarded areas, Mantle REST and raw store mutators are refused",
    {
        when() {
            const problems = []
            const link = (user, id, enabled = true) =>
                asUser(
                    user,
                    () =>
                        invoke("ironstone.commons.PaletteServices.get#RecordLink", {
                            recordEntityName: "mantle.product.store.ProductStore",
                            id
                        }).url || null,
                    enabled
                )
            const home = id => "/qapps/Commerce/Stores/StoreDetail?productStoreId=" + id
            if (link(users.read, ids.storeId) !== home(ids.storeId)) problems.push("the reader's store link")
            if (link(users.read, ids.otherStoreId) !== null) problems.push("the reader links the other store")
            if (link(users.services, ids.otherStoreId) !== home(ids.otherStoreId)) problems.push("services' store link")
            if (link(users.storeStaff, ids.otherStoreId) !== null) problems.push("the staff member links an unassigned store")
            // another app's user: with authorization disabled the service itself answers no link
            if (link("customerservice.read", ids.storeId, false) !== null) problems.push("customerservice.read links the store")
            for (const [user, path] of [
                [users.read, "Website"],
                [users.merchandiser, "Orders"],
                [users.designer, "Settings"]
            ]) {
                const got = screenRefusal(user, path)
                if (!unauthorized(got) || !got.includes("AT_XML_SCREEN [")) problems.push(`${user} ${path}: ${got || "opened"}`)
            }
            const opened = screenRefusal(users.read, "Promotions")
            if (opened !== "") problems.push(`the reader is refused Promotions: ${opened}`)
            for (const user of [users.manager, users.admin])
                asUser(user, () => {
                    for (const [path, method] of [
                        ["s1/mantle/products/stores", "get"],
                        ["s1/mantle/products/stores", "post"],
                        ["s1/mantle/products/stores/" + ids.storeId, "put"]
                    ]) {
                        const rendered = ec.screen
                            .makeTest()
                            .rootScreen("component://webroot/screen/webroot/rest.xml")
                            .render(path, {storeName: "Forged", organizationPartyId: ids.organizationId}, method)
                        if (![401, 403].includes(rendered.status)) problems.push(`${user} ${path} ${method}: ${rendered.status}`)
                        ec.message.clearErrors()
                    }
                    for (const [service, parameters] of [
                        ["update#mantle.product.store.ProductStore", {productStoreId: ids.storeId, storeName: "Forged"}],
                        [
                            "mantle.product.StoreServices.clone#ProductStore",
                            {baseProductStoreId: ids.storeId, productStoreId: "BOSS_COM_FORGED"}
                        ]
                    ]) {
                        const message = refusal(service, parameters)
                        if (!message.includes("is not authorized")) problems.push(`${user} ${service}: ${message || "accepted"}`)
                    }
                })
            const name = system(
                () => ec.entity.find("mantle.product.store.ProductStore").condition("productStoreId", ids.storeId).one().storeName
            )
            if (name !== "Biziwork Retail Store") problems.push(`the store is named ${name}`)
            return {problems}
        },
        then({problems}) {
            problems.join("\n") == ""
        }
    }
)

// P2 (F51): a store-limited staff member is refused another store of their own organization in StoreDetail's reads, as
// in the record check; a reader of the organization (no assignment) reads it, and another organization's manager is refused
// it. Mantle's get#Store is the read StoreDetail makes after check#Record.
feature("a store-limited staff member is refused another store of the same organization; another organization's manager too", {
    given() {
        system(() => {
            if (!ec.entity.find("mantle.product.store.ProductStore").condition("productStoreId", "BOSS_COM_P2_SECOND").one())
                ec.service
                    .sync()
                    .name("create#mantle.product.store.ProductStore")
                    .parameters({
                        productStoreId: "BOSS_COM_P2_SECOND",
                        storeName: "Retail second store",
                        organizationPartyId: ids.organizationId
                    })
                    .call()
        })
    },
    when() {
        const read = (user, productStoreId) =>
            asUser(user, () => refusal("mantle.product.StoreAdminServices.get#Store", {productStoreId}), false)
        const checked = (user, recordId) => asUser(user, () => refusal(context + "check#Record", {recordType: "store", recordId}))
        return {
            reader: read(users.read, "BOSS_COM_P2_SECOND"),
            readerCheck: checked(users.read, "BOSS_COM_P2_SECOND"),
            staff: read(users.storeStaff, "BOSS_COM_P2_SECOND"),
            staffCheck: checked(users.storeStaff, "BOSS_COM_P2_SECOND"),
            staffOwn: read(users.storeStaff, ids.storeId),
            other: read(users.services, "BOSS_COM_P2_SECOND")
        }
    },
    then({reader, readerCheck, staff, staffCheck, staffOwn, other}) {
        reader == ""
        readerCheck == ""
        staff.includes("RECORD_UNAVAILABLE")
        staffCheck.includes("RECORD_UNAVAILABLE")
        staffOwn == ""
        other.includes("RECORD_UNAVAILABLE")
    }
})

// P3 (F51, F47): a store-limited staff member is refused another store's assortment of the same organization
// (mantle.product.StoreMerchandisingServices.find#StoreProducts, as Assortment reads it), and the store choices of the shared
// price screens under Commerce (Products' get#PriceOptions, F47) list their stores only; the reader of the organization reads
// and lists the second store, another organization's manager neither. BOSS_COM_P2_SECOND is the P2 case's Retail store.
feature("a store-limited staff member is refused another store's assortment and store choices; another organization's manager too", {
    when() {
        const products = (user, productStoreId) =>
            asUser(user, () => refusal("mantle.product.StoreMerchandisingServices.find#StoreProducts", {productStoreId}), false)
        const priceStores = user =>
            asUser(
                user,
                () =>
                    Array.from(
                        invoke("ironstone.products.CatalogServices.get#PriceOptions", {appRoot: "Commerce"}).priceOptions?.stores || []
                    ).map(row => row.value),
                false
            )
        return {
            reader: products(users.read, "BOSS_COM_P2_SECOND"),
            staff: products(users.storeStaff, "BOSS_COM_P2_SECOND"),
            staffOwn: products(users.storeStaff, ids.storeId),
            other: products(users.services, ids.storeId),
            readerStores: priceStores(users.read),
            staffStores: priceStores(users.storeStaff),
            otherStores: priceStores(users.services)
        }
    },
    then({reader, staff, staffOwn, other, readerStores, staffStores, otherStores}) {
        reader == ""
        staff.includes("RECORD_UNAVAILABLE")
        staffOwn == ""
        other.includes("RECORD_UNAVAILABLE")
        readerStores.includes(ids.storeId)
        readerStores.includes("BOSS_COM_P2_SECOND")
        staffStores == [ids.storeId]
        !otherStores.includes(ids.storeId)
    }
})

// P4: a page of a site is edited by a holder of COMMERCE_THEME_EDIT in the site's store, not by the reader
// (mantle.public.ThemeServices.store#SitePage, as PageRoute saves it), nor on another organization's site; a published
// page's values also need COMMERCE_PUBLISH (F78: the administrator, not the designer); the `sites` choice lists the sites
// of the user's stores only. The page is the demo's returns policy page of ZIZI_SHOP, published.
feature("a published page is edited by its store's editor and publisher, not the designer, reader or another organization", {
    when() {
        const page = system(() =>
            ec.entity
                .find("mantle.public.PublicSitePage")
                .condition({siteId: ids.siteId, pageRoleEnumId: "PsprReturns"})
                .disableAuthz()
                .one()
        )
        // a value other than the page's, so each run is a change
        const seoDescription =
            page.seoDescription == "Returns within 30 days" ? "Returns within thirty days" : "Returns within 30 days"
        const edit = user =>
            asUser(
                user,
                () =>
                    refusal("mantle.public.ThemeServices.store#SitePage", {
                        sitePageId: page.publicSitePageId,
                        seoDescription,
                        expectedRevision: page.publicationRevision || 0
                    }),
                false
            )
        const sites = user => asUser(user, () => values(invoke(context + "get#Choices", {choice: "sites"})), false)
        return {
            designer: edit(users.designer),
            reader: edit(users.read),
            admin: edit(users.admin),
            // the designer on Biziwork Services' site (BOSS_COM_DIGITAL's): not one of their stores
            other: asUser(
                users.designer,
                () =>
                    refusal("mantle.public.ThemeServices.store#SitePage", {
                        siteId: ids.otherSiteId,
                        title: "Access spec page",
                        routePath: "access-spec"
                    }),
                false
            ),
            designerSites: sites(users.designer),
            otherSites: sites(users.services)
        }
    },
    then({designer, reader, admin, other, designerSites, otherSites}) {
        designer.includes("PERMISSION_DENIED")
        designer.includes("COMMERCE_PUBLISH")
        reader.includes("PERMISSION_DENIED")
        admin == ""
        other.includes("RECORD_UNAVAILABLE")
        designerSites.includes(ids.siteId)
        !designerSites.includes(ids.otherSiteId)
        !otherSites.includes(ids.siteId)
    }
})

// P6 review (F-P6-3): the administrator's store choices and Mantle's store scope agree: with no active organization the
// administrator (protected area grant) is offered and works another organization's store; the manager neither
feature("the administrator works another organization's store in Mantle as in their choices; the manager neither", {
    when() {
        const offered = user =>
            asUser(user, () =>
                values(invoke(context + "get#Choices", {choice: "stores", term: "zzz-none", selected: ids.otherStoreId}))
            )
        const store = user =>
            asUser(user, () => refusal("mantle.product.StoreAdminServices.get#Store", {productStoreId: ids.otherStoreId}), false)
        return {
            adminOffered: offered(users.admin),
            adminStore: store(users.admin),
            managerOffered: offered(users.manager),
            managerStore: store(users.manager)
        }
    },
    then({adminOffered, adminStore, managerOffered, managerStore}) {
        adminOffered.includes(ids.otherStoreId)
        adminStore == ""
        !managerOffered.includes(ids.otherStoreId)
        managerStore.includes("RECORD_UNAVAILABLE")
    }
})

// P5: theme source is the theme developer's (COMMERCE_THEME_CODE): the developer saves a template of the demo store's theme,
// the designer (COMMERCE_THEME_EDIT) is refused the same save, and another organization's manager cannot even read the theme
feature("a theme's source is saved by the theme developer, not the designer, nor another organization", {
    when() {
        const theme = system(() =>
            ec.entity.find("mantle.public.PublicTheme").condition({productStoreId: ids.storeId}).orderBy("publicThemeId").disableAuthz().list()[0]
        )
        const path = "snippets/price.html.fancy-locked"
        const read = asUser(users.developer, () => invoke("mantle.public.ThemeServices.get#ThemeFile", {themeId: theme.publicThemeId, path}), false)
        const save = user =>
            asUser(
                user,
                () =>
                    refusal("mantle.public.ThemeServices.store#ThemeFile", {
                        themeId: theme.publicThemeId,
                        expectedRevision: Number(read.draftRevision),
                        path,
                        text: read.text
                    }),
                false
            )
        const designer = save(users.designer)
        const developer = save(users.developer)
        const other = asUser(users.services, () => refusal("mantle.public.ThemeServices.get#ThemeComposition", {themeId: theme.publicThemeId}), false)
        const own = asUser(users.manager, () => refusal("mantle.public.ThemeServices.get#ThemeComposition", {themeId: theme.publicThemeId}), false)
        return {designer, developer, other, own}
    },
    then({designer, developer, other, own}) {
        designer.includes("PERMISSION_DENIED")
        designer.includes("COMMERCE_THEME_CODE")
        developer == ""
        other.includes("RECORD_UNAVAILABLE")
        own == ""
    }
})


// P14: product feeds are the channel operator's (COMMERCE_CHANNEL_OPERATE): the channel operator lists the demo store's feeds,
// the merchandiser is refused, and the channel operator is refused another organization's store
feature("a store's feeds are the channel operator's, not the merchandiser's, nor of another organization's store", {
    when() {
        const find = (user, productStoreId) =>
            asUser(user, () => refusal("mantle.product.StoreChannelServices.find#StoreFeeds", {productStoreId}), false)
        return {
            channel: find(users.channel, ids.storeId),
            merchandiser: find(users.merchandiser, ids.storeId),
            other: find(users.channel, ids.otherStoreId)
        }
    },
    then({channel, merchandiser, other}) {
        channel == ""
        merchandiser.includes("PERMISSION_DENIED")
        merchandiser.includes("COMMERCE_CHANNEL_OPERATE")
        other.includes("RECORD_UNAVAILABLE")
    }
})

// P13: a store's integrations are the channel operator's (COMMERCE_CHANNEL_OPERATE), within their organizations' stores
feature(
    "a store's integrations are worked by its channel operator, not the store operator, nor in another organization's store",
    {
        when() {
            const I = "mantle.product.StoreChannelServices."
            const otherRemoteId = "BOSS_COM13_DIGITAL"
            system(() =>
                ec.service
                    .sync()
                    .name("create#moqui.service.message.SystemMessageRemote")
                    .parameters({
                        systemMessageRemoteId: otherRemoteId,
                        description: "Digital store channel",
                        productStoreId: ids.otherStoreId,
                        storeChannelConnectorId: "ChannelOrders",
                        systemMessageTypeId: "StoreChannelOrders",
                        storeDisabled: "Y"
                    })
                    .call()
            )
            const found = asUser(users.channel, () => invoke(I + "find#StoreIntegrations", {}), false)
            const listed = Array.from(found.integrations || []).map(row => row.systemMessageRemoteId)
            const operator = asUser(users.operator, () => refusal(I + "find#StoreIntegrations", {}), false)
            const other = asUser(
                users.channel,
                () => refusal(I + "get#StoreIntegration", {systemMessageRemoteId: otherRemoteId}),
                false
            )
            return {listed, otherRemoteId, operator, other}
        },
        then({listed, otherRemoteId, operator, other}) {
            listed.includes("BOSS_COM_MARKETPLACE")
            !listed.includes(otherRemoteId)
            operator.includes("PERMISSION_DENIED")
            other.includes("RECORD_UNAVAILABLE")
        }
    }
)

// Shop P8 (impl-commerce F108): resolving a stuck placement is the administrator's (COMMERCE_PLACEMENT_RESOLVE), not the store
// operator's, who reads it; the administrator passes the permission and meets Mantle's cart check (another organization's
// store and the resolution itself are Mantle's ShopOperations spec)
feature("a stuck placement is resolved by the administrator, not the store operator", {
    when() {
        const resolve = user =>
            asUser(
                user,
                () =>
                    refusal("mantle.order.ShopOperationsServices.resolve#StuckPlacement", {
                        orderId: "BOSS_NO_SUCH_CART",
                        action: "retry",
                        reason: "Access spec",
                        operationKey: "access-resolve-" + user
                    }),
                false
            )
        return {operator: resolve(users.operator), admin: resolve(users.admin)}
    },
    then({operator, admin}) {
        operator.includes("PERMISSION_DENIED")
        operator.includes("placement resolution access")
        admin.includes("RECORD_UNAVAILABLE")
    }
})
