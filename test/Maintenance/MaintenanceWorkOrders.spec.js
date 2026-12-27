// Maintenance work orders in BOSS (impl-maintenance P3; design-maintenance §3, §1.2, §13.3): WorkOrderDetail's one qvt render (its
// Time tab, as the technician assigned to the work: the work order, their own time and no team total) and WorkOrders' one qvt
// render (the list as a planner, with its saved finds and New work order); Commons' task check and Today's Mark done answering
// that a work order is not a task (MANAGED_WORK) while Maintenance's today-source lists it; the palette finding it; Admin's
// offboarding listing a technician's open work orders under Maintenance's participant and not Projects'; and the owner contract
// of "in maintenance" (F13, F49): Manufacturing's equipment read counts an AssetMaintenance in process, not a
// planned work order. The lifecycle's rules are Mantle's MaintenanceWorkOrders and MaintenanceManagedWork; the golden walk is the
// client's MaintenanceWorkOrdersWalk, the "usable when" the acceptance MaintenanceCorrectiveWalk. P8: AssignSchedule's technicians
// choice ranks the compressor oil service's people for its window (Owen, on leave that week, below Kenji; a technician is offered
// the organization's people, unranked), with the bulk Assign and Schedule on WorkOrders' render and the qualification check on the
// Work policy's; the dispatch rules are Mantle's MaintenanceDispatch.
// Run: ./moq test mr-boss --spec MaintenanceWorkOrders
const lib = ec.resource.script("component://mr-boss/test/Maintenance/MaintenanceSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page} = lib
const {linkTo} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const state = {}

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature("WorkOrderDetail shows the technician their assigned work order and their own time, not the team's total", {
    when() {
        // the header (with its lifecycle) and the Time tab, each rendered once
        const header = asUser(users.tech, () => page("WorkOrders/WorkOrderDetail", {workEffortId: ids.inProgressOrderId}))
        const time = asUser(users.tech, () =>
            page("WorkOrders/WorkOrderDetail/Time", {workEffortId: ids.inProgressOrderId, lastStandalone: "true"})
        )
        const overview = asUser(users.tech, () =>
            page("WorkOrders/WorkOrderDetail/Overview", {workEffortId: ids.inProgressOrderId, lastStandalone: "true"})
        )
        return {header, time, overview}
    },
    then({header, time, overview}) {
        header.errors.length == 0
        header.output.includes("Air handler coil leak")
        header.output.includes("In progress")
        header.output.includes("Facilities maintenance")
        // the technician's lifecycle: Complete is open to them, Cancel names who may
        header.output.includes("Complete")
        header.output.includes("A supervisor cancels started work")
        // P19: the print, the calendar file and, for its assigned technician, the video call
        header.output.includes("Print work order")
        // the print is a link to the Instructions document in a new window, which the shell leaves to the browser (MNT-UI-001)
        const print = linkTo(header.output, "WorkOrders/WorkOrderDetail/Instructions")
        print.includes("renderMode=html-print")
        print.includes('target="_blank"')
        header.output.includes("Add to calendar (.ics)")
        header.output.includes("Add video call")
        // the Overview: the requirements it meets (none), with Link requirement shown and disabled for the technician
        overview.errors.length == 0
        overview.output.includes("This work order meets no recorded requirement.")
        overview.output.includes("Link requirement")
        time.errors.length == 0
        time.output.includes("Your time: 1.5 h")
        time.output.includes("Traced the leak to the coil header")
        !time.output.includes("everyone:")
        time.output.includes("Start timer")
        time.output.includes("Record time")
    }
})

feature(
    "WorkOrders lists the planner's open work with its saved finds; a technician finds their own and what they may take, Retail's planner none of it",
    {
        when() {
            const rendered = asUser(users.planner, () => page("WorkOrders/Find", {}))
            const rows = (user, parameters) =>
                asUser(user, () =>
                    Array.from(
                        invoke("ironstone.maintenance.WorkOrderServices.find#WorkOrderRows", parameters).workOrderList || []
                    ).map(row => row.workEffortId)
                )
            return {
                rendered,
                unassigned: rows(users.planner, {savedFind: "unassigned"}),
                overdue: rows(users.planner, {savedFind: "overdue"}),
                high: asUser(users.planner, () =>
                    invoke("ironstone.maintenance.WorkOrderServices.find#WorkOrderRows", {savedFind: "high", pageNoLimit: "true"})
                ),
                home: asUser(users.planner, () =>
                    system(() => invoke("mantle.work.MaintenanceReportServices.get#MaintenanceHome", {}))
                ).counters,
                toTake: rows(users.tech, {savedFind: "unassigned"}),
                retail: rows(users.retailPlanner, {statusId: "all"}),
                tech: rows(users.tech, {}),
                team: rows(users.tech2, {savedFind: "mine"})
            }
        },
        then({rendered, unassigned, overdue, high, home, toTake, retail, tech, team}) {
            rendered.errors.length == 0
            rendered.output.includes("Air handler coil leak")
            rendered.output.includes("Room 201 projector bracket loose")
            rendered.output.includes("New work order")
            rendered.output.includes("Unassigned")
            // P8 (BulkWork): the selection assigns or schedules each work order on its own
            rendered.output.includes("Assign the selected work orders")
            rendered.output.includes("Schedule the selected work orders")
            // closed work is not listed by default
            !rendered.output.includes("Room 102 light flickers")
            unassigned.includes(ids.waitingOrderId) && unassigned.includes(ids.roomOrderId)
            !unassigned.includes(ids.inProgressOrderId)
            overdue.includes(ids.overdueOrderId)
            // Home's counts open the same rows
            high.workOrderListCount == home.highPriorityCount && home.highPriorityCount > 0
            high.workOrderList.every(row => row.highPriority)
            unassigned.length == home.unassignedCount
            // one who may only plan is offered nothing to take
            !rendered.output.includes("takeWorkOrder")
            toTake.includes(ids.waitingOrderId) && toTake.includes(ids.roomOrderId)
            !toTake.includes(ids.inProgressOrderId)
            retail.length == 0
            tech.includes(ids.inProgressOrderId) && tech.includes(ids.overdueOrderId)
            !tech.includes(ids.plannedOrderId)
            team.includes(ids.plannedOrderId) && team.includes(ids.heldOrderId)
        }
    }
)

feature("A technician takes work nobody has from the list and from its page; one who only reads is not offered it", {
    when() {
        const listed = asUser(users.tech, () => page("WorkOrders/Find", {savedFind: "unassigned"}))
        const buttons = listed.output.split("<m-form").filter(form => form.includes('/takeWorkOrder"'))
        const header = asUser(users.tech, () => page("WorkOrders/WorkOrderDetail", {workEffortId: ids.roomOrderId}))
        const mayTake = user =>
            asUser(user, () =>
                system(() => invoke("mantle.work.MaintenanceServices.get#MaintenanceWorkOrder", {workEffortId: ids.roomOrderId}))
            ).canTake
        const readers = [users.reader, users.supervisor].map(mayTake)
        const reader = asUser(users.reader, () =>
            refusal("ironstone.maintenance.WorkOrderServices.take#WorkOrder", {workEffortId: ids.roomOrderId})
        )
        const post = (user, screenPath) =>
            asUser(user, () => page(screenPath + "/takeWorkOrder", {workEffortId: ids.roomOrderId, savedFind: "unassigned"}))
        const taken = post(users.tech2, "WorkOrders/Find")
        const second = post(users.tech, "WorkOrders/Find")
        const mine = asUser(users.tech2, () =>
            Array.from(
                invoke("ironstone.maintenance.WorkOrderServices.find#WorkOrderRows", {savedFind: "mine"}).workOrderList
            ).map(row => row.workEffortId)
        )
        const told = asUser(users.tech2, () =>
            invoke("ironstone.maintenance.WorkOrderServices.take#WorkOrder", {workEffortId: ids.waitingOrderId})
        ).message
        return {listed, buttons, header, readers, reader, taken, second, mine, told}
    },
    then({listed, buttons, header, readers, reader, taken, second, mine, told}) {
        listed.errors.length == 0
        listed.output.includes("takeWorkOrder")
        // the list stays as it was asked for: the button does not send the row's own organization, place or status as filters
        buttons.length > 0
        buttons.every(form => !/name="(organizationPartyId|facilityId|statusId)" value="[^"]/.test(form))
        header.errors.length == 0
        header.output.includes("takeWorkOrder")
        readers == [false, false]
        reader.includes("PERMISSION_DENIED")
        taken.errors.length == 0
        second.errors.join().includes("has a technician now")
        mine.includes(ids.roomOrderId)
        told == "Work order " + ids.waitingOrderId + " is yours"
    }
})

feature(
    "Commons treats a work order as no task: its task check and Today's Mark done refuse it, and Maintenance's Today lists it",
    {
        when() {
            // as the technician, with the Commons services' own authorization aside (the technician has no Commons group here): the
            // refusals are their data checks
            return asUser(users.tech, () =>
                system(() => {
                    const access = refusal("mantle.work.TaskServices.get#TaskAccess", {
                        app: "commons",
                        workEffortId: ids.inProgressOrderId,
                        need: "update"
                    })
                    const update = refusal("ironstone.commons.CommonsServices.check#TaskUpdate", {
                        workEffortId: ids.inProgressOrderId
                    })
                    const done = refusal("ironstone.commons.CommonsServices.complete#TodayItem", {
                        workEffortId: ids.inProgressOrderId
                    })
                    const today = invoke("ironstone.maintenance.HomeServices.get#TodayItems", {})
                    const builtIn = invoke("mantle.work.WorkEffortServices.get#UserTodayItems", {})
                    const builtInIds = []
                        .concat(
                            Array.from(builtIn.overdue || []),
                            Array.from(builtIn.dueToday || []),
                            Array.from(builtIn.laterToday || [])
                        )
                        .map(item => item.workEffortId)
                    const palette = Array.from(
                        invoke("ironstone.maintenance.ContextServices.search#Records", {text: "coil leak"}).rows || []
                    )
                    return {access, update, done, today: Array.from(today.items || []), builtInIds, palette}
                })
            )
        },
        then({access, update, done, today, builtInIds, palette}) {
            access.includes("MANAGED_WORK")
            access.includes("WorkOrderDetail")
            update.includes("MANAGED_WORK")
            done.includes("MANAGED_WORK")
            today.some(
                item =>
                    item.workEffortId == ids.overdueOrderId && item.canUpdate === false && item.url.includes("WorkOrderDetail")
            )
            !builtInIds.includes(ids.overdueOrderId)
            palette.some(row => row.recordId == ids.inProgressOrderId && row.url.includes("WorkOrders/WorkOrderDetail"))
        }
    }
)

feature("Admin's offboarding lists a technician's open work orders under Maintenance's participant and not under Projects', naming who moves them for an identity operator", {
    when() {
        const preview = asUser(users.system, () =>
            invoke("ironstone.admin.LifecycleServices.find#OwnedResources", {userId: "BOSS_MNT_TECH"})
        )
        const participant = key => Array.from(preview.participantList || []).find(row => row.participantKey == key) || {}
        // the identity operator holds no maintenance permission: the work orders are listed with who moves them, and are not
        // offered as a transfer (the user's call, Nov 12); the lookup as Admin's offboarding runs it, under Admin's grant
        const operator = asUser("admin.identity", () => {
            ec.artifactExecution.disableAuthz()
            try {
                return invoke("ironstone.maintenance.LifecycleServices.find#Assignments", {userId: "BOSS_MNT_TECH"})
            } finally {
                ec.artifactExecution.enableAuthz()
            }
        })
        return {
            maintenance: participant("maintenance.assignments"),
            projects: participant("projects.assignments"),
            operator: Array.from(operator.resourceList || []).find(row => row.resourceId == "workOrders") || {}
        }
    },
    then({maintenance, projects, operator}) {
        maintenance.state == "ready"
        maintenance.resourceList.some(row => row.resourceId == "workOrders" && row.resourceName.includes("(2)"))
        operator.transferable === false
        operator.resourceName.includes("(2)") && operator.resourceName.includes("Maintenance planner or supervisor")
        // the two work orders are not Projects' assignments; the air handler's follow-up task (BOSS_MNT_TASK_AHU_GASKET, P7's demo)
        // is an ordinary Commons task, and is its one task
        !Array.from(projects.resourceList || []).some(
            row => row.resourceId == "workItems" || (row.resourceId == "tasks" && !row.resourceName.includes("(1)"))
        )
    }
})

feature("Manufacturing's equipment read counts work in process as in maintenance, not a planned work order", {
    when() {
        const manufacturing = assetId =>
            asUser(
                "manufacturing.services",
                () => invoke("ironstone.manufacturing.WorkCenterServices.get#Equipment", {assetId}).availabilityText
            )
        return {
            plannedCompressor: manufacturing(ids.compressorId),
            leakingAirHandler: manufacturing(ids.airHandlerId)
        }
    },
    then({plannedCompressor, leakingAirHandler}) {
        plannedCompressor != "In maintenance"
        leakingAirHandler == "In maintenance"
    }
})

feature(
    "the equipment's Maintenance tab, the facility's Work orders tab, the work order's History and the Work policy each show their records",
    {
        when() {
            const equipment = asUser(users.planner, () =>
                page("Equipment/EquipmentDetail/Maintenance", {assetId: ids.compressorId, lastStandalone: "true"})
            )
            const facility = asUser(users.planner, () =>
                page("Facilities/FacilityDetail/WorkOrders", {facilityId: ids.floorId, statusId: "all", lastStandalone: "true"})
            )
            const history = asUser(users.supervisor, () =>
                page("WorkOrders/WorkOrderDetail/History", {workEffortId: ids.inProgressOrderId, lastStandalone: "true"})
            )
            const policy = asUser(users.admin, () => page("Settings/WorkPolicy", {organizationPartyId: ids.organizationId}))
            return {equipment, facility, history, policy}
        },
        then({equipment, facility, history, policy}) {
            equipment.errors.length == 0
            equipment.output.includes("Compressor 500-hour oil service")
            equipment.output.includes("Compressor drive belt squeal")
            equipment.output.includes("Create work")
            // P13: its preventive plans
            equipment.output.includes("Preventive plans")
            equipment.output.includes("Compressor C-1 oil service every 250 hours")
            // its requirements, each with the work order that is to meet it, and Add requirement for the planner
            equipment.output.includes("Annual insulation resistance test of the motor")
            equipment.output.includes("IEC 60204-1")
            equipment.output.includes("Compressor 500-hour oil service (Tests, Approved)")
            equipment.output.includes("Add requirement")
            facility.errors.length == 0
            facility.output.includes("Room 102 light flickers")
            facility.output.includes("Air handler coil leak") == false
            history.errors.length == 0
            history.output.includes("No change is recorded yet.") || history.output.includes("Status")
            policy.errors.length == 0
            policy.output.includes("Approve planned work up to (hours)")
            policy.output.includes("The defaults are in effect")
            // P6: procedure self-approval, off by default
            policy.output.includes("A procedure's authors may approve it")
            // P7 review (the user's call of Nov 12): voice note transcription, off by default
            policy.output.includes("Transcribe technicians' voice notes")
            // P18: a change starts from a date chosen
            policy.output.includes("Starts")
            // P11: the threshold's cost half, a policy field
            policy.output.includes("Approve planned work estimated up to")
            // P8: the qualification check, a warning by default
            policy.output.includes("A technician missing a required qualification")
        }
    }
)

feature("Assign and schedule ranks the team's technicians for the work's window: one on leave that week below the free ones", {
    when() {
        const choices = (user, parameters) =>
            asUser(user, () =>
                Array.from(
                    invoke(
                        "ironstone.maintenance.ContextServices.get#Choices",
                        Object.assign({appRoot: "Maintenance", choice: "technicians"}, parameters)
                    ).options || []
                )
            )
        return {
            // the field team chosen in the dialog: its members first, each ranked for the window
            planner: choices(users.planner, {workEffortId: ids.plannedOrderId, teamPartyId: ids.fieldTeamId}),
            technician: choices(users.tech, {workEffortId: ids.plannedOrderId}),
            // a typed name is looked for among every ranked candidate, not the first page of the ranking only
            typed: choices(users.planner, {
                workEffortId: ids.plannedOrderId,
                teamPartyId: ids.fieldTeamId,
                term: "Maintenance Tech"
            })
        }
    },
    then({planner, technician, typed}) {
        const at = partyId => planner.findIndex(option => option.value == partyId)
        at(ids.qualifiedTechId) == 0 && at(ids.awayTechId) == 2
        planner[at(ids.awayTechId)].label.includes("0 h free")
        planner[at(ids.qualifiedTechId)].label.includes("h free")
        technician.some(option => option.value == ids.qualifiedTechId)
        !technician.some(option => String(option.label).includes("h free"))
        typed.some(option => option.value == ids.techPartyId) &&
            typed.every(option => String(option.label).startsWith("Maintenance"))
        planner.length <= 30
    }
})
feature("the work order's project picker finds a project past the first 60 by name, ignoring case", {
    when() {
        // 61 open projects of the organization that sort before the one looked for
        const projectIds = Array.from({length: 62}, (unused, index) => "BOSS_MNT_SPEC_PRJ_" + String(index).padStart(2, "0"))
        state.projectIds = projectIds
        const values = projectIds.map((workEffortId, index) =>
            ec.entity.makeValue("mantle.work.effort.WorkEffort").setAll({
                workEffortId,
                workEffortTypeEnumId: "WetProject",
                ownerPartyId: ids.organizationId,
                statusId: "WeInPlanning",
                workEffortName: index ? "AA spec project " + index : "Zz spec charge project"
            })
        )
        system(() => ec.transaction.runRequireNew(60, "Error making the spec projects", () => ec.entity.createBulk(values)))
        const found = () => asUser(users.planner, () =>
            Array.from(
                invoke("ironstone.maintenance.ContextServices.get#Choices", {
                    appRoot: "Maintenance",
                    choice: "projects",
                    organizationPartyId: ids.organizationId,
                    term: "zz spec charge"
                }).options || []
            ).map(option => option.value)
        )
        const unseen = found()
        state.plannerPartyId = asUser(users.planner, () => ec.user.userAccount.partyId)
        system(() => ec.service.sync().name("create#mantle.work.effort.WorkEffortParty").parameters({
            workEffortId: projectIds[0], partyId: state.plannerPartyId, roleTypeId: "Manager", fromDate: 1000
        }).requireNewTransaction(true).call())
        return {unseen, found: found()}
    },
    then({unseen, found}) {
        // a project is offered to who sees it
        unseen.length == 0
        found.join(",") == "BOSS_MNT_SPEC_PRJ_00"
    },
    cleanup() {
        system(() =>
            ec.transaction.runRequireNew(60, "Error removing the spec projects", () => {
                ec.entity
                    .find("mantle.work.effort.WorkEffortParty")
                    .condition("workEffortId", "in", state.projectIds)
                    .disableAuthz()
                    .deleteAll()
                ec.entity
                    .find("mantle.work.effort.WorkEffort")
                    .condition("workEffortId", "in", state.projectIds)
                    .disableAuthz()
                    .deleteAll()
            })
        )
    }
})
