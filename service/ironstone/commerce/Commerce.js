// The Commerce app's context (impl-commerce §2, §4, P1; design-commerce §1.1): the user's organizations and stores, their
// capabilities, the record checks every Commerce screen and shared mount runs before a Mantle service, the drop-downs, the
// palette and record links. ProductStore is filtered by its organization, but no entity filter covers its child records, the
// store's orders, its sites or a store-limited staff member's stores (F9, F-P1-1), so a store (and a site, order, cart or
// customer) is checked here by its organization and store; the Mantle services check their own permission and the store's
// organization again, and nothing here grants what Mantle refuses.
//
// Store scope (§4): a store is in scope when its organization is one of the user's (the active one, or every one, for the
// administrator); a user with a current StoreStaff ProductStoreParty row is limited to those stores. A store assignment
// grants no permission.
//
// Later phases extend the tables below rather than the functions: capabilityPermissions (a capability from a Moqui
// permission), areas (the menu areas whose authorization is a capability), recordKinds (a kind of record: its read and,
// once built, its screen), searchFinds (the palette), choiceSources (the drop-downs) and linkPaths (sharedLinks).
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
// a site's state as its word (PublicSite.statusId)
const words = () => ec.resource.script("component://mr-mantle/service/mantle/public/PublicWords.js")
const {checkedFind, checkedOne, find, one, rows, denied, call} = lib
const access = lib.access
const appAccess = ec.resource.script("component://mr-boss/service/ironstone/shared/AppAccess.js")

const rootLocation = "component://mr-boss/screen/Commerce.xml"
const areaLocation = area => "component://mr-boss/screen/Commerce/" + area + ".xml"
const choiceLimit = 30
const storeOptionLimit = 100
const staffRole = "StoreStaff"

// ===== capabilities =====
// Each capability from the Moqui permission the Mantle services check (design §1.1's table). `read` is the root grant with
// COMMERCE_VIEW; the borrowed reads are Products' (the shared catalog screens, P3); the area capabilities below are the
// authorizations of the menu areas.
const capabilityPermissions = {
    view: "COMMERCE_VIEW",
    storeEdit: "COMMERCE_STORE_EDIT",
    merchandise: "COMMERCE_MERCHANDISE",
    publish: "COMMERCE_PUBLISH",
    themeEdit: "COMMERCE_THEME_EDIT",
    themeCode: "COMMERCE_THEME_CODE",
    themePublish: "COMMERCE_THEME_PUBLISH",
    recovery: "COMMERCE_RECOVERY",
    promotionEdit: "COMMERCE_PROMOTION_EDIT",
    channelOperate: "COMMERCE_CHANNEL_OPERATE",
    subscriptionManage: "COMMERCE_SUBSCRIPTION_MANAGE",
    // Shop P8 (impl-commerce F108): a stuck placement's resolution in CartDetail
    placementResolve: "COMMERCE_PLACEMENT_RESOLVE",
    // borrowed (crosscut §1.4): the product master and price reads of Products' shared screens
    catalogView: "PRODUCT_CATALOG_VIEW",
    priceView: "PRICE_VIEW"
}
// The menu areas whose authorization is a capability (data/BossSetupData06CommerceAndAdmin.xml BOSS_COM_<Area>): Website for the merchandiser,
// designer, theme developer and publisher; Orders and Customers for the store and subscription operators; Integrations for
// the channel operator; Reports for the manager and the operators; Settings for the manager. Home, Stores, Merchandising
// and Promotions are every Commerce user's.
const areas = {
    website: "Website",
    orders: "Orders",
    customers: "Customers",
    integrations: "Integrations",
    reports: "Reports",
    settings: "Settings"
}

// ===== scope =====
// The user's screen authorizations and their grants of the root and its areas, BOSS's one app access check (shared/AppAccess.js,
// Big-Reviews1 2.4): read directly so an inherited or disabled authorization cannot widen them, always-allow over deny over
// allow as the framework decides (an always-allow on the root passes every area below it), and a grant the framework does not
// count for the user (turned off for agents) opening nothing. An area's own rows decide when it has any, else the root's.
const {screenAuthz, screenGrants} = appAccess
const areaGrant = (grants, area) => appAccess.areaGrant(grants, areaLocation(area))
// Only the effective protected root carries access outside memberships. A selection then narrows that access.
function rootGrants() {
    const grants = appAccess.rootGrants(rootLocation)
    if (grants.systemAdmin) return Object.assign(grants, {unrestricted: true})
    if (!grants.read || !access.has(capabilityPermissions.view))
        return Object.assign(grants, {read: false, rootAlways: false, unrestricted: false, authzRows: []})
    const unrestricted = appAccess.activeOrganizationRows(grants.allowed).length > 0 && access.areaAdmin("COMMERCE")
    return Object.assign(grants, {unrestricted})
}
// The stores of the user's current StoreStaff rows (§4), or null when there are none and the user works every store of
// their organizations. A system administrator is never limited.
function staffStoreIds(partyId) {
    if (!partyId) return null
    const ids = rows("mantle.product.store.ProductStoreParty", {partyId, roleTypeId: staffRole})
        .filter(row => lib.active(row))
        .map(row => row.productStoreId)
    return ids.length ? Array.from(new Set(ids)) : null
}

function setStoreFilter(ids) {
    const ctx = ec.user.context
    if (ids) ctx.commerceStoreIds = ids
    else delete ctx.commerceStoreIds
    ctx.commerceStoreUserId = ec.user.userId
    ctx.commerceStaffSelection = JSON.stringify(ids)
}

// The scope of the current user: their organizations (the owners of the stores they may work; null for every
// organization), the stores a store-limited staff member is limited to (null for none), and their capabilities. The owners
// are filterOrgIds kept to the organizations the user belongs to, as Customer Service; the administrator works in the
// active organization, or in every one with none active.
function scope() {
    const grants = rootGrants()
    // a user without Commerce has no organizations here (record links ask this of every user)
    const organization = grants.read ? ec.resource.script("component://mr-mantle/service/mantle/Access.js").organizations() : {}
    const memberIds = Array.from(organization.userOrgIds || [])
    const filterIds = Array.from(organization.filterOrgIds || []).filter(partyId => memberIds.includes(partyId))
    const ownerIds = grants.unrestricted
        ? organization.activeOrgId
            ? [organization.activeOrgId]
            : null
        : filterIds.length
          ? filterIds
          : memberIds
    const partyId = ec.user.userAccount?.partyId || null
    const storeLimit = grants.read && !grants.systemAdmin ? staffStoreIds(partyId) : null
    // A direct call need not pass through the Commerce root. Refresh our own selection on a
    // login or assignment change, while preserving a narrower filter set by the caller.
    const ctx = ec.user.context
    const previous = ctx.commerceStoreIds
    if (grants.read && (previous == null || (ctx.commerceStoreUserId && ctx.commerceStoreUserId !== ec.user.userId) ||
            ctx.commerceStaffSelection === JSON.stringify(Array.from(previous)))) setStoreFilter(storeLimit)
    const capabilities = {read: grants.read}
    for (const [name, permission] of Object.entries(capabilityPermissions))
        capabilities[name] = grants.read && access.has(permission)
    for (const [name, area] of Object.entries(areas)) capabilities[name] = areaGrant(grants, area)
    capabilities.orderView = capabilities.orders && !ec.user.isPermissionWithheld("COMMERCE_ORDER_VIEW")
    return {
        read: grants.read,
        unrestricted: grants.unrestricted,
        organizationPartyIds: memberIds,
        activeOrganizationPartyId: grants.unrestricted
            ? organization.activeOrgId || null
            : memberIds.includes(organization.activeOrgId)
              ? organization.activeOrgId
              : null,
        ownerIds,
        storeLimit,
        partyId,
        capabilities
    }
}
function required(userScope = scope()) {
    if (!userScope.read) denied("COMMERCE_UNAVAILABLE", ec.l10n.localize("Commerce is not available"))
    return userScope
}
const owns = (userScope, partyId) => !userScope.ownerIds || (!!partyId && userScope.ownerIds.includes(partyId))
const hasRole = (partyId, roleTypeId) => !!partyId && !!one("mantle.party.PartyRole", {partyId, roleTypeId})
const isInternal = partyId => hasRole(partyId, "OrgInternal")
const {statusText} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
// a party's name, another user's personal contact by its ID (EntityLib partyName)
const partyName = partyId => lib.partyName(partyId)
// The internal organizations a store may belong to: the user's (null for every one).
function vendorIds(userScope) {
    if (userScope.ownerIds) return userScope.ownerIds
    return rows("mantle.party.PartyRole", {roleTypeId: "OrgInternal"}).map(row => row.partyId)
}

// ===== stores =====
// The stores the user works, in the query: the user's organizations' stores, and for a store-limited staff member only
// theirs. ProductStore has no status (F9), so every store of the organization is listed.
function storeFind(userScope) {
    let query = checkedFind("mantle.product.store.ProductStore")
    if (userScope.ownerIds) query = query.condition("organizationPartyId", "in", userScope.ownerIds)
    if (userScope.storeLimit) query = query.condition("productStoreId", "in", userScope.storeLimit)
    return query
}
// A store the user works, or null: it exists, its organization is one of theirs, and it is one of a store-limited staff
// member's stores.
function storeIn(userScope, productStoreId) {
    const store = productStoreId ? checkedOne("mantle.product.store.ProductStore", {productStoreId}) : null
    if (!store || !owns(userScope, store.organizationPartyId)) return null
    if (userScope.storeLimit && !userScope.storeLimit.includes(productStoreId)) return null
    return store
}
const storeLabel = store => store.storeName || store.productStoreId
// The user's stores as drop-down options, by name, with their organization when the user works in more than one.
function storeOptions(userScope, term, limit) {
    const factory = ec.entity.conditionFactory
    let query = storeFind(userScope).orderBy("storeName").limit(limit)
    if (term)
        query = query.condition(
            factory.makeCondition(
                ["productStoreId", "storeName"].map(field => factory.makeCondition(field, "contains", term).ignoreCase()),
                "or"
            )
        )
    const several = !userScope.ownerIds || userScope.ownerIds.length > 1
    return Array.from(query.list()).map(store => ({
        value: store.productStoreId,
        label: storeLabel(store) + (several ? " · " + partyName(store.organizationPartyId) : "")
    }))
}

// ===== customers =====
// A customer the user may work with (as Customer Service's customerOf): a Customer-role party that is not an internal
// organization, not someone's private contact, whose owner is one of the user's organizations or shared (_NA_). A
// store-limited staff member reaches only a customer with an order in their stores.
function customerOf(userScope, partyId) {
    const party = partyId ? checkedOne("mantle.party.Party", {partyId}) : null
    if (!party || party.disabled === "Y") return null
    if (party.privateOwnerUserId && party.privateOwnerUserId !== ec.user.userId) return null
    if (!hasRole(partyId, "Customer") || isInternal(partyId)) return null
    if (party.ownerPartyId !== "_NA_" && !owns(userScope, party.ownerPartyId)) return null
    if (userScope.storeLimit) {
        const orders = checkedFind("mantle.order.OrderHeaderAndPart")
            .condition("customerPartyId", partyId)
            .condition("productStoreId", "in", userScope.storeLimit)
            .count()
        if (!orders) return null
    }
    return party
}

// ===== shared context =====
// The Commerce routes other screens link to (sharedLinks), by path under the root; each phase adds its screens.
const linkPaths = [
    // P1: the areas of the menu (design §1.2)
    "Home",
    "Stores",
    "Merchandising",
    "Website",
    "Orders",
    "Customers",
    "Promotions",
    "Integrations",
    "Reports",
    "Settings",
    // P2: a store's configuration and the store groups (design §3)
    "Stores/StoreDetail",
    "Stores/StoreGroups",
    // P3: the assortment, its publication, the store's categories and the shared catalog mounts (design §4, §10)
    "Merchandising/Assortment",
    "Merchandising/PublishProducts",
    "Merchandising/StoreCategories",
    "Merchandising/Product360",
    "Merchandising/CategoryDetail",
    "Merchandising/Documents",
    "Merchandising/PriceLists",
    "Merchandising/PriceExplain",
    "Merchandising/InventoryAvailability",
    // P7: the shared promotion screens in Commerce's context (design §7)
    "Promotions/Promotions",
    "Promotions/PromotionDetail",
    "Promotions/PromoCodes",
    "Promotions/PromoCodeDetail",
    // P4: a site's pages and navigation (design §5)
    "Website/Pages",
    "Website/PageDetail",
    "Website/Navigation",
    // P6: a store's checkout settings (design §8)
    "Settings/CheckoutSettings",
    // P5: the themes and their editors (design §5)
    "Website/Themes",
    "Website/ThemeDetail",
    "Website/ThemeEditor",
    "Website/TemplateEditor",
    // P9: the store's reviews (design §4 Reviews)
    "Merchandising/Reviews",
    // P11: the reports (design §3)
    "Reports/OnlineSales",
    "Reports/CartRecovery",
    "Reports/PromotionUse"
]
function sharedContext(p) {
    if (p.appRoot && p.appRoot !== "Commerce") denied("COMMERCE_CONTEXT", ec.l10n.localize("Commerce context is not available"))
    const userScope = required()
    return {
        capabilities: userScope.capabilities,
        organizationPartyIds: userScope.organizationPartyIds,
        activeOrganizationPartyId: userScope.activeOrganizationPartyId,
        allOrganizations: !userScope.ownerIds,
        storeLimited: !!userScope.storeLimit,
        storeOptions: storeOptions(userScope, null, storeOptionLimit),
        appRoot: "Commerce",
        linkBase: "//Commerce",
        webBase: "/qapps/Commerce",
        sharedLinks: Object.fromEntries(linkPaths.map(path => [path, "//Commerce/" + path]))
    }
}

// ===== record kinds =====
// A store: its organization and itself.
function readStore(productStoreId) {
    const store = checkedOne("mantle.product.store.ProductStore", {productStoreId})
    if (!store) return null
    return {
        owners: [store.organizationPartyId],
        stores: [productStoreId],
        label: storeLabel(store),
        detail: partyName(store.organizationPartyId)
    }
}
// A PASS site: the organization that owns it, those its targeted mounts serve (Billing, Support) and the stores its Shop mounts
// sell from (Shop P1). Who works in any of them sees it, as the panels of a record have it (ChatterServices check#AppRecordVisible).
function readSite(siteId) {
    const site = one("mantle.public.PublicSite", {siteId})
    if (!site) return null
    const mounts = rows("mantle.public.PublicSiteApp", {siteId}).filter(mount => mount.targetId)
    // Determine all mounts first. Filtering out a hidden store here could make the site appear to be in scope.
    const stores = mounts
        .filter(mount => mount.appCode === "shop" && one("mantle.product.store.ProductStore", {productStoreId: mount.targetId}))
        .map(mount => mount.targetId)
    const owners = mounts.filter(mount => mount.appCode !== "shop" && isInternal(mount.targetId)).map(mount => mount.targetId)
    if (site.ownerPartyId) owners.push(site.ownerPartyId)
    const hosts = rows("mantle.public.PublicSiteHost", {siteId}).map(host => host.hostname)
    return {
        owners: Array.from(new Set(owners)),
        stores: Array.from(new Set(stores)),
        any: true,
        // a store-limited staff member reaches a site only through one of their stores
        storeBound: true,
        label: site.name || siteId,
        detail: [hosts.join(", "), words().wordOf("siteStatus", site.statusId)].filter(Boolean).join(" · ")
    }
}
// A store's order (open: a cart): its vendors and its store. An order of no store is not Commerce's.
function readStoreOrder(orderId, cart) {
    const order = checkedOne("mantle.order.OrderHeader", {orderId})
    if (!order || !order.productStoreId || (order.statusId === "OrderOpen") !== cart) return null
    const parts = rows("mantle.order.OrderPart", {orderId})
    const customerIds = Array.from(new Set(parts.map(part => part.customerPartyId).filter(Boolean)))
    return {
        owners: Array.from(new Set(parts.map(part => part.vendorPartyId).filter(Boolean))),
        stores: [order.productStoreId],
        label: order.orderName || orderId,
        detail: [customerIds.map(partyName).join(", "), statusText(order.statusId)].filter(Boolean).join(" · ")
    }
}
// A customer, checked by customerOf.
function readCustomer(partyId) {
    const party = checkedOne("mantle.party.Party", {partyId})
    if (!party || !hasRole(partyId, "Customer") || isInternal(partyId)) return null
    return {owners: [], stores: [], customer: partyId, label: partyName(partyId), detail: party.pseudoId || ""}
}

// Each kind a Commerce screen, mount, palette or record link may be given: its name, icon, the screen that opens it
// (destination, the path and id parameter under the root; null until its phase builds it: a store opens StoreDetail, P2;
// the others have no Commerce link until P8) and its read (owners: the organizations it names;
// stores: the stores it belongs to; or null when there is no such record).
const recordKinds = {
    store: {name: "Store", icon: "sym_o_storefront", destination: "Stores/StoreDetail?productStoreId=", read: readStore},
    site: {name: "Site", icon: "sym_o_language", destination: null, read: readSite},
    order: {name: "Store order", icon: "sym_o_receipt_long", destination: null, read: orderId => readStoreOrder(orderId, false)},
    cart: {name: "Cart", icon: "sym_o_shopping_cart", destination: null, read: orderId => readStoreOrder(orderId, true)},
    customer: {name: "Customer", icon: "sym_o_person", destination: null, read: readCustomer}
}

// A record the user may work with: every organization it names is one of theirs and every store it names one they work (of a
// site, any of them); a customer is one customerOf passes; one that names no organization or store is refused unless the user works in every
// organization; a store-limited staff member reaches a site only through one of their stores. A missing record and one
// outside the scope are refused alike (RECORD_UNAVAILABLE), so a forged id learns nothing.
function recordOf(userScope, kind, recordId) {
    const definition = Object.hasOwn(recordKinds, kind) ? recordKinds[kind] : null
    const unavailable = () =>
        denied(
            "RECORD_UNAVAILABLE",
            ec.resource.expand("${name} ${recordId} is not available", "", {
                name: ec.l10n.localize(definition?.name || "Record"),
                recordId
            })
        )
    if (!recordId || !definition) unavailable()
    const found = definition.read(recordId)
    if (!found) unavailable()
    const ownsOf = owner => owns(userScope, owner)
    const worksStore = productStoreId => !!storeIn(userScope, productStoreId)
    const allowed = found.customer
        ? !!customerOf(userScope, found.customer)
        : found.any
          ? !userScope.ownerIds ||
            found.stores.some(worksStore) ||
            (!(found.storeBound && userScope.storeLimit) && found.owners.some(ownsOf))
          : (found.owners.length > 0 || found.stores.length > 0 || !userScope.ownerIds) &&
            found.owners.every(ownsOf) &&
            found.stores.every(worksStore)
    if (!allowed) unavailable()
    return {recordType: kind, recordId, kindName: definition.name, label: found.label, detail: found.detail}
}

// check#Record: a record a Commerce screen or mount was given, refused unless the user may work with it and, when a
// capability is named, holds it.
function checkRecord(p) {
    const userScope = required()
    if (p.capability) {
        if (!Object.hasOwn(capabilityPermissions, p.capability)) throw new Error("Unknown Commerce capability " + p.capability)
        if (!userScope.capabilities[p.capability])
            denied("PERMISSION_DENIED", ec.resource.expand("${permission} is required", "", {permission: capabilityPermissions[p.capability]}))
    }
    return recordOf(userScope, p.recordType, p.recordId)
}

// Whether the user holds the capability a kind's screen needs (none for most kinds).
const mayKind = (userScope, kind) => {
    const capability = recordKinds[kind]?.capability
    return !capability || !!userScope.capabilities?.[capability]
}
// The Commerce screen of a record: its kind's destination, else none.
function recordUrl(kind, recordId) {
    const definition = recordKinds[kind]
    if (definition?.destination) return "/qapps/Commerce/" + definition.destination + encodeURIComponent(recordId)
    return null
}
// The Commerce link of a record the user may work with, else null (get#RecordLink).
function recordLink(kind, recordId) {
    try {
        const userScope = scope()
        if (!userScope.read || !recordUrl(kind, recordId) || !mayKind(userScope, kind)) return null
        recordOf(userScope, kind, recordId)
        return recordUrl(kind, recordId)
    } catch (error) {
        if (lib.reasonCode(error) !== "RECORD_UNAVAILABLE")
            ec.logger.warn("Commerce link of " + kind + " " + recordId + ": " + error.message)
        return null
    }
}

// ===== palette =====
// The finds of the palette (design §1.2: permitted stores; orders and carts in P8): each kind by its id and names, ignoring
// case, limited in the query to the user's stores, and each row checked again by recordOf.
const searchFinds = [
    {
        kind: "store",
        query: (userScope, condition) =>
            storeFind(userScope)
                .condition(condition(["productStoreId", "storeName"]))
                .selectField("productStoreId")
                .orderBy("productStoreId"),
        idField: "productStoreId"
    }
]
function search(p) {
    const userScope = scope()
    if (!userScope.read || !String(p.text || "").trim()) return {rows: []}
    const text = String(p.text).trim()
    const limit = Math.max(1, Math.min(20, Number(p.limit || 5)))
    const factory = ec.entity.conditionFactory
    const condition = fields =>
        factory.makeCondition(
            fields.map(field => factory.makeCondition(field, "contains", text).ignoreCase()),
            "or"
        )
    const found = new Map()
    for (const definition of searchFinds) {
        // a kind behind a capability (store orders and carts: COMMERCE_ORDER_VIEW) is searched only for its holder
        if (!mayKind(userScope, definition.kind)) continue
        let rowsFound = []
        try {
            rowsFound = Array.from(definition.query(userScope, condition).limit(limit).list())
        } catch (error) {
            ec.logger.error("Commerce palette " + definition.kind + " search failed: " + error.message)
        }
        // each row on its own: one that fails or is out of scope is left out and the others still show
        for (const row of rowsFound) {
            const recordId = row[definition.idField]
            try {
                const record = recordOf(userScope, definition.kind, recordId)
                const url = recordUrl(definition.kind, recordId)
                if (url && !found.has(url))
                    found.set(url, {
                        title: (record.label && record.label !== recordId ? record.label + " · " : "") + recordId,
                        subtitle: [record.kindName, record.detail].filter(Boolean).join(" · "),
                        icon: recordKinds[definition.kind].icon,
                        recordEntity: definition.recordEntity || "mantle.product.store.ProductStore",
                        recordId,
                        url
                    })
            } catch (error) {
                if (lib.reasonCode(error) !== "RECORD_UNAVAILABLE")
                    ec.logger.error("Commerce palette " + definition.kind + " " + recordId + ": " + error.message)
            }
        }
    }
    return {rows: Array.from(found.values()).slice(0, limit)}
}

// ===== choices =====
// Each Commerce drop-down: its options for the user, the term and the selected value, with the selected value's label
// when it is in scope but not on the page. Later phases add sources (store groups, sites, themes).
const choiceSources = {
    // the stores the user works (their organizations', a store-limited staff member's own)
    stores: (userScope, term, selected) => {
        const options = storeOptions(userScope, term, choiceLimit)
        const store = selected && !options.some(option => option.value === selected) ? storeIn(userScope, selected) : null
        if (store) options.push({value: store.productStoreId, label: storeLabel(store)})
        return options
    },
    // the user's organizations (internal organizations they belong to, or every one for the administrator)
    organizations: (userScope, term, selected) => {
        const ids = vendorIds(userScope)
        const options = ids
            .map(partyId => ({value: partyId, label: partyName(partyId)}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()))
            .sort((a, b) => a.label.localeCompare(b.label))
            .slice(0, choiceLimit)
        if (selected && !options.some(option => option.value === selected) && ids.includes(selected))
            options.push({value: selected, label: partyName(selected)})
        return options
    },
    // P3: a store's categories (its category roles and below, mantle.product.StoreMerchandisingServices.get#StoreCategories,
    // which checks the store again), by name or id
    storeCategories: (userScope, term, selected, p) => {
        if (!p.productStoreId || !storeIn(userScope, p.productStoreId)) return []
        const tree =
            call("mantle.product.StoreMerchandisingServices.get#StoreCategories", {productStoreId: p.productStoreId}).tree || []
        const needle = term.toLowerCase()
        const options = Array.from(tree)
            .filter(node => !needle || (node.categoryName + " " + node.productCategoryId).toLowerCase().includes(needle))
            .slice(0, choiceLimit)
            .map(node => ({value: node.productCategoryId, label: node.categoryName}))
        const chosen = selected ? Array.from(tree).find(node => node.productCategoryId === selected) : null
        if (chosen && !options.some(option => option.value === selected))
            options.push({value: chosen.productCategoryId, label: chosen.categoryName})
        return options
    },
    // P7: the customers a promotion code may be limited to (Customer-role parties of the user's organizations or shared,
    // not internal, not another user's private contact; a store-limited staff member's those with an order in their
    // stores), by name or id, each checked by customerOf
    customers: (userScope, term, selected) => {
        const factory = ec.entity.conditionFactory
        let query = checkedFind("mantle.party.PartyDetailAndRole", {roleTypeId: "Customer"})
        if (userScope.ownerIds) query = query.condition("ownerPartyId", "in", ["_NA_"].concat(userScope.ownerIds))
        if (term)
            query = query.condition(
                factory.makeCondition(
                    ["partyId", "pseudoId", "organizationName", "firstName", "lastName"].map(field =>
                        factory.makeCondition(field, "contains", term).ignoreCase()
                    ),
                    "or"
                )
            )
        const ids = Array.from(
            query
                .selectField("partyId")
                .orderBy("partyId")
                .limit(choiceLimit * 2)
                .list()
        ).map(row => row.partyId)
        // the selected customer first, so a long list's page never cuts it off
        const ordered = selected ? [selected].concat(ids.filter(id => id !== selected)) : ids
        return ordered
            .filter(partyId => !!customerOf(userScope, partyId))
            .slice(0, choiceLimit + 1)
            .map(partyId => ({value: partyId, label: partyName(partyId)}))
    },
    // P4: the sites the user's stores sell on (a Shop mount targeting a store in scope), by name or id
    sites: (userScope, term, selected) => {
        const storeIds = Array.from(storeFind(userScope).selectField("productStoreId").list()).map(row => row.productStoreId)
        const siteIds = storeIds.length
            ? Array.from(
                  new Set(
                      Array.from(
                          find("mantle.public.PublicSiteApp")
                              .condition("appCode", "shop")
                              .condition("targetId", "in", storeIds)
                              .list()
                      ).map(row => row.siteId)
                  )
              )
            : []
        const needle = term.toLowerCase()
        const options = (
            siteIds.length ? Array.from(find("mantle.public.PublicSite").condition("siteId", "in", siteIds).list()) : []
        )
            .map(site => ({value: site.siteId, label: site.name || site.siteId}))
            .filter(option => !needle || (option.label + " " + option.value).toLowerCase().includes(needle))
            .sort((a, b) => a.label.localeCompare(b.label))
            .slice(0, choiceLimit)
        return selected && !options.some(option => option.value === selected) && siteIds.includes(selected)
            ? options.concat([{value: selected, label: one("mantle.public.PublicSite", {siteId: selected})?.name || selected}])
            : options
    },
    // P4: a site's published pages, for a menu item's destination (mantle.public.ThemeServices.find#SitePages checks the
    // site's store again)
    sitePages: (userScope, term, selected, p) => {
        if (!p.siteId) return []
        const found = call("mantle.public.ThemeServices.find#SitePages", {
            siteId: p.siteId,
            term: term || null,
            state: "published",
            pageSize: choiceLimit
        })
        const options = Array.from(found.pages || []).map(page => ({
            value: page.sitePageId,
            label: page.title + " (" + page.routeText + ")"
        }))
        if (selected && !options.some(option => option.value === selected)) {
            const chosen = Array.from(call("mantle.public.ThemeServices.find#SitePages", {sitePageId: selected}).pages || [])[0]
            if (chosen && chosen.siteId === p.siteId)
                options.push({value: chosen.sitePageId, label: chosen.title + " (" + chosen.routeText + ")"})
        }
        return options
    },
    // P4: a menu item's or redirect's destination on a site of the user's stores, by its kind: the store's published products,
    // its categories, the site's published pages or its apps (paths and other websites are typed, not chosen)
    destinations: (userScope, term, selected, p) => {
        const mount = p.siteId ? rows("mantle.public.PublicSiteApp", {siteId: p.siteId, appCode: "shop"})[0] : null
        if (!mount?.targetId || !storeIn(userScope, mount.targetId)) return []
        const type = p.destinationTypeEnumId
        if (type === "SdtProduct") {
            const found = call("mantle.product.StoreMerchandisingServices.find#StoreProducts", {
                productStoreId: mount.targetId,
                term: term || null,
                publicationState: "published",
                pageSize: choiceLimit
            })
            const options = Array.from(found.products || []).map(row => ({
                value: row.productId,
                label: row.productName + " (" + row.productId + ")"
            }))
            // the selected product's label only when the store has it (a forged id names nothing)
            if (
                selected &&
                !options.some(option => option.value === selected) &&
                rows("mantle.product.store.ProductStoreProduct", {productStoreId: mount.targetId, productId: selected})
                    .some(row => lib.active(row) && row.publicationKindEnumId !== "PspkExcluded")
            ) {
                const product = checkedOne("mantle.product.Product", {productId: selected})
                if (product) options.push({value: selected, label: (product.productName || selected) + " (" + selected + ")"})
            }
            return options
        }
        if (type === "SdtCategory")
            return choiceSources.storeCategories(userScope, term, selected, {productStoreId: mount.targetId})
        if (type === "SdtPage") return choiceSources.sitePages(userScope, term, selected, p)
        if (type === "SdtMount")
            return rows("mantle.public.PublicSiteApp", {siteId: p.siteId})
                .filter(row => row.disabled !== "Y")
                .map(row => ({value: row.appMountId, label: row.appCode + " (" + row.pathPrefix + ")"}))
        return []
    }
}
// P5: the starter themes a new theme copies (a component's theme/{name}, Themes.js create#ThemeDraft)
const themeStarters = [{value: "mr-pass/starter", label: "IronStone Starter"}]
// P5: a theme of the user's stores (through mantle.public.ThemeServices, which checks the store again), or null
function themeOf(themeId) {
    if (!themeId) return null
    try {
        return call("mantle.public.ThemeServices.get#ThemeComposition", {themeId}).theme || null
    } catch (error) {
        ec.message.clearErrors()
        return null
    }
}
Object.assign(choiceSources, {
    // P5: the user's stores' themes, by name
    themes: (userScope, term, selected, p) => {
        const found = call("mantle.public.ThemeServices.find#Themes", {
            productStoreId: p.productStoreId || null,
            term: term || null
        })
        const options = Array.from(found.themes || [])
            .slice(0, choiceLimit)
            .map(row => ({value: row.themeId, label: row.name + " · " + row.storeName}))
        if (selected && !options.some(option => option.value === selected)) {
            const theme = themeOf(selected)
            if (theme) options.push({value: theme.themeId, label: theme.name})
        }
        return options
    },
    themeStarters: (userScope, term) =>
        themeStarters.filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase())),
    // P5: the releases of the user's stores' themes (a store's, when given), newest first, to copy as a new theme
    storeReleases: (userScope, term, selected, p) => {
        const themes = Array.from(
            call("mantle.public.ThemeServices.find#Themes", {productStoreId: p.productStoreId || null}).themes || []
        )
        // each theme's releases through get#ThemeHistory (the theme's store checked again), the first ten themes
        return themes
            .slice(0, 10)
            .flatMap(row =>
                Array.from(call("mantle.public.ThemeServices.get#ThemeHistory", {themeId: row.themeId}).releases || []).map(
                    release => ({value: release.releaseId, label: row.name + " release " + release.releaseSeq})
                )
            )
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()))
            .slice(0, choiceLimit)
    },
    // P5: the sites that sell a theme's store (get#ThemeBindings)
    themeSites: (userScope, term, selected, p) => {
        if (!p.themeId) return []
        const sites = Array.from(call("mantle.public.ThemeServices.get#ThemeBindings", {themeId: p.themeId}).sites || [])
        return sites
            .map(site => ({value: site.siteId, label: site.siteName}))
            .filter(option => !term || option.label.toLowerCase().includes(term.toLowerCase()))
    }
})
function choices(p) {
    const userScope = required()
    if (!Object.hasOwn(choiceSources, p.choice)) throw new Error("Unknown Commerce choice " + p.choice)
    return {options: choiceSources[p.choice](userScope, String(p.term || "").trim(), p.selected || null, p)}
}

// ===== store scope =====
// get#StoreScope: the stores the user works (storeIds, by id), whether a store assignment limits them and to which stores
// (staffStoreIds), for the later phases' services, which condition their finds on it as the filters cannot (child records,
// orders, reads with authorization disabled, REST and the search indexes).
function storeScope() {
    const userScope = required()
    return {
        storeLimited: !!userScope.storeLimit,
        staffStoreIds: userScope.storeLimit || [],
        storeIds: Array.from(storeFind(userScope).selectField("productStoreId").orderBy("productStoreId").list()).map(
            row => row.productStoreId
        )
    }
}
// setup#StoreScope: a store-limited staff member's stores in the user context (commerceStoreIds) for the COMMERCE_STORE
// entity filter set on Commerce's authorizations (F50), which applies only when it is set; left unset for a user with no
// current StoreStaff row and for a system administrator. A failure to read them leaves _NA_, so the filter matches nothing.
function setupStoreScope() {
    let storeIds = null
    try {
        storeIds = ec.user.userId && !access.systemAdmin() ? staffStoreIds(ec.user.userAccount?.partyId || null) : null
    } catch (error) {
        ec.logger.error("Commerce store scope of user " + ec.user.userId + " not read, the store filter sees nothing: " + error)
        storeIds = ["_NA_"]
    }
    setStoreFilter(storeIds)
    return {storeLimited: !!storeIds}
}

// ===== owners' screens (P6, F6) =====
// The other apps' editors CheckoutSettings links rather than mounts, each by its screen path under mr-boss/screen and its
// address: Warehouse's Carriers and Accounting's PaymentMethods and TaxAuthorities.
const ownerScreens = {
    carriers: {path: "Warehouse/Locations/Carriers", url: "/qapps/Warehouse/Locations/Carriers"},
    paymentMethods: {path: "Accounting/Settings/PaymentMethods", url: "/qapps/Accounting/Settings/PaymentMethods"},
    taxAuthorities: {path: "Accounting/Tax/TaxAuthorities", url: "/qapps/Accounting/Tax/TaxAuthorities"}
}
// Whether the user may open a screen path, as the framework checks the path (shared/AppAccess.js mayOpen): a system administrator
// opens every one, a Projects client contact none.
const mayOpenScreen = path => appAccess.mayOpen(path)
// ownerLinks: the owners' screens the user may open, each its address (with the organization when given), else null.
function ownerLinks(p) {
    required()
    const query = p.organizationPartyId ? "?organizationPartyId=" + encodeURIComponent(p.organizationPartyId) : ""
    return {
        links: Object.fromEntries(
            Object.entries(ownerScreens).map(([key, screen]) => [key, mayOpenScreen(screen.path) ? screen.url + query : null])
        )
    }
}

const operations = {sharedContext, checkRecord, search, choices, storeScope, setupStoreScope, ownerLinks}
// ===== P8: orders, carts and customers (design §6, §10) =====
// The Commerce screens of a store order, a cart and a customer (each checked by recordOf, as every kind)
// (each linked and searched only for a holder of COMMERCE_ORDER_VIEW, whose screens they are; P8 review)
Object.assign(recordKinds.order, {destination: "Orders/OrderDetail?orderId=", capability: "orderView"})
Object.assign(recordKinds.cart, {destination: "Orders/CartDetail?orderId=", capability: "orderView"})
Object.assign(recordKinds.customer, {destination: "Customers/Customer360?customerPartyId=", capability: "orderView"})
// the palette's store orders and carts: by id or name, of the user's stores only (in the query), each checked again
const orderSearch = cart => (userScope, condition) => {
    const storeIds = Array.from(storeFind(userScope).selectField("productStoreId").list()).map(row => row.productStoreId)
    let query = checkedFind("mantle.order.OrderHeader")
        .condition("productStoreId", "in", storeIds)
        .condition(condition(["orderId", "orderName"]))
        .selectField("orderId")
        .orderBy("-entryDate")
    query = cart ? query.condition("statusId", "OrderOpen") : query.condition("statusId", "!=", "OrderOpen")
    return query
}
searchFinds.push(
    {kind: "order", query: orderSearch(false), idField: "orderId", recordEntity: "mantle.order.OrderHeader"},
    {kind: "cart", query: orderSearch(true), idField: "orderId", recordEntity: "mantle.order.OrderHeader"}
)
linkPaths.push(
    "Orders/Orders",
    "Orders/OrderDetail",
    "Orders/Carts",
    "Orders/CartDetail",
    "Orders/Returns",
    "Orders/ReturnDetail",
    "Customers/Customers",
    "Customers/Customer360",
    "Customers/Requests",
    "Customers/RequestDetail"
)
// The owners' screens a Commerce order, return, customer or case links to (design §6: each worked there, never in
// Commerce), each the address prefix of its record when the user may open the screen, else null.
const operationScreens = {
    caseDetail: {path: "CustomerService/Cases/CaseDetail", url: "/qapps/CustomerService/Cases/CaseDetail?requestId="},
    orderChange: {
        path: "CustomerService/Orders/OrderChangeDetail",
        url: "/qapps/CustomerService/Orders/OrderChangeDetail?requestId="
    },
    serviceOrder: {path: "CustomerService/Orders/OrderDetail", url: "/qapps/CustomerService/Orders/OrderDetail?orderId="},
    serviceReturn: {path: "CustomerService/Returns/ReturnDetail", url: "/qapps/CustomerService/Returns/ReturnDetail?returnId="},
    serviceCustomer: {
        path: "CustomerService/Customers/Customer360",
        // its ServiceOverview tab named, which Customer360 chooses by an appRoot the shell's walk of the path lacks (CS-UI-003)
        url: "/qapps/CustomerService/Customers/Customer360/ServiceOverview?customerPartyId="
    },
    accountingOrder: {path: "Accounting/Records/OrderDetail", url: "/qapps/Accounting/Records/OrderDetail?orderId="},
    accountingReturn: {path: "Accounting/Records/ReturnDetail", url: "/qapps/Accounting/Records/ReturnDetail?returnId="}
}
function operationLinks() {
    required()
    return {
        links: Object.fromEntries(
            Object.entries(operationScreens).map(([key, screen]) => [key, mayOpenScreen(screen.path) ? screen.url : null])
        )
    }
}
// get#CallContext (Comms' ring bar and call, design §1.4): the caller's open store orders and carts in the user's stores,
// the caller found by the number among current telephone numbers (CallerParties.js);
// nothing for a user without the order read.
function callContext(p) {
    const recordList = []
    const digits = String(p.number || "").replace(/\D/g, "")
    if (digits.length < 7 || !ec.user.userId) return {contactList: [], recordList}
    const userScope = scope()
    if (!userScope.read || !userScope.capabilities.orderView) return {contactList: [], recordList}
    // the parties of the number: CallerParties.js's lookup, which every app's call context shares (Big-Reviews1 6.11, D-10)
    const partyIds = ec.resource.script("component://mr-boss/service/ironstone/shared/CallerParties.js").partiesOfNumber(p.number)
    if (!partyIds.length) return {contactList: [], recordList}
    const found = call("mantle.order.StoreOperationsServices.get#StoreCallRecords", {partyIds})
    for (const record of Array.from(found.records || [])) {
        const kind = record.cart ? "cart" : "order"
        recordList.push({
            title: ec.resource.expand(
                record.cart ? "Cart ${orderId} · ${storeName}" : "Store order ${orderId} · ${storeName}",
                "",
                {orderId: record.orderId, storeName: record.storeName}
            ),
            status: record.statusText,
            url: recordUrl(kind, record.orderId)
        })
    }
    return {contactList: [], recordList}
}
Object.assign(operations, {operationLinks, callContext})
// ===== P12: subscriptions (design §6) =====
linkPaths.push("Customers/Subscriptions", "Customers/SubscriptionDetail")
// ===== P14: feeds and channel health (design §9, §3) =====
linkPaths.push("Integrations/Feeds", "Integrations/FeedDetail", "Reports/ChannelHealth")

// ===== P13: integrations and channel import (design §9) =====
linkPaths.push("Integrations/Integrations", "Integrations/IntegrationDetail", "Integrations/ChannelImport", "Orders/LogNote")

// ===== Big-Reviews1 (Easy-Wins A1-9): the Commerce today-source =====
// The work of the user's stores that Commerce staff do, each a count opening its list, only for a user who may act on it: Shop
// checkouts waiting for staff (COMMERCE_PLACEMENT_RESOLVE with the order read and the Orders area), reviews waiting for a
// decision (COMMERCE_MERCHANDISE) and channel errors (COMMERCE_CHANNEL_OPERATE). Orders to approve, holds and fulfillment
// are other apps' work, and Commerce only reads them. Each count is the Mantle service's, which checks the store scope again,
// called as a probe: a source that fails is logged and the others are shown. Today asks for its own user; another userId gets
// none.
const todayBase = {
    workEffortId: null,
    requestId: null,
    dueDate: null,
    startDate: null,
    endDate: null,
    allDay: false,
    priority: null,
    statusId: null,
    assignees: [],
    canUpdate: false,
    hasCallLink: false
}
const todaySources = {
    placements: can =>
        can.placementResolve && can.orderView && can.orders
            ? {
                  count: lib.probe("mantle.order.StoreOperationsServices.get#StoreWorkSummary", {}).counts?.stuckPlacements,
                  title: "Shop checkouts waiting for staff",
                  url: "/qapps/Commerce/Orders/Orders?attention=stuck"
              }
            : null,
    reviews: can =>
        can.merchandise
            ? {
                  count: lib.probe("mantle.product.StoreMerchandisingServices.find#Reviews", {
                      statusId: "PrvwPending",
                      pageIndex: 0,
                      pageSize: 1
                  }).reviewsCount,
                  title: "Product reviews to decide",
                  url: "/qapps/Commerce/Merchandising/Reviews?statusId=PrvwPending"
              }
            : null,
    channel: can =>
        can.channelOperate
            ? {
                  count: lib.probe("mantle.product.StoreChannelServices.get#ChannelHealth", {}).totals?.attention,
                  title: "Channel errors in the last 30 days",
                  url: can.reports ? "/qapps/Commerce/Reports/ChannelHealth" : "/qapps/Commerce/Integrations/Integrations"
              }
            : null
}
function todayItems(p) {
    const items = []
    if (p.userId && p.userId !== ec.user.userId) return {items, label: "Commerce"}
    const userScope = scope()
    if (!userScope.read) return {items, label: "Commerce"}
    for (const [name, source] of Object.entries(todaySources)) {
        try {
            const found = source(userScope.capabilities)
            const count = Number(found?.count || 0)
            if (count > 0)
                items.push(
                    Object.assign({}, todayBase, {kind: "commerce" + name, title: count + " " + found.title, url: found.url})
                )
        } catch (error) {
            ec.logger.error("Commerce Today source " + name + ": " + error.message)
        }
    }
    return {items, label: "Commerce"}
}
Object.assign(operations, {todayItems})
;({
    recordLink,
    // the scope for a phase's own module and the shared mounts' Commerce branch: the user's scope, the same refusing a user
    // without Commerce, the store and customer checks, a record's check and its Commerce link
    scope,
    required,
    owns,
    storeIn,
    storeFind,
    storeScope,
    customerOf,
    recordOf,
    recordUrl,
    execute: (op, parameters) => {
        if (!operations[op]) throw new Error("Unknown Commerce operation " + op)
        return operations[op](parameters)
    }
})
