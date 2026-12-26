// What a person who leaves owns, asked of BOSS's own owners for a separation in People (ironstone.admin.LifecycleServices
// find#LeaverResources, which Mantle's read#LeaverResources calls as the system; impl-people P7, the owner's decision of 2026-12-26):
// recorded for a day already past, by Retail's HR officer, it lists the leaver's shared drive, report schedule and task as waiting
// steps, each owner asked in the login of an identity operator of Retail with nothing kept as that operator's own doing; what only
// Maintenance's staff may move waits too, whoever is asked, until it is moved; HR reads the
// kinds alone; the operator hands the drive and the tasks on though the person works nowhere any more. And whose assignments an
// operator reads and moves then: for 90 days, and only the kind a step waits for. Of a fixed term that ended while the person works on
// for Services, Retail's own things alone are handed on, and Retail's HR reads their kinds beside the employment. A third organization's
// operator, who administers no other, hands on what is theirs, and then the hand-over is done; ADMIN answers for the assignments, and
// for Services, which has no identity operator; whoever is asked answers for all of their organizations. The rules of the steps (a date
// changed, withdrawn, a rehire, a second organization, a disable) are Mantle's EmploymentLeaverThings.
// Run: ./moq test mr-boss --spec PeopleLeaverThings
const people = ec.resource.script("component://mr-boss/test/People/PeopleSpecLib.js")
const admin = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {ids, users, asUser, system, refusal, invoke} = admin
const L = "ironstone.admin.LifecycleServices."
const run = String(Date.now()).slice(-7)
const driveName = "Leaver plans " + run
const day = 86400000
const rows = (entityName, conditions) =>
    system(() => Array.from(ec.entity.find(entityName).condition(conditions).useCache(false).list()))
const one = (entityName, conditions) => rows(entityName, conditions)[0]
const make = (entityName, fields) => system(() => invoke("create#" + entityName, fields))
const steps = operationId =>
    rows("mantle.party.UserLifecycleOperationStep", {userLifecycleOperationId: operationId})
        .filter(step => ["transfer", "pause", "lookup"].includes(step.stepKind))
        .map(step => step.stepKind + " " + step.providerKey + " " + step.statusId.replace("Ulst", ""))
        .sort()
const step = (operationId, providerKey) =>
    rows("mantle.party.UserLifecycleOperationStep", {userLifecycleOperationId: operationId, providerKey, stepKind: "transfer"})[0]
// a person with an account, employed since long ago by each of the organizations: {partyId, userId, employmentIds}
const personAt = (firstName, organizationIds) =>
    system(() => {
        const username = "ppl." + firstName.toLowerCase() + "." + run
        const {partyId} = invoke("mantle.party.PartyServices.create#Person", {firstName, lastName: "Things " + run})
        const {userId} = invoke("mantle.party.PartyServices.create#PartyUserAccount", {
            partyId,
            username,
            emailAddress: username + "@example.com"
        })
        make("moqui.security.UserGroupMember", {userGroupId: "BOSS_USERS", userId, fromDate: 0})
        const employmentIds = organizationIds.map(
            toPartyId =>
                invoke("mantle.humanres.EmploymentServices.create#Employment", {
                    fromPartyId: partyId,
                    toPartyId,
                    fromDate: Date.now() - 900 * day
                }).partyRelationshipId
        )
        return {partyId, userId, username, employmentIds}
    })
// the first employment ended yesterday, as a fixed term's
const endTerm = ({employmentIds}) =>
    system(() =>
        invoke("mantle.humanres.EmploymentServices.update#Employment", {
            partyRelationshipId: employmentIds[0],
            thruDate: Date.now() - day
        })
    )
// or by a separation HR recorded for that day: the change
const separate = ({partyId, employmentIds}, organizationPartyId) =>
    system(() => {
        const effectiveDate = Date.now() - day
        invoke("update#mantle.party.PartyRelationship", {partyRelationshipId: employmentIds[0], thruDate: effectiveDate})
        return make("mantle.humanres.employment.EmploymentChange", {
            partyRelationshipId: employmentIds[0],
            partyId,
            organizationPartyId,
            changeKindEnumId: "EckSeparation",
            statusId: "EchApplied",
            effectiveDate,
            closeAccount: "Y",
            requestedByUserId: one("moqui.security.UserAccount", {username: people.users.hr}).userId,
            requestedDate: ec.user.nowTimestamp,
            appliedDate: ec.user.nowTimestamp
        }).employmentChangeId
    })
// a calendar of the organization that the person alone manages
const managed = ({userId}, ownerPartyId, calendarName) =>
    system(() => {
        const {calendarId} = make("mantle.work.calendar.Calendar", {
            calendarName: calendarName + " " + run,
            calendarKindEnumId: "CalkShared",
            ownerPartyId,
            createdDate: ec.user.nowTimestamp
        })
        make("mantle.work.calendar.CalendarShare", {calendarId, userId, permissionEnumId: "CalpManage", fromDate: 0})
        return calendarId
    })
const daily = who =>
    system(() => invoke("mantle.humanres.PeopleServices.apply#DueAssignments", {partyRelationshipIds: who.employmentIds}))
// each operation of the person's: its organization, kind, status and steps
const operationsOf = ({userId}) =>
    rows("mantle.party.UserLifecycleOperation", {userId}).map(row => ({
        operationId: row.userLifecycleOperationId,
        organizationPartyId: row.organizationPartyId,
        text: [row.kindEnumId, row.statusId, steps(row.userLifecycleOperationId).join()].join("|")
    }))
const at = (who, organizationPartyId) => operationsOf(who).filter(row => row.organizationPartyId === organizationPartyId)
const text = (who, organizationPartyId) =>
    at(who, organizationPartyId)
        .map(row => row.text)
        .join(" + ")
// a separation from the organization, its access end asked for, and the next day's job
const separatedFrom = (who, organizationPartyId) => {
    const employmentChangeId = separate(who, organizationPartyId)
    system(() => invoke("mantle.party.IdentityServices.request#AccessEnd", {employmentChangeId}))
    daily(who)
}
// a third organization and its identity operator
let third
let thirdOperator
let operatorId
let custodyId
let leaver
let operationId
let changeId

spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
        operatorId = one("moqui.security.UserAccount", {username: users.identity}).userId
        leaver = personAt("Lea", [ids.organizationId])
        const {partyId, userId} = leaver
        system(() => {
            make("moqui.resource.ResourceDrive", {
                driveId: "PPL_THINGS_" + run,
                driveName,
                driveKindEnumId: "RdkShared",
                rootLocation: "dbresource://drive/spec/PPL_THINGS_" + run,
                ownerUserId: userId,
                createdDate: ec.user.nowTimestamp
            })
            // a report that runs for the leaver
            make("moqui.screen.ScreenScheduled", {
                screenScheduledId: "PPL_THINGS_" + run,
                screenPath: "component://webroot/screen/webroot.xml",
                cronExpression: "0 0 6 1 1 ? 2099",
                userId,
                renderMode: "csv"
            })
            make("moqui.report.ReportSchedule", {
                screenScheduledId: "PPL_THINGS_" + run,
                reportOwnerUserId: userId,
                reportDefinitionId: "spec-leaver-report"
            })
            // a task of the operator's own that the leaver does: its owner may give it to someone else
            const operatorPartyId = one("moqui.security.UserAccount", {userId: operatorId}).partyId
            const {workEffortId} = make("mantle.work.effort.WorkEffort", {
                ownerPartyId: operatorPartyId,
                workEffortTypeEnumId: "WetTask",
                workEffortName: "Count the shelves " + run,
                statusId: "WeInProgress"
            })
            make("mantle.work.effort.WorkEffortParty", {
                workEffortId,
                partyId,
                roleTypeId: "Assignee",
                statusId: "WeptAssigned",
                fromDate: ec.user.nowTimestamp
            })
            // a tool they hold, which Maintenance's staff alone may give to someone else
            const {assetId} = make("mantle.product.asset.Asset", {
                assetTypeEnumId: "AstTpEquipment",
                assetName: "Leaver drill " + run,
                ownerPartyId: ids.organizationId
            })
            custodyId = make("mantle.product.asset.AssetPartyAssignment", {
                assetId,
                partyId,
                roleTypeId: "Custodian",
                fromDate: ec.user.nowTimestamp
            }).assetPartyAssignmentId
        })
        changeId = separate(leaver, ids.organizationId)
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        system(() => {
            ec.entity
                .find("moqui.resource.ResourceDrive")
                .condition("driveId", "PPL_THINGS_" + run)
                .deleteAll()
            for (const entityName of ["moqui.report.ReportSchedule", "moqui.screen.ScreenScheduled"])
                ec.entity
                    .find(entityName)
                    .condition("screenScheduledId", "PPL_THINGS_" + run)
                    .deleteAll()
        })
        ec.artifactExecution.enableAuthz()
    }
})

feature(
    "a separation HR records for a past day lists what the person owns, asked as the system with nothing written as the operator; HR reads the kinds alone",
    {
        when() {
            // of the two who could be asked: the identity operator and the administrator of Admin
            const askers = [operatorId, one("moqui.security.UserAccount", {username: users.admin}).userId]
            const count = entityName => askers.map(userId => rows(entityName, {userId}).length).join()
            const ofOperators = () => ({
                logins: count("moqui.security.UserLoginHistory"),
                visits: count("moqui.server.Visit"),
                // but for the change of their own task above, which is told on a worker and may come at any time
                told: rows("moqui.security.user.NotificationMessageUser", {userId: operatorId})
                    .map(
                        row =>
                            one("moqui.security.user.NotificationMessage", {notificationMessageId: row.notificationMessageId})
                                .topic
                    )
                    .filter(topic => topic !== "WorkItemChanged")
            })
            // signed in once before the count, as the spec itself signs in as them
            asUser(users.identity, () => null)
            const before = ofOperators()
            const ended = asUser(people.users.hr, () => invoke(L + "request#AccessEnd", {employmentChangeId: changeId}))
            operationId = ended.operationId
            const after = ofOperators()
            // the service's own check: Employee360 opens it to HR
            const changes = asUser(
                people.users.hr,
                () =>
                    invoke("mantle.humanres.PeopleServices.find#EmploymentChanges", {partyId: leaver.partyId, includeDone: true}),
                false
            )
            const hr = Array.from(changes.changes || []).find(row => row.employmentChangeId === changeId)
            return {before, after, hr, all: JSON.stringify(changes), found: steps(operationId)}
        },
        then({before, after, hr, all, found}) {
            found.join() ===
                "pause insights.schedules Scheduled,transfer commons.drives Waiting,transfer insights.schedules Waiting,transfer maintenance.assignments Waiting,transfer projects.assignments Waiting"
            after.logins === before.logins && after.visits === before.visits
            // the one notice that access waits for an operator
            after.told.slice(before.told.length).join() === "IdentityOperatorRequest"
            hr.resourcesWaitText ===
                "What they own waits for a new owner: Maintenance work and equipment, Open assignments, Report schedules, Shared drives"
            !all.includes(driveName)
        }
    }
)

feature(
    "equipment waits, named with who moves it, whether or not the operator who is asked may move it, until Maintenance has moved it",
    {
        when() {
            const groupId = "PPL_THINGS_MNT_" + run
            const lookAgain = () => {
                daily(leaver)
                const {resourceName, statusId, reasonCode} = step(operationId, "maintenance.assignments")
                return [resourceName, statusId, reasonCode].join("|")
            }
            const out = {recorded: step(operationId, "maintenance.assignments").resourceName}
            // whoever may be asked gets the right, and loses it again
            system(() => {
                invoke("create#moqui.security.UserGroup", {userGroupId: groupId, description: "Spec " + groupId})
                make("moqui.security.UserGroupPermission", {
                    userGroupId: groupId,
                    userPermissionId: "MAINTENANCE_RESOURCE_EDIT",
                    fromDate: 0
                })
            })
            const members = [operatorId, one("moqui.security.UserAccount", {username: users.admin}).userId].map(
                userId => make("moqui.security.UserGroupMember", {userGroupId: groupId, userId, fromDate: 0}).userGroupMemberId
            )
            out.mayMove = lookAgain()
            for (const userGroupMemberId of members)
                system(() => invoke("update#moqui.security.UserGroupMember", {userGroupMemberId, thruDate: ec.user.nowTimestamp}))
            out.mayNot = lookAgain()
            system(() =>
                invoke("update#mantle.product.asset.AssetPartyAssignment", {
                    assetPartyAssignmentId: custodyId,
                    thruDate: ec.user.nowTimestamp
                })
            )
            out.moved = lookAgain()
            return out
        },
        then({recorded, mayMove, mayNot, moved}) {
            const named = "Equipment held (1), moved in Maintenance by a Maintenance resource administrator"
            recorded === named
            mayMove === "Equipment held (1)|UlstWaiting|"
            mayNot === named + "|UlstWaiting|"
            moved === named + "|UlstSkipped|NOT_THEIRS"
        }
    }
)

feature(
    "the drive and the tasks of a person who works nowhere any more are handed on by the operator, whose right to move the tasks ends with the step",
    {
        when() {
            const tasks = {userId: leaver.userId}
            const move = kind =>
                asUser(users.identity, () =>
                    refusal(L + "transfer#Assignments", {
                        fromUserId: leaver.userId,
                        toUserId: ids.retailUserId,
                        assignmentKind: kind
                    })
                )
            const handOn = providerKey =>
                asUser(users.identity, () =>
                    invoke(L + "transfer#OwnedResource", {
                        operationId,
                        stepSeqId: step(operationId, providerKey).stepSeqId,
                        toUserId: ids.retailUserId
                    })
                )
            const out = {
                read: asUser(users.identity, () =>
                    Array.from(invoke(L + "find#Assignments", tasks).resourceList).map(row => row.resourceId)
                )
            }
            // a kind that no step waits for
            out.otherKind = move("requests")
            out.drive = handOn("commons.drives")
            out.tasks = handOn("projects.assignments")
            out.afterStep = move("tasks")
            // 90 days after the date the assignments are not read any more
            system(() =>
                invoke("update#mantle.party.UserLifecycleOperation", {
                    userLifecycleOperationId: operationId,
                    effectiveDate: Date.now() - 91 * day
                })
            )
            out.later = asUser(users.identity, () => refusal(L + "find#Assignments", tasks))
            return out
        },
        then(out) {
            out.read.join() === "tasks"
            out.otherKind.includes("RECORD_UNAVAILABLE")
            out.drive.applied === true
            one("moqui.resource.ResourceDrive", {driveId: "PPL_THINGS_" + run}).ownerUserId === ids.retailUserId
            out.tasks.applied === true
            out.afterStep.includes("RECORD_UNAVAILABLE")
            out.later.includes("RECORD_UNAVAILABLE")
        }
    }
)

feature(
    "a fixed term that ends while the person works on for Services hands on Retail's calendar alone, and Retail's HR reads its kind",
    {
        when() {
            const who = personAt("Tess", [ids.organizationId, ids.otherOrganizationId])
            endTerm(who)
            const own = managed(who, ids.organizationId, "Shop events")
            const other = managed(who, ids.otherOrganizationId, "Service events")
            const waitsText = username =>
                asUser(username, () => invoke("mantle.humanres.PeopleServices.get#Employee360", {partyId: who.partyId}), false)
                    .overview.employments.map(row => row.resourcesWaitText || "")
                    .join("")
            daily(who)
            daily(who)
            const made = rows("mantle.party.UserLifecycleOperation", {userId: who.userId})
            const [{userLifecycleOperationId, kindEnumId, organizationPartyId}] = made
            const out = {made: [made.length, kindEnumId, organizationPartyId, steps(userLifecycleOperationId).join()].join("|")}
            out.hr = waitsText(people.users.hr)
            const handed = asUser(users.identity, () =>
                invoke(L + "transfer#OwnedResource", {
                    operationId: userLifecycleOperationId,
                    stepSeqId: step(userLifecycleOperationId, "commons.calendars").stepSeqId,
                    toUserId: ids.retailUserId
                })
            )
            const managers = calendarId =>
                rows("mantle.work.calendar.CalendarShare", {calendarId, permissionEnumId: "CalpManage", thruDate: null})
                    .map(row => row.userId)
                    .join()
            out.handed = [handed.applied, managers(own) === ids.retailUserId, managers(other) === who.userId].join()
            out.hrAfter = waitsText(people.users.hr)
            // the owners name whose things the operator asked may not hand on
            login("john.doe")
            ec.user.logoutUser()
            const asked = system(() => invoke(L + "find#LeaverResources", {userId: who.userId, askUserIds: [operatorId]}))
            login("john.doe")
            out.others = Array.from(asked.otherOrganizationIdList).join()
            const {disabled, terminateDate} = one("moqui.security.UserAccount", {userId: who.userId})
            out.access = [
                disabled === "Y",
                terminateDate != null,
                rows("moqui.security.UserGroupMember", {userId: who.userId, thruDate: null}).length
            ].join()
            return out
        },
        then(out) {
            out.made === "1|UlkHandOver|" + ids.organizationId + "|transfer commons.calendars Waiting"
            out.hr === "What they own waits for a new owner: Shared calendars"
            out.handed === "true,true,true"
            out.hrAfter === ""
            out.others === ids.otherOrganizationId
            out.access === "false,false,1"
        }
    }
)

feature(
    "a third organization's hand-over is done once its calendar is handed on; where no operator reads the assignments of a person who works for others too, ADMIN is asked",
    {
        when() {
            third = "PPLT" + run
            // an organization with an operator of its own, who administers no other, and a colleague
            system(() => {
                make("mantle.party.Party", {partyId: third, partyTypeEnumId: "PtyOrganization", ownerPartyId: third})
                make("mantle.party.Organization", {partyId: third, organizationName: "Riverside Trust " + run})
                make("mantle.party.PartyRole", {partyId: third, roleTypeId: "OrgInternal"})
            })
            thirdOperator = personAt("Orla", [third])
            const colleague = personAt("Hugo", [third])
            for (const userGroupId of ["BOSS_ADMIN", "BOSS_ADMIN_IDENTITY"])
                make("moqui.security.UserGroupMember", {userGroupId, userId: thirdOperator.userId, fromDate: 0})
            // the demo users' password, as asUser signs in with
            system(() =>
                invoke("update#moqui.security.UserAccount", {
                    userId: thirdOperator.userId,
                    currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394",
                    passwordHashType: "SHA"
                })
            )
            const out = {}

            const una = personAt("Una", [ids.organizationId])
            managed(una, third, "Open days")
            separatedFrom(una, ids.organizationId)
            out.third = text(una, third)
            const [{operationId: thirdId}] = at(una, third)
            asUser(thirdOperator.username, () =>
                invoke(L + "transfer#OwnedResource", {
                    operationId: thirdId,
                    stepSeqId: step(thirdId, "commons.calendars").stepSeqId,
                    toUserId: colleague.userId
                })
            )
            daily(una)
            out.handedOn = text(una, third)
            out.told = rows("moqui.security.user.NotificationMessageUser", {userId: thirdOperator.userId})
                .map(row => one("moqui.security.user.NotificationMessage", {notificationMessageId: row.notificationMessageId}))
                .filter(row => row.topic === "IdentityOperatorRequest" && row.messageJson.includes(thirdId)).length

            // a fixed term with nothing to hand on
            const nils = personAt("Nils", [ids.organizationId, third])
            endTerm(nils)
            daily(nils)
            const [partyRelationshipId] = nils.employmentIds
            out.nothing = [
                operationsOf(nils).length,
                one("mantle.humanres.employment.Employment", {partyRelationshipId}).resourcesReadDate != null
            ].join()

            // a separation there of a person who works on for Retail
            const wim = personAt("Wim", [third, ids.organizationId])
            managed(wim, third, "Garden plan")
            separatedFrom(wim, third)
            out.worksOn = text(wim, third)

            // and Services, which has no identity operator
            const sol = personAt("Sol", [ids.otherOrganizationId])
            managed(sol, ids.otherOrganizationId, "Van plan")
            separatedFrom(sol, ids.otherOrganizationId)
            out.noOperator = text(sol, ids.otherOrganizationId)
            return out
        },
        then(out) {
            out.third === "UlkHandOver|UlopAttention|transfer commons.calendars Waiting"
            out.handedOn === "UlkHandOver|UlopCompleted|transfer commons.calendars Done"
            out.told === 1
            out.nothing === "0,true"
            out.worksOn === "UlkOrgRemoval|UlopAttention|transfer commons.calendars Waiting"
            out.noOperator === "UlkOrgRemoval|UlopAttention|transfer commons.calendars Waiting"
        }
    }
)

feature("whoever is asked answers for each of their organizations, also when they have chosen another one to work in", {
    when() {
        // the members of ADMIN, who answer for Services, and the third organization's operator, who works for Retail too
        make("mantle.party.PartyRelationship", {
            relationshipTypeEnumId: "PrtAgent",
            fromPartyId: thirdOperator.partyId,
            toPartyId: ids.organizationId,
            toRoleTypeId: "OrgInternal",
            fromDate: 0
        })
        const members = rows("moqui.security.UserGroupMember", {userGroupId: "ADMIN"}).map(row => row.userId)
        const choice = userId => ({userId, preferenceKey: "ACTIVE_ORGANIZATION"})
        const choosers = Array.from(new Set(members.concat(thirdOperator.userId)))
        const before = choosers.flatMap(userId => rows("moqui.security.UserPreference", choice(userId)).map(row => row.getMap()))
        const forget = () =>
            system(() =>
                choosers.forEach(userId => ec.entity.find("moqui.security.UserPreference").condition(choice(userId)).deleteAll())
            )
        forget()
        try {
            for (const userId of choosers)
                make("moqui.security.UserPreference", {...choice(userId), preferenceValue: ids.organizationId})
            const [kim, ola] = [personAt("Kim", [ids.otherOrganizationId]), personAt("Ola", [third])]
            managed(kim, ids.otherOrganizationId, "Bus plan")
            separatedFrom(kim, ids.otherOrganizationId)
            managed(ola, third, "Boat plan")
            separatedFrom(ola, third)
            return {ofAdmin: text(kim, ids.otherOrganizationId), ofOperator: text(ola, third)}
        } finally {
            forget()
            for (const fields of before) make("moqui.security.UserPreference", fields)
        }
    },
    then({ofAdmin, ofOperator}) {
        ofAdmin === "UlkOrgRemoval|UlopAttention|transfer commons.calendars Waiting"
        ofOperator === ofAdmin
    }
})

feature("the owners are asked for a separation by the system alone: an operator who calls it is refused", {
    when() {
        const message = asUser(users.identity, () =>
            system(() => refusal(L + "find#LeaverResources", {userId: leaver.userId, askUserIds: [operatorId]}))
        )
        return {message}
    },
    then({message}) {
        message.includes("SYSTEM_ONLY")
    }
})
