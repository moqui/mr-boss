// Users and sessions in Admin (impl-admin P4; design-admin §4 UserDetail, §4.1): UserDetail's one qvt render (the shared
// identity as the Retail identity operator: its Retail organization alone, the Shared identity marker and why account-wide
// changes need ADMIN_IDENTITY_GLOBAL, its memberships, factors, credentials, sessions and history), and the delegated rule on
// UserDetail's transitions: the Retail operator signs a Retail user's session out, is refused the shared identity's session
// (IDENTITY_GLOBAL) and every Services-only identity (RECORD_UNAVAILABLE), and ends a Retail user's public file link; and identity scope by the organization filters of the
// grant the call runs under (impl-admin §4, the P4 follow-up): ADMIN sees a Services-only identity with no active organization
// and not with Retail active, the administrator's Users list shows it (F65), the Retail operator's palette never does. Mantle's
// rules are Mantle's StaffIdentity, the
// framework's sessions AdminSessions; the golden walk is test/client/Admin/AdminUsersWalk, the "usable when" the acceptance
// AdminUsersUsable.
// Run: ./moq test mr-boss --spec Admin/AdminUsers
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page} = lib
const visits = {retail: "ADM_USERS_VISIT_RETAIL", shared: "ADM_USERS_VISIT_SHARED"}
const linkId = "ADM_USERS_LINK"
const ingestKeyId = "ADM_USERS_INGEST"
const link = () => system(() => ec.entity.find("moqui.resource.ResourceShare").condition("resourceShareId", linkId).one())
const make = (entityName, fields) =>
    system(() => {
        const row = ec.entity.makeValue(entityName)
        row.setFields(fields, true, null, null)
        row.create()
    })
const sessionRow = key => system(() => ec.entity.find("moqui.server.HttpSession").condition("visitId", key).one())

spec({
    setupSpec() {
        login("john.doe")
        for (const [key, userId] of [
            [visits.retail, ids.retailUserId],
            [visits.shared, ids.sharedUserId]
        ]) {
            make("moqui.server.Visit", {
                visitId: key,
                userId,
                fromDate: ec.user.nowTimestamp,
                initialUserAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0",
                clientIpAddress: "192.0.2.10"
            })
            make("moqui.server.HttpSession", {sessionId: key + "_S", userId, visitId: key})
        }
        make("moqui.resource.ResourceDrive", {driveId: "ADM_USERS_DRIVE", driveName: "Spec drive", ownerUserId: ids.retailUserId})
        system(() => {
            const share = ec.entity.makeValue("moqui.resource.ResourceShare")
            share.setFields({resourceShareId: linkId, driveId: "ADM_USERS_DRIVE", path: "prices.txt", isDirectory: "N",
                isLink: "Y", linkTokenHash: "adm-users-spec-link", permissionEnumId: "RspView"}, true, null, null)
            // setFields leaves who made it to the create
            share.set("createdByUserId", ids.retailUserId)
            share.create()
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        system(() => {
            ec.entity.find("moqui.monitor.IngestKey").condition("ingestKeyId", ingestKeyId).deleteAll()
            ec.entity.find("moqui.resource.ResourceShare").condition("resourceShareId", linkId).deleteAll()
            ec.entity.find("moqui.resource.ResourceDrive").condition("driveId", "ADM_USERS_DRIVE").deleteAll()
            for (const key of Object.values(visits)) {
                ec.entity.find("moqui.server.HttpSession").condition("visitId", key).deleteAll()
                ec.entity.find("moqui.server.Visit").condition("visitId", key).deleteAll()
            }
        })
        ec.artifactExecution.enableAuthz()
    }
})

feature("UserDetail shows the shared identity by the operator's organization alone, with its access, credentials and sessions", {
    when() {
        return asUser(users.identity, () => page("Users/UserDetail", {userId: ids.sharedUserId}))
    },
    then({status, output, errors}) {
        status == 200
        errors.length == 0
        output.includes('<m-chatter id="AdminUserChatter" record-entity="moqui.security.UserAccount" record-id="' + ids.sharedUserId + '"')
        output.includes("Staff Shared")
        output.includes("Shared identity")
        output.includes("ADMIN_IDENTITY_GLOBAL")
        // the Retail organization is named, Services only counted
        output.includes("1 organization(s) you do not administer")
        output.includes("IronStone BOSS users")
        output.includes("Chrome on Windows")
        output.includes("Sessions and history") && output.includes("Credentials")
        !output.includes("Mozilla/5.0")
    }
})

feature("Sessions lists where the users that the operator's find gives are signed in", {
    when() {
        const {username} = system(() => ec.entity.find("moqui.security.UserAccount").condition("userId", ids.retailUserId).one())
        const pages = asUser(users.identity, () =>
            [{}, {text: username}, {text: "nobody-by-this-name"}].map(find => page("Users/Sessions", find))
        )
        return {pages}
    },
    then({pages}) {
        pages.every(({status, errors}) => status == 200 && errors.length == 0)
        pages.map(({output}) => output.includes(visits.retail)) == [true, true, false]
    }
})

feature("the Retail operator signs a Retail user out, and is refused the shared identity's session and a Services identity", {
    when() {
        return asUser(users.identity, () => ({
            retail: page("Users/UserDetail/revokeSession", {userId: ids.retailUserId, sessionKey: visits.retail}, "html"),
            shared: refusal("ironstone.admin.ContextServices.check#Record", {
                recordType: "user",
                recordId: ids.sharedUserId,
                capability: "identityManage",
                accountWide: true
            }),
            sharedPage: page("Users/UserDetail/revokeSession", {userId: ids.sharedUserId, sessionKey: visits.shared}, "html"),
            other: page("Users/UserDetail", {userId: ids.otherUserId}),
            // Login as is ADMIN_LOGIN_AS's (impl-admin F24), which no Admin group holds
            loginAs: refusal("ironstone.admin.ContextServices.check#Record", {
                recordType: "user",
                recordId: ids.retailUserId,
                capability: "identityManage",
                loginAs: true
            }),
            reader: asUser(users.reader, () => refusal("mantle.party.IdentityServices.find#Users", {}))
        }))
    },
    then({retail, shared, sharedPage, other, loginAs, reader}) {
        retail.errors.length == 0
        sessionRow(visits.retail) == null
        shared.includes("IDENTITY_GLOBAL")
        sessionRow(visits.shared) != null
        other.output.includes("User not available") && !other.output.includes("Sessions and history")
        !other.output.includes("AdminUserChatter")
        loginAs.includes("ADMIN_LOGIN_AS")
        reader.includes("ADMIN_IDENTITY_VIEW")
    }
})

feature("a staff account refused for its username says so and leaves the Users list's organization filter alone", {
    when() {
        const username = system(() => ec.entity.find("moqui.security.UserAccount").condition("userId", ids.retailUserId).one()).username
        const answer = asUser(users.identity, () =>
            page(
                "Users/Users/createStaffAccount",
                {
                    firstName: "Spec",
                    lastName: "Refused",
                    emailAddress: "adm.users.refused@example.test",
                    username,
                    staffOrganizationPartyId: ids.organizationId,
                    relationshipTypeEnumId: "PrtEmployee",
                    bundleGroupIdList: "BOSS_USERS"
                },
                "tui"
            )
        )
        return {answer, shown: JSON.parse(answer.output)}
    },
    then({answer, shown}) {
        answer.errors.length == 0
        answer.output.includes("is already in use")
        !("organizationPartyId" in (shown.screenParameters || {}))
    }
})

feature("Login as is on the account's audit log, and answers with an address the browser loads, so the page is the other user's", {
    when() {
        login("john.doe")
        const target = system(() => ec.entity.find("moqui.security.UserAccount").condition("userId", ids.retailUserId).one()).username
        // the administrator confirmed who they are, which the login asks for
        system(() => invoke("org.moqui.sso.RecentAuthServices.reauthenticate#User", {password: "moqui"}))
        // as the shell asks
        const out = ec.screen.makeTest().rootScreen("component://mr-boss/screen/Admin.xml").header("Accept", "application/json")
            .render("Users/UserDetail/loginAs", {userId: ids.retailUserId}, "post")
        const now = ec.user.username
        login("john.doe")
        const audit = system(() => ec.entity.find("moqui.entity.EntityAuditLog").condition({changedEntityName: "moqui.security.UserAccount",
            changedFieldName: "loginAs", pkPrimaryValue: ids.retailUserId}).orderBy("-changedDate").list()[0])
        return {target, now, by: audit?.changedByUserId, said: audit?.newValueText, errors: (out.errorMessages || []).join("; "), answer: JSON.parse(String(out.output || "{}"))}
    },
    then({target, now, by, said, errors, answer}) {
        errors == ""
        now == target
        by == "EX_JOHN_DOE" && said == "Login as by john.doe"
        answer.redirectUrl.endsWith("/")
        answer.screenUrl == null
    }
})

feature("the Retail operator ends a public file link a Retail user made", {
    when() {
        const open = link()
        const ended = asUser(users.identity, () =>
            page("Users/UserDetail/endFileLinks", {userId: ids.retailUserId, shareId: linkId}, "html"))
        return {open, ended}
    },
    then({open, ended}) {
        open.revokedDate == null
        ended.errors.length == 0
        link().revokedDate != null
    }
})

feature("Revoke all access ends a Retail user's access after a recent sign-in and says how many of each kind ended", {
    when() {
        make("moqui.monitor.IngestKey", {ingestKeyId, userId: ids.retailUserId, source: "spec", createdDate: ec.user.nowTimestamp, revoked: "N"})
        const text = asUser(users.identity, () => {
            system(() => invoke("org.moqui.sso.RecentAuthServices.reauthenticate#User", {password: "moqui"}))
            ec.message.clearAll()
            const done = page("Users/UserDetail/revokeAccess", {userId: ids.retailUserId}, "html")
            return {errors: done.errors, messages: String(ec.message.messagesString || "")}
        })
        return {text, key: system(() => ec.entity.find("moqui.monitor.IngestKey").condition("ingestKeyId", ingestKeyId).one())}
    },
    then({text, key}) {
        text.errors.length == 0
        key.revoked == "Y"
        text.messages.includes("Access revoked: ") && text.messages.includes("Monitoring ingest keys 1")
    }
})

feature("scope follows the grant's organization filters: ADMIN by the active organization, the administrator every one (F65)", {
    when() {
        const check = () =>
            refusal("ironstone.admin.ContextServices.check#Record", {recordType: "user", recordId: ids.otherUserId})
        const palette = () =>
            Array.from(
                invoke("ironstone.admin.ContextServices.search#Records", {text: "Commerce Services", limit: 10}).rows || []
            ).map(row => row.recordId)
        const admin = asUser(users.system, () => {
            const none = check()
            ec.user.setPreference("ACTIVE_ORGANIZATION", ids.organizationId)
            try {
                return {none, retail: check()}
            } finally {
                ec.user.setPreference("ACTIVE_ORGANIZATION", null)
            }
        })
        return {
            admin,
            // the administrator's Users list (Mantle's find#Users under the area's MANTLE_ACTIVE_ORG grant) and palette
            list: asUser(users.admin, () => page("Users/Users", {text: "commerce.services"})),
            adminPalette: asUser(users.admin, palette),
            operatorPalette: asUser(users.identity, palette)
        }
    },
    then({admin, list, adminPalette, operatorPalette}) {
        admin.none == "" && admin.retail.includes("RECORD_UNAVAILABLE")
        list.errors.length == 0 && list.output.includes("Commerce Services manager")
        adminPalette.includes(ids.otherUserId) && !operatorPalette.includes(ids.otherUserId)
    }
})
