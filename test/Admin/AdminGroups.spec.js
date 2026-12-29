// Groups and grants in Admin (impl-admin P3; design-admin §5 GroupDetail, §1.1): GroupDetail's one qvt render (a custom group's
// members in scope, its sealed grant marked, and the effective change of a bundle grant before it is applied), and a delegated
// access administrator (admin.delegate: ADMIN_ACCESS_MANAGE through a custom group, not in BOSS_ADMIN_ACCESS) changing a member
// within a registered bundle: a Retail user added from a date through GroupDetail's transition and ended, kept on record; a
// Services user refused as outside the organizations administered and counted, never named; a privileged group refused with
// its reason. Groups and GroupDetail are over the framework's System › Access screens (mr-moqui plans/archive/Admin-Screens-Down.md): a
// transition of their instance administrator's part (a group created or changed directly, a permission of any id granted) is
// not on Admin's route, for the access administrator and for ADMIN. The framework's rules (sealed grants, privileged groups,
// unregistered bundles, the administration path, revisions) are the framework's AdminAccessServices; the "usable when" walk is
// the acceptance AdminGroupsWalk. An administrator of all organizations changes the groups of, and signs in as, a person who works
// for two of them; an administrator of one, their own people's.
// Run: ./moq test mr-boss --spec Admin/AdminGroups
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page} = lib
const access = "org.moqui.admin.AccessServices."
const context = "ironstone.admin.ContextServices."
const bundleId = "BOSS_PURCHASING_BUYER"
const directGroupId = "SPEC_ADM_GROUP_DIRECT"
const outsideGroupId = "SPEC_ADM_OUTSIDE"
const outsideIds = ["SPEC_ADM_OUTSIDE1", "SPEC_ADM_OUTSIDE2", "SPEC_ADM_OUTSIDE3"]
const memberRows = userId =>
    system(() => Array.from(ec.entity.find("moqui.security.UserGroupMember").condition({userGroupId: bundleId, userId}).list()))
const find = (entityName, conditions) => ec.entity.find(entityName).condition(conditions).disableAuthz()

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        system(() => {
            for (const userId of [ids.retailUserId, ids.sharedUserId])
                find("moqui.security.UserGroupMember", {userGroupId: bundleId, userId}).deleteAll()
            find("moqui.security.UserGroupPermission", {userGroupId: bundleId, userPermissionId: "SPEC_ADM_DIRECT"}).deleteAll()
            find("moqui.security.UserGroup", {userGroupId: directGroupId}).deleteAll()
            // the group for people from outside, so that no other spec finds it offered
            for (const entityName of ["UserGroupMember", "UserGroupPermission", "CapabilityBundle", "UserGroup"])
                find("moqui.security." + entityName, {userGroupId: outsideGroupId}).deleteAll()
        })
        ec.artifactExecution.enableAuthz()
    }
})

feature(
    "GroupDetail shows a custom group's members in scope, its sealed grant and a bundle grant's effect before it is applied",
    {
        when() {
            return asUser(users.access, () =>
                page("Access/GroupDetail", {
                    userGroupId: ids.delegateGroupId,
                    grantAction: "add",
                    grantBundleGroupId: bundleId
                })
            )
        },
        then({status, output, errors}) {
            status == 200
            errors.length == 0
            output.includes("Delegated access administrators")
            output.includes("Sealed grants: ADMIN_ACCESS_MANAGE")
            output.includes("Admin Delegated access administrator")
            // the preview of the Purchasing buyer bundle on the custom group: grants added, and the Apply form at its revision
            output.includes("grant(s) added")
            output.includes("PURCHASE_ORDER_EDIT")
            output.includes("ApplyGrants")
        }
    }
)

feature(
    "a delegated access administrator changes a member within a registered bundle; nothing is changed directly through Admin",
    {
        when() {
            const delegate = asUser(users.delegate, () => {
                // through GroupDetail's transition: the Admin member check, then the framework's store#Membership
                const added = lib.page(
                    "Access/GroupDetail/addMember",
                    {userGroupId: bundleId, memberUserId: ids.retailUserId, reason: "Buyer cover"},
                    "html"
                )
                const rows = memberRows(ids.retailUserId)
                const member = rows.find(row => !row.thruDate)
                const outside = refusal(context + "check#Record", {
                    recordType: "member",
                    recordId: ids.otherUserId,
                    capability: "accessManage"
                })
                const privileged = invoke(access + "store#Membership", {userGroupId: ids.backupGroupId, userId: ids.retailUserId})
                const memberScope = invoke(context + "get#MemberScope", {userIds: [ids.retailUserId, ids.otherUserId]})
                // a page of the choice, searched for both users (commerce.manager and commerce.services): the first page of an
                // empty term holds the first of whatever staff the other specs add, by name
                const options = invoke(context + "get#Choices", {
                    choice: "members",
                    term: "commerce.",
                    selected: ids.otherUserId
                }).options.map(row => row.value)
                const ended = member
                    ? invoke(access + "end#Membership", {
                          userGroupId: bundleId,
                          userId: ids.retailUserId,
                          fromDate: member.fromDate,
                          expectedRevision: invoke(access + "get#Group", {userGroupId: bundleId}).members.find(
                              row => row.userId === ids.retailUserId && !row.ended
                          ).revision,
                          reason: "Cover over"
                      })
                    : {}
                return {added, member, outside, privileged, memberScope, options, ended}
            })
            // the System screens' own transitions for an instance administrator (a group's record changed directly, a permission of
            // any id granted, a group of any id created) are not taken in here, so they do not exist on Admin's route: for the
            // access administrator, whose area grant is an inheritable always-allow, and for ADMIN
            const description = () => system(() => find("moqui.security.UserGroup", {userGroupId: bundleId}).one().description)
            const before = description()
            for (const user of [users.access, users.system])
                asUser(user, () => {
                    page(
                        "Access/GroupDetail/updateUserGroup",
                        {userGroupId: bundleId, description: "Spec: changed directly"},
                        "html"
                    )
                    page(
                        "Access/GroupDetail/createUserGroupPermission",
                        {userGroupId: bundleId, userPermissionId: "SPEC_ADM_DIRECT", fromDate: String(Date.now())},
                        "html"
                    )
                    page(
                        "Access/Groups/createUserGroup",
                        {userGroupId: directGroupId, description: "Spec: created directly"},
                        "html"
                    )
                })
            const direct = system(() => ({
                unchanged: description() === before,
                grants: find("moqui.security.UserGroupPermission", {
                    userGroupId: bundleId,
                    userPermissionId: "SPEC_ADM_DIRECT"
                }).count(),
                groups: find("moqui.security.UserGroup", {userGroupId: directGroupId}).count()
            }))
            return Object.assign(delegate, {after: memberRows(ids.retailUserId), direct})
        },
        then({added, member, outside, privileged, memberScope, options, ended, after, direct}) {
            added.errors.length == 0
            member != null
            outside.includes("RECORD_UNAVAILABLE")
            privileged.applied == false && privileged.reasonCode == "PRIVILEGED_GROUP" && privileged.reason.includes("privileged")
            memberScope.inScopeUserIds.includes(ids.retailUserId) && memberScope.outsideCount == 1
            options.includes(ids.retailUserId) && !options.includes(ids.otherUserId)
            ended.applied == true
            // ended and kept: the row stays with its end date
            after.length == 1 && after[0].thruDate != null
            direct.unchanged == true && direct.grants == 0 && direct.groups == 0
        }
    }
)

feature("a person of two organizations is an administrator's of both: groups given and ended, and signed in as; one of a single organization, its administrator's", {
    when() {
        // added on the page given (the delegated administrator has the groups', not the users'), ended on the group's
        const change = (user, userId, addPage, addTo) =>
            asUser(user, () => {
                const added = page(addPage, {userGroupId: bundleId, ...addTo, reason: "Cover"}, "html").errors
                const member = memberRows(userId).find(row => !row.thruDate)
                const revision = invoke(access + "get#Group", {userGroupId: bundleId}).members.find(
                    row => row.userId === userId && !row.ended
                )?.revision
                const ended = page(
                    "Access/GroupDetail/endMember",
                    {
                        userGroupId: bundleId,
                        memberUserId: userId,
                        userGroupMemberId: member?.userGroupMemberId,
                        expectedRevision: revision,
                        reason: "Cover over"
                    },
                    "html"
                ).errors
                const row = member && memberRows(userId).find(row => row.userGroupMemberId === member.userGroupMemberId)
                return [added.length, !!member, ended.length, row?.thruDate != null].join(",")
            })
        const loginAs = recordId =>
            refusal(context + "check#Record", {recordType: "user", recordId, capability: "identityManage", loginAs: true})
        const scope = user =>
            asUser(user, () => invoke(context + "get#MemberScope", {userIds: [ids.retailUserId, ids.sharedUserId]}))
        return {
            shared: change(users.system, ids.sharedUserId, "Users/UserDetail/addMembership", {userId: ids.sharedUserId}),
            own: change(users.delegate, ids.retailUserId, "Access/GroupDetail/addMember", {memberUserId: ids.retailUserId}),
            loginAs: asUser(users.system, () => loginAs(ids.sharedUserId) + loginAs(ids.retailUserId)),
            adminScope: scope(users.system),
            delegateScope: scope(users.delegate)
        }
    },
    then({shared, own, loginAs, adminScope, delegateScope}) {
        shared == "0,true,0,true"
        own == "0,true,0,true"
        loginAs == ""
        adminScope.inScopeUserIds.length == 2 && adminScope.needGlobalUserIds.length == 0
        // the page says of whom one organization's administrator needs the permission
        delegateScope.inScopeUserIds.length == 2 && delegateScope.needGlobalUserIds.join() == ids.sharedUserId
    }
})

// SEC-BOS-84: an app's every-organization grant is protected, so the access administrator of one organization
// (admin.access, Retail) gives no membership of an app administrator group that carries one, their own account's included, nor
// grants one to a group; the same membership of a People bundle without one is given
feature("an access administrator of one organization gives no every-organization reach, by a membership or a grant", {
    when() {
        const result = asUser(users.access, () => {
            const self = invoke(access + "store#Membership", {userGroupId: "BOSS_PEOPLE_ADMIN", userId: "BOSS_ADM_ACCESS", reason: "Spec"})
            const other = invoke(access + "store#Membership", {userGroupId: "BOSS_SALES_ADMIN", userId: ids.retailUserId, reason: "Spec"})
            const plain = invoke(access + "store#Membership", {userGroupId: "BOSS_PEOPLE_READ", userId: "BOSS_ADM_ACCESS", reason: "Spec"})
            const grant = invoke(access + "preview#Grants", {
                userGroupId: ids.delegateGroupId,
                grantList: [{action: "add", bundleGroupId: "BOSS_PEOPLE_ADMIN", artifactGroupId: "BOSS_PEOPLE"}]
            })
            return {self, other, plain, grant}
        })
        // ADMIN holds each of them: it gives the same membership, and invites into the group (Mantle's Invitations.js)
        const admin = asUser(users.system, () => ({
            member: invoke(access + "store#Membership", {userGroupId: "BOSS_PEOPLE_ADMIN", userId: ids.retailUserId, reason: "Spec"}),
            invited: invoke("mantle.party.IdentityServices.invite#User", {emailAddress: "adm.sealed." + Date.now() + "@example.com",
                firstName: "Sealed", lastName: "Invite", organizationPartyId: ids.organizationId, bundleGroupIdList: ["BOSS_PEOPLE_ADMIN"]})
        }))
        Object.assign(result, {admin})
        system(() => {
            find("moqui.security.UserGroupMember", {userGroupId: "BOSS_PEOPLE_ADMIN", userId: ids.retailUserId}).deleteAll()
            if (admin.invited?.invitationId) {
                find("mantle.party.UserInvitationGroup", {userInvitationId: admin.invited.invitationId}).deleteAll()
                find("mantle.party.UserInvitation", {userInvitationId: admin.invited.invitationId}).deleteAll()
            }
            find("moqui.security.UserGroupMember", {userGroupId: "BOSS_PEOPLE_READ", userId: "BOSS_ADM_ACCESS"}).deleteAll()
            find("moqui.security.UserGroupMember", {userGroupId: "BOSS_PEOPLE_ADMIN", userId: "BOSS_ADM_ACCESS"}).deleteAll()
            find("moqui.security.UserGroupMember", {userGroupId: "BOSS_SALES_ADMIN", userId: ids.retailUserId}).deleteAll()
        })
        return result
    },
    then({self, other, plain, grant, admin}) {
        self.applied == false && self.reasonCode == "SEALED_GRANT" && self.reason.includes("BOSS_PEOPLE_ADMIN")
        other.applied == false && other.reasonCode == "SEALED_GRANT"
        plain.applied == true
        grant.allowed == false
        grant.changeList.some(change => change.id == "BOSS_PEOPLE" && change.reasonCode == "UNREGISTERED_GRANT")
        admin.member.applied == true
        admin.invited.applied == true
    }
})

// F129 (P19): a screen's read keeps a refusal's reason, which a service-call with ignore-error clears; an error that is not a
// refusal shows only the screen's own words
feature("a screen's refused read is shown as its reason, and any other failure as the screen's own words", {
    when() {
        const calls = ec.resource.script("component://framework/service/org/moqui/admin/AdminCalls.js")
        return {
            refused: asUser(users.identity, () => calls.read(access + "find#Groups", {}, "The groups are not available to you.")),
            allowed: asUser(users.access, () => calls.read(access + "find#Groups", {}, "The groups are not available to you.")),
            broken: asUser(users.access, () => calls.read(access + "get#Group", {}, "Group is not available.")),
            // an exception's text with a prefix like a code is never shown as a reason (review)
            exceptions: [
                "error returned from database: ERROR: relation \"user_account\" does not exist",
                "URL: http://10.0.0.5:8080/internal refused",
                "RECORD_UNAVAILABLE: " + "x".repeat(400)
            ].map(text => calls.reasonOf(text)),
            coded: calls.reasonOf("Error: RECORD_UNAVAILABLE: Group G is not available"),
            errorsAfter: ec.message.hasError()
        }
    },
    then({refused, allowed, broken, exceptions, coded, errorsAfter}) {
        exceptions.every(reason => reason == null)
        coded == "Group G is not available"
        refused.out == null
        refused.failure.includes("ADMIN_ACCESS_VIEW")
        !refused.failure.includes("PERMISSION_DENIED")
        allowed.failure == null
        allowed.out.groupList.length > 0
        broken.failure == "Group is not available."
        errorsAfter == false
    }
})

feature("a group for people from outside is given to a customer's account, by an instance administrator, and proposed for no staff", {
    when() {
        const make = (entity, fields) => ec.entity.makeValue(entity).setAll(fields).createOrUpdate()
        const choices = (user, parameters) =>
            asUser(user, () => invoke(context + "get#Choices", {term: "", ...parameters}).options)
        // by the page's transition, with the parameters that its drop-down has
        const detail = (user, userGroupId) => asUser(user, () => page("Access/GroupDetail", {userGroupId})).output
        const asks = output => JSON.parse(/GroupDetail\/choices"[^>]*:options-parameters="([^"]*)"/.exec(output)[1].replaceAll("'", '"'))
        const members = (user, parameters, term) =>
            JSON.parse(asUser(user, () => page("Access/GroupDetail/choices", {...parameters, term})).output)
        system(() => {
            make("moqui.security.UserGroup", {userGroupId: outsideGroupId, description: "Spec: from outside"})
            make("moqui.security.CapabilityBundle", {userGroupId: outsideGroupId, appName: "Spec", description: "Spec visitors", scopeDependency: "an address verified first"})
            make("moqui.security.UserGroupPermission", {
                ...{userGroupPermissionId: outsideGroupId, userGroupId: outsideGroupId, userPermissionId: "EXTERNAL_USER"},
                fromDate: ec.user.nowTimestamp
            })
            for (const id of outsideIds) {
                // the last one as the public site's Register page makes it, with no person yet
                const partyId = id === outsideIds[2] ? null : id
                if (partyId) make("mantle.party.Party", {partyId, partyTypeEnumId: "PtyPerson"})
                make("moqui.security.UserAccount", {userId: id, username: id.toLowerCase(), partyId, userFullName: "Spec " + id, emailAddress: id + "@example.com"})
            }
            make("moqui.security.public.VerifiedAddress", {userId: outsideIds[0], emailAddress: outsideIds[0] + "@example.com", verifiedDate: ec.user.nowTimestamp})
        })
        const [shown, delegateShown] = [users.system, users.access].map(user => detail(user, outsideGroupId))
        const asked = asks(shown)
        const offered = bundleChoice => choices(users.system, {choice: bundleChoice}).map(row => row.value)
        return {
            customers: members(users.system, asked, "spec_adm_outside").map(row => row.label),
            untyped: members(users.system, asked, "").length,
            staff: members(users.system, asked, "commerce.").length,
            delegate: members(users.access, asked, "spec_adm_outside").length,
            other: members(users.system, {...asked, userGroupId: bundleId}, "commerce.").length,
            proposed: ["bundles", "invitationBundles"].map(choice => [offered(choice).includes(outsideGroupId), offered(choice).includes(bundleId)].join()),
            asked: asked.userGroupId,
            // the page of the group says what is still checked and what to type, and tells who may not add anybody why
            shown: ["an address verified first", "Type a part of the customer"].filter(text => shown.includes(text)).length,
            closed: [shown, delegateShown].map(output => output.includes("which only an instance administrator")),
            added: asUser(users.system, () => {
                page("Access/GroupDetail/addMember", {userGroupId: outsideGroupId, memberUserId: outsideIds[0]}, "html")
                return system(() => find("moqui.security.UserGroupMember", {userGroupId: outsideGroupId, userId: outsideIds[0]}).count())
            }),
            staffAdded: asUser(users.system, () => page("Access/GroupDetail/addMember", {userGroupId: outsideGroupId, memberUserId: "EX_JOHN_DOE"}, "html")).errors.join(),
            refused: asUser(users.access, () => refusal(context + "check#Record", {recordType: "member", recordId: outsideIds[1], capability: "accessManage"}))
        }
    },
    then({customers, untyped, staff, delegate, other, proposed, asked, shown, closed, added, staffAdded, refused}) {
        assert.deepEqual(customers.sort(), [
            "Spec SPEC_ADM_OUTSIDE1 (spec_adm_outside1)",
            "Spec SPEC_ADM_OUTSIDE2 (spec_adm_outside2) · address not verified",
            "Spec SPEC_ADM_OUTSIDE3 (spec_adm_outside3) · address not verified"
        ])
        assert.deepEqual([untyped, staff, delegate], [0, 0, 0])
        other > 0
        assert.deepEqual(proposed, ["false,true", "false,true"])
        asked == outsideGroupId
        shown == 2
        assert.deepEqual(closed, [false, true])
        added == 1
        // the reason alone, with no "Error: " of a script before it
        staffAdded.startsWith("John Doe works for an organization here")
        refused.includes("RECORD_UNAVAILABLE")
    }
})
