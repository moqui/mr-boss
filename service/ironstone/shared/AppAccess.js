// BOSS's one app access check (Big-Reviews1 2.4, R:C1-3): who may open an app root, an area under it or a screen path, read from
// the user's own screen authorizations so that a grant inherited from the calling screen, or authorization disabled by a caller,
// cannot widen it. Each app's module (Sales.js, Admin.js and the others) asks it and adds its own rules; nothing here grants what
// a domain service refuses, and every read and action checks its own permission again.
//
// The records are read directly, since an app needs what the framework's answer does not give: the tri-state of an area (no
// record of its own, so the root decides; or a deny) and the records that open it (their artifactAuthzId, whose filter sets say
// whether the user works in every organization). Each answer is decided as the framework decides a screen (authz.rs decide):
// always-allow over deny over allow (Q16). The records are those the framework counts: in a session narrowed for agents
// (docs/ai/Assist.md) the allow and always-allow records of an artifact group the user turned off are left out, a deny kept
// (ec.user.withheldArtifactGroupIds), and a record with an authorization service, whose answer the rows do not give, opens
// nothing of its own. A grant opens only when the framework counts it for the user too (ec.artifactExecution.isPermittedOwn,
// asked with authorization required), failing closed.
//
// A system administrator (ADMIN, whose every-organization reach this session holds: Access.js systemAdmin, so not one a narrow
// credential or what they turned off for agents takes it from, Q7) opens everything; a Projects client contact
// (PROJECT_CLIENT) opens nothing but Projects, whose shared part is their whole BOSS, and a PASS public account holds no BOSS group.
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const {find, rows} = lib
const {rowsIn} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const access = lib.access

const SCREEN = "AT_XML_SCREEN"
const ALWAYS = "AUTHZT_ALWAYS"
const DENY = "AUTHZT_DENY"
const ALLOW = "AUTHZT_ALLOW"
// a BOSS screen by its path under the screen directory ("Sales", "Admin/Settings/SettingsHome")
const bossScreen = path => "component://mr-boss/screen/" + path + ".xml"

// The user's screen authorizations of their groups, read once per answer, without the allow and always-allow records of an
// artifact group they turned off for agents in this session (a deny stays), as the framework reads them.
function screenAuthz(groupIds) {
    if (!groupIds.length) return []
    const withheld = new Set(ec.user.withheldArtifactGroupIds() || [])
    return Array.from(
        find("moqui.security.ArtifactAuthzCheckView")
            .condition("userGroupId", "in", groupIds)
            .condition("artifactTypeEnumId", SCREEN)
            .condition("authzActionEnumId", "in", ["AUTHZA_ALL", "AUTHZA_VIEW"])
            .list()
    ).filter(row => row.authzTypeEnumId === DENY || !withheld.has(row.artifactGroupId))
}
const userGroupIds = () => Array.from(ec.user.getUserGroupIdSet() || [])
// Whether a record names the screen. A pattern that does not compile is logged and its record skipped, except a deny, which
// applies (fails closed), as the framework treats a record it cannot evaluate (authz.rs decide).
function names(row, location) {
    if (row.nameIsPattern !== "Y") return row.artifactName === location
    try {
        return StringUtilities.regexTest("^(?:" + row.artifactName + ")$", location)
    } catch (error) {
        ec.logger.error(
            `Screen authorization ${row.artifactAuthzId} (${row.authzTypeEnumId}) has a name pattern that does not compile, ` +
                `[${row.artifactName}]: ${error}`
        )
        return row.authzTypeEnumId === DENY
    }
}
// Whether the framework counts the user's own records of the screen as opening it (no grant inherited from the stack).
const held = location => !!ec.artifactExecution.isPermittedOwn(location, SCREEN, "AUTHZA_VIEW")
// Whether no grant counts for the user on a BOSS screen path: nobody signed in, or a Projects client contact outside Projects.
const shut = path => !ec.user.userId || (!/^Projects(\/|\.xml$|$)/.test(String(path)) && ec.user.hasPermission("PROJECT_CLIENT"))
const bossPath = location => String(location).replace(/^component:\/\/mr-boss\/screen\//, "")

// A screen's own records among authzRows: found (any names it: the tri-state's "no record, the root decides" when none), allowed
// (the records that open it: its always-allows, else its allows when no deny is there, none with an authorization service,
// whose answer the rows do not give; none when the framework does not count them for the user) and always (an always-allow
// opens it). inheritableOnly leaves out a grant that opens only its own frame.
function screenGrants(location, authzRows, {inheritableOnly = false} = {}) {
    const grants = authzRows.filter(row => names(row, location) && (!inheritableOnly || row.inheritAuthz === "Y"))
    const always = grants.filter(row => row.authzTypeEnumId === ALWAYS)
    let allowed = (
        always.length
            ? always
            : grants.some(row => row.authzTypeEnumId === DENY)
              ? []
              : grants.filter(row => row.authzTypeEnumId === ALLOW)
    ).filter(row => !row.authzServiceName)
    if (allowed.length && !held(location)) allowed = []
    return {found: grants.length > 0, allowed, always: allowed.some(row => row.authzTypeEnumId === ALWAYS)}
}

// The user's grant of an app root: read (the root opens), systemAdmin, rootAlways (an inheritable always-allow on the root,
// which opens every screen below it, as the framework's inheritance does), allowed (the root's records that open it, for their
// filter sets) and authzRows (every screen authorization of the user's groups, for the areas and paths below; also when the root
// is refused, for a screen granted without it).
function rootGrants(rootLocation) {
    const none = {read: false, systemAdmin: false, rootAlways: false, allowed: [], authzRows: []}
    if (shut(bossPath(rootLocation))) return none
    if (access.systemAdmin()) return {read: true, systemAdmin: true, rootAlways: true, allowed: [], authzRows: []}
    const authzRows = screenAuthz(userGroupIds())
    if (!authzRows.length) return none
    const root = screenGrants(rootLocation, authzRows)
    return {
        read: root.allowed.length > 0,
        systemAdmin: false,
        rootAlways: root.always && root.allowed.some(row => row.inheritAuthz === "Y"),
        allowed: root.allowed,
        authzRows
    }
}
// An area (a screen under the root) by its grant: everyone's who opens the root through an always-allow; otherwise the area's own
// records decide when it has any, else the root's. inheritableOnly: an area is the user's only when a grant opens all of it, so a
// grant on its frame alone (a tab named under it) does not count.
function areaGrant(grants, location, {inheritableOnly = false} = {}) {
    if (!grants.read) return false
    if (grants.systemAdmin || grants.rootAlways) return true
    const found = screenGrants(location, grants.authzRows, {inheritableOnly})
    return found.found ? found.allowed.length > 0 : true
}

// Whether a path of screen locations opens to the user's own records, as the framework decides a screen path (authz.rs
// is_permitted): an always-allow on a screen opens it and, inheritable, every screen below; a deny refuses its screen and any
// allow below it; the last screen needs an allow or always-allow of its own, or one inherited from the screen above it. A grant
// the framework does not count for the user is taken as a deny.
function pathOpens(locations, authzRows) {
    let inherited = null
    let denied = false
    for (const [index, location] of locations.entries()) {
        const last = index === locations.length - 1
        if (inherited?.inheritable && inherited.type === ALWAYS) return true
        const grants = authzRows.filter(row => names(row, location))
        const own =
            grants.find(row => row.authzTypeEnumId === ALWAYS) ||
            grants.find(row => row.authzTypeEnumId === DENY) ||
            (denied ? null : grants.find(row => row.authzTypeEnumId === ALLOW))
        if (own) {
            const type = own.authzTypeEnumId !== DENY && !held(location) ? DENY : own.authzTypeEnumId
            if (type === DENY) denied = true
            if (last) return type !== DENY
            inherited = {type, inheritable: own.inheritAuthz === "Y"}
        } else if (last) {
            return !!inherited?.inheritable && inherited.type !== DENY
        } else if (!inherited?.inheritable) {
            inherited = null
        }
    }
    return false
}
// Whether a BOSS screen path ("Sales", "People/Time", "/Admin/Users?x=1") opens to the user, each screen of it a file under
// mr-boss's screen directory, checked as the framework checks the path. authzRows: the user's, when the caller has read them.
function mayOpen(path, authzRows = null) {
    const route = String(path || "")
        .split("?")[0]
        .replace(/^\/+|\/+$/g, "")
    if (!route || shut(route)) return false
    if (access.systemAdmin()) return true
    const parts = route.split("/")
    return pathOpens(
        parts.map((_, index) => bossScreen(parts.slice(0, index + 1).join("/"))),
        authzRows || screenAuthz(userGroupIds())
    )
}

// The sets and those they include (EntityFilterSet.includeFilterSetId), whose filters are theirs too.
function withIncluded(setIds) {
    const all = []
    let more = setIds
    while (more.length) {
        all.push(...more)
        more = rowsIn("moqui.security.EntityFilterSet", "entityFilterSetId", more)
            .map(set => set.includeFilterSetId)
            .filter(setId => setId && !all.includes(setId))
    }
    return all
}

// The records among allowed whose filter sets name MANTLE_ACTIVE_ORG (an app administrator's: with the app's every-organization
// permission, they work in every organization, the active one when there is one); withoutFilterOn: only those whose other
// sets filter no record of that entity (Warehouse's and Manufacturing's every facility).
function activeOrganizationRows(allowed, {withoutFilterOn = null} = {}) {
    return allowed.filter(row => {
        const setIds = rows("moqui.security.ArtifactAuthzFilter", {artifactAuthzId: row.artifactAuthzId}).map(
            filter => filter.entityFilterSetId
        )
        if (!setIds.includes("MANTLE_ACTIVE_ORG") || setIds.includes("MANTLE_USER_ORG")) return false
        return (
            !withoutFilterOn ||
            find("moqui.security.EntityFilter")
                .condition("entityFilterSetId", "in", withIncluded(setIds.filter(setId => setId !== "MANTLE_ACTIVE_ORG")))
                .condition("entityName", withoutFilterOn)
                .count() === 0
        )
    })
}

// A refusal of a user without the right, thrown (Big-Reviews1 2.5): marked unauthorized (ec.message.errorMark), so a web answer
// with it is a 403 a client does not try again, never the 500 of a fault. The text is "PERMISSION_DENIED: ..." (localized whole),
// its code kept in error.reason for a caller that sorts refusals by code (EntityLib reasonCode).
function denied(text) {
    const reason = /^([A-Z][A-Z0-9_]+): /.exec(String(text))?.[1] ?? null
    const message = ec.l10n.localize(text)
    throw Object.assign(new Error(message), ec.message.errorMark("unauthorized"), reason ? {reason} : {})
}
// A page's action through its service, whose refusal its user reads in words: without the reason code ("Error: CODE: text" is
// "text"), which is for callers. A field's own error keeps its place in the form.
function callInWords(name, parameters) {
    const out = ec.service.sync().name(name).parameters(parameters).call()
    if (!ec.message.hasError() || Array.from(ec.message.validationErrors || []).length) return out
    const texts = Array.from(ec.message.errors)
    const errorClass = ec.message.errorClass()
    ec.message.clearErrors()
    for (const text of texts) ec.message.addError(String(text).replace(/^(Error: )?[A-Z][A-Z0-9_]+: /, ""), errorClass)
    return out
}
// A screen's or a service's guard: refused (denied) unless granted.
function guard(granted, text) {
    if (!granted) denied(text)
}

;({
    bossScreen,
    screenAuthz,
    screenGrants,
    rootGrants,
    areaGrant,
    pathOpens,
    mayOpen,
    activeOrganizationRows,
    denied,
    callInWords,
    guard
})
