// Lifecycle and offboarding in Admin (impl-admin P6; design-admin §4.1 Offboarding, §4 UserDetail LifecycleActions, LifecycleDetail,
// §14 Lifecycle participant): the Retail identity operator confirms a disable on UserDetail (startLifecycle, through
// LifecycleServices' participants), which revokes the account's access at once and leaves the shared drive it owned waiting for a
// new owner; LifecycleDetail's one qvt render (the request, the steps, Transfer on the waiting drive); and TransferOwnership's rule
// (transfer#OwnedResource): a step naming another service than its participant registered is refused, a new owner outside the
// operator's organizations is refused alike, and a Retail colleague takes the drive through the framework's owner change.
// Mantle's rules are Mantle's UserLifecycle, the owners' the framework's ResourceOwners and Mantle's ContactBooks; the "usable
// when" is the acceptance AdminLifecycleUsable. A step's owner service runs under its own authorization (F-P6-1): an operator through
// Mantle's identity services alone is refused Admin's assignments transfer.
// Run: ./moq test mr-boss --spec Admin/AdminLifecycle
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page} = lib
const run = String(Date.now()).slice(-7)
const driveId = "ADM_LIFE_DRIVE_" + run
let leaverId
let operationId

const one = (entityName, conditions) => system(() => ec.entity.find(entityName).condition(conditions).one())
const steps = () =>
    system(() =>
        Array.from(ec.entity.find("mantle.party.UserLifecycleOperationStep").condition("userLifecycleOperationId", operationId).list())
    ).sort((a, b) => a.stepSeqId.localeCompare(b.stepSeqId))

spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
        system(() => {
            const partyId = ec.service
                .sync()
                .name("mantle.party.PartyServices.create#Person")
                .parameters({firstName: "Lena", lastName: "Leaver " + run})
                .call().partyId
            leaverId = ec.service
                .sync()
                .name("mantle.party.PartyServices.create#PartyUserAccount")
                .parameters({partyId, username: "adm.leaver." + run, emailAddress: "adm.leaver." + run + "@example.com"})
                .call().userId
            const make = (entityName, fields) => {
                const row = ec.entity.makeValue(entityName)
                row.setFields(fields, true, null, null)
                row.create()
            }
            make("mantle.party.PartyRelationship", {
                partyRelationshipId: "ADM_LIFE_REL_" + run,
                relationshipTypeEnumId: "PrtEmployee",
                fromPartyId: partyId,
                toPartyId: ids.organizationId,
                toRoleTypeId: "OrgInternal",
                fromDate: ec.user.nowTimestamp
            })
            make("moqui.security.UserGroupMember", {userGroupId: "BOSS_USERS", userId: leaverId, fromDate: ec.user.nowTimestamp})
            make("moqui.resource.ResourceDrive", {
                driveId,
                driveName: "Leaver handbook " + run,
                driveKindEnumId: "RdkShared",
                rootLocation: "dbresource://drive/spec/" + driveId,
                ownerUserId: leaverId,
                createdDate: ec.user.nowTimestamp
            })
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        system(() => ec.entity.find("moqui.resource.ResourceDrive").condition("driveId", driveId).deleteAll())
        ec.artifactExecution.enableAuthz()
    }
})

feature("the operator confirms a disable: access revoked at once, the shared drive it owned waiting for a new owner", {
    when() {
        const preview = asUser(users.identity, () =>
            invoke("ironstone.admin.LifecycleServices.find#OwnedResources", {userId: leaverId})
        )
        const disable = operationKey =>
            page("Users/UserDetail/startLifecycle", {userId: leaverId, kind: "disable", reason: "Left Retail", operationKey}, "html")
        const bulk = () => page("Users/Users/bulkDisable", {userIds: leaverId, reason: "Left Retail"}, "html")
        // with no recent sign-in: refused by the page's own answer, on which its form asks who the user is, not by a thrown error
        const stale = asUser(users.identity, () => {
            for (const username of ["john.doe", users.identity]) ec.user.internalLoginUser(username)
            return [disable("ADM-LIFE-STALE-" + run), bulk()]
        })
        const open = one("moqui.security.UserAccount", {userId: leaverId}).disabled
        const confirmed = asUser(users.identity, () => disable("ADM-LIFE-" + run))
        operationId = one("mantle.party.UserLifecycleOperation", {operationKey: "ADM-LIFE-" + run})?.userLifecycleOperationId
        return {preview, stale, open, confirmed}
    },
    then({preview, stale, open, confirmed}) {
        stale.every(({status, errors}) => status == 302 && errors.join() == "Confirm it is you: sign in again to do this")
        open != "Y"
        const drives = preview.participantList.find(row => row.participantKey == "commons.drives")
        drives.state == "ready" && drives.resourceList.map(row => row.resourceId).join() == driveId
        confirmed.errors.length == 0 && operationId != null
        const account = one("moqui.security.UserAccount", {userId: leaverId})
        account.disabled == "Y" && account.disabledDateTime == null
        // the drive waits for a new owner; Insights' participants paused the report schedules and the alert rules the leaver
        // owns (none here)
        steps()
            .map(step => step.stepKind + ":" + step.statusId)
            .join() == "revokeAccess:UlstDone,disableAccount:UlstDone,transfer:UlstWaiting,pause:UlstDone,pause:UlstDone"
        steps()[2].resourceId == driveId
    }
})

feature("a person with another open account keeps what is theirs as one is disabled, and hands on what the account owns", {
    when() {
        const twin = system(() => {
            const make = (name, parameters) => ec.service.sync().name(name).parameters(parameters).call()
            const {partyId} = make("mantle.party.PartyServices.create#Person", {firstName: "Tove", lastName: "Twin " + run})
            const [userId] = ["one", "two"].map(name => {
                const username = "adm.twin." + name + "." + run
                return make("mantle.party.PartyServices.create#PartyUserAccount", {partyId, username, emailAddress: username + "@example.com"}).userId
            })
            const fromDate = ec.user.nowTimestamp
            make("create#mantle.party.PartyRelationship", {
                relationshipTypeEnumId: "PrtEmployee",
                fromPartyId: partyId,
                toPartyId: ids.organizationId,
                toRoleTypeId: "OrgInternal",
                fromDate
            })
            const {calendarId} = make("create#mantle.work.calendar.Calendar", {
                calendarName: "Twin plans",
                calendarKindEnumId: "CalkShared",
                ownerPartyId: partyId,
                createdDate: fromDate
            })
            make("create#mantle.work.calendar.CalendarShare", {calendarId, userGroupId: "BOSS_USERS", permissionEnumId: "CalpView", fromDate})
            return userId
        })
        const owned = kind =>
            asUser(users.identity, () => invoke("ironstone.admin.LifecycleServices.find#OwnedResources", {userId: twin, kind}))
        const calendars = out =>
            out.participantList.find(row => row.participantKey === "commons.calendars").resourceList.map(row => row.resourceName).join()
        const [disable, removal] = [owned("disable"), owned("removeOrganization")]
        return {disable: [calendars(disable), disable.keptCount], removal: [calendars(removal), removal.keptCount]}
    },
    then({disable, removal}) {
        disable == ["", 1]
        removal == ["Twin plans", 0]
    }
})

feature("LifecycleDetail shows the request and its steps, with Transfer on the waiting drive", {
    when() {
        return asUser(users.identity, () => page("Users/LifecycleDetail", {operationId}))
    },
    then({status, output, errors}) {
        status == 200
        errors.length == 0
        output.includes("Disable: Lena Leaver")
        output.includes("Left Retail")
        output.includes("Account disabled") && output.includes("Shared drives: Leaver handbook")
        output.includes("Waiting for a new owner")
        // with a reason for the operator to give
        output.split("'moquiFormName':'TransferOwnership'")[1].split("}")[0].includes("'reason':''")
    }
})

feature(
    "TransferOwnership: a step naming another service is refused, so is a new owner outside Retail; a Retail colleague takes it",
    {
        when() {
            const waiting = steps().find(step => step.stepKind == "transfer")
            // a step whose service is not what its participant registered (a forged or stale row)
            system(() => {
                const forged = ec.entity.makeValue("mantle.party.UserLifecycleOperationStep")
                forged.setFields(
                    Object.assign({}, waiting.getMap ? waiting.getMap() : waiting, {
                        stepSeqId: "90",
                        actionService: "mantle.work.CalendarServices.transfer#CalendarOwner",
                        resourceParameter: "calendarId",
                        lastUpdatedStamp: null
                    }),
                    true,
                    null,
                    null
                )
                forged.create()
            })
            const transfer = (stepSeqId, toUserId) =>
                asUser(users.identity, () =>
                    refusal("ironstone.admin.LifecycleServices.transfer#OwnedResource", {operationId, stepSeqId, toUserId})
                )
            const moved = asUser(users.identity, () =>
                invoke("ironstone.admin.LifecycleServices.transfer#OwnedResource", {
                    operationId,
                    stepSeqId: waiting.stepSeqId,
                    toUserId: ids.retailUserId,
                    reason: "Team lead"
                })
            )
            return {
                forged: asUser(users.identity, () =>
                    invoke("ironstone.admin.LifecycleServices.transfer#OwnedResource", {
                        operationId,
                        stepSeqId: "90",
                        toUserId: ids.retailUserId
                    })
                ),
                outside: transfer(waiting.stepSeqId, ids.otherUserId),
                moved
            }
        },
        then({forged, outside, moved}) {
            forged.applied == false && forged.reasonCode == "NOT_REGISTERED"
            outside.includes("RECORD_UNAVAILABLE")
            moved.applied == true
            one("moqui.resource.ResourceDrive", {driveId}).ownerUserId == ids.retailUserId
            steps().find(step => step.stepSeqId != "90" && step.stepKind == "transfer").toUserId == ids.retailUserId
        }
    }
)

feature(
    "a step's owner service runs under its own authorization: an identity operator without Admin is refused Projects' transfer",
    {
        when() {
            // an operator of Retail through Mantle's identity services alone (ADMIN_IDENTITY_*, no Admin group), and a waiting step
            // naming Admin's assignments transfer, which only Admin's own grant authorizes
            const username = "adm.lcop." + run
            system(() => {
                const partyId = invoke("mantle.party.PartyServices.create#Person", {
                    firstName: "Lif",
                    lastName: "Operator " + run
                }).partyId
                const userId = invoke("mantle.party.PartyServices.create#PartyUserAccount", {
                    partyId,
                    username,
                    emailAddress: username + "@example.com"
                }).userId
                const make = (entityName, fields) => {
                    const row = ec.entity.makeValue(entityName)
                    row.setFields(fields, true, null, null)
                    row.create()
                }
                make("mantle.party.PartyRelationship", {
                    partyRelationshipId: "ADM_LIFE_OPREL_" + run,
                    relationshipTypeEnumId: "PrtEmployee",
                    fromPartyId: partyId,
                    toPartyId: ids.organizationId,
                    toRoleTypeId: "OrgInternal",
                    fromDate: ec.user.nowTimestamp
                })
                make("moqui.security.UserGroup", {userGroupId: "SPEC_ADM_LCOP_" + run, description: "Spec lifecycle operator"})
                for (const userPermissionId of ["ADMIN_IDENTITY_VIEW", "ADMIN_IDENTITY_MANAGE"])
                    make("moqui.security.UserGroupPermission", {
                        userGroupId: "SPEC_ADM_LCOP_" + run,
                        userPermissionId,
                        fromDate: 0
                    })
                make("moqui.security.UserGroupMember", {
                    userGroupId: "SPEC_ADM_LCOP_" + run,
                    userId,
                    fromDate: ec.user.nowTimestamp
                })
                make("mantle.party.UserLifecycleOperationStep", {
                    userLifecycleOperationId: operationId,
                    stepSeqId: "91",
                    stepKind: "transfer",
                    providerKey: "projects.assignments",
                    actionService: "ironstone.admin.LifecycleServices.transfer#Assignments",
                    resourceParameter: "assignmentKind",
                    resourceId: "tasks",
                    statusId: "UlstWaiting",
                    attemptCount: 0
                })
            })
            ec.user.internalLoginUser(username)
            const wasDisabled = ec.artifactExecution.authzDisabled()
            ec.artifactExecution.enableAuthz()
            try {
                return invoke("mantle.party.IdentityServices.retry#LifecycleStep", {
                    operationId,
                    stepSeqId: "91",
                    toUserId: ids.retailUserId
                })
            } finally {
                ec.message.clearErrors()
                if (wasDisabled) ec.artifactExecution.disableAuthz()
                login("john.doe")
            }
        },
        then(out) {
            out.applied == false && out.reason.includes("not authorized") && out.reason.includes("transfer#Assignments")
            !out.reason.startsWith("Error: ")
            steps().find(step => step.stepSeqId == "91").statusId == "UlstFailed"
        }
    }
)
