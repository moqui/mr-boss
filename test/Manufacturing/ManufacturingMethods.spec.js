// Manufacturing's methods (impl-manufacturing P2), the checks of its fixed findings: a replayed demo standard keeps the
// routing's approval and its dependency at the release boundary (f7978c8e); Copy operations offers the operation templates
// (fd119ab1); New BOM is shown to a reader disabled with the access it needs, with no dialog (edd77f0b). RoutingDetail's lanes:
// what they draw of a routing, and what a moved operation and an arrow post. P2's "usable when"
// is the acceptance ManufacturingMethodsUsable; the rules are mr-mantle's, the refusals ManufacturingAccess's.
// Run: ./moq test mr-boss --spec ManufacturingMethods
const lib = ec.resource.script("component://mr-boss/test/Manufacturing/ManufacturingSpecLib.js")
const {ids, users, asUser, system, invoke, page} = lib
const {held} = ec.resource.script("component://mr-mantle/test/ServiceGrants.js")
const access = "ironstone.manufacturing.AccessServices.",
    R = "mantle.work.RoutingServices."
const find = (entity, conditions) =>
    Array.from(ec.entity.find(entity).condition(conditions).disableAuthz().list()).map(row => row.getMap())
// the screens' service calls inherit their screen's authorization: artifact authorization is off and each service's own
// permission check refuses
const as = (user, action) => asUser(user, action, false)
spec({
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature("replaying a demo standard preserves the routing approval and its dependency at the release boundary", {
    when() {
        const standard = "mantle.work.method.RoutingOperationStandard"
        const date = system(() => {
            const row = find(standard, {routingOperationStandardId: "BOSS_MFG_STD_A_10"})[0]
            invoke("store#" + standard, row)
            return row.fromDate
        })
        return as(users.method, () => {
            const detail = asOfDate => invoke(R + "get#RoutingDetail", {workEffortId: ids.routingId, asOfDate})
            return {before: detail(new Date(Number(date) - 1)), at: detail(date)}
        })
    },
    then({before, at}) {
        before.releasedOperationRows.length == 0
        at.releasedOperationRows.length == 2
        at.releasedOperationRows[0].routingOperationStandardId == "BOSS_MFG_STD_A_10"
        at.releasedOperationRows[1].routingOperationStandardId == "BOSS_MFG_STD_A_20"
        at.releasedOperationRows[1].predecessorWorkEffortIds == at.releasedOperationRows[0].workEffortId
        at.releasedOperationRows[0].workEffortName == "Assemble"
    }
})

feature("an administrator's lists of another organization than the active one are whole", {
    when() {
        // called as the app does, whose administrators' grants hold the finds to the active organization
        const count = (service, list) => {
            const out = held(users.admin, service, {organizationPartyId: "ORG_ZIZI_RETAIL"}, ["MANTLE_ACTIVE_ORG"])
            return out.error || Array.from(out[list] || []).length
        }
        const prefer = active => as(users.admin, () => ec.user.setPreference("ACTIVE_ORGANIZATION", active))
        const lists = active => {
            prefer(active)
            try {
                return [
                    count("mantle.product.BomServices.find#Boms", "bomRows"),
                    count(R + "find#Routings", "routingRows"),
                    count(R + "find#OperationTemplates", "templateRows")
                ]
            } finally {
                prefer(null)
            }
        }
        return {all: lists(null), other: lists("ORG_ZIZI_SERVICES")}
    },
    then({all, other}) {
        all.every(rows => rows > 0)
        other == all
    }
})

feature("Copy operations offers the operation templates for a new routing", {
    when() {
        return as(users.method, () => {
            const routing = invoke(R + "store#Routing", {
                organizationPartyId: "ORG_ZIZI_RETAIL",
                workEffortName: "Spec copy choices routing",
                changeReason: "Spec routing"
            }).routing
            const options = invoke(access + "get#Choices", {
                choice: "operationSources",
                workEffortId: routing.workEffortId
            }).options
            const ofRouting = invoke(access + "get#Choices", {choice: "operationSources", term: "Assemble"}).options
            return {sources: options.map(row => row.value), labels: ofRouting.map(row => row.label)}
        })
    },
    then({sources, labels}) {
        ids.templateIds.every(id => sources.includes(id))
        // told apart by the name of the routing, not by its id
        labels.includes("Assemble · Line A assembly")
    }
})

feature(
    "a routing's lanes are its work centers, its arrows the predecessors or, dotted, the sequence; a move and an arrow change the draft",
    {
        when() {
            const get = "ironstone.products.MethodServices.get#RoutingDetail"
            const post = (workEffortId, transition, parameters) => {
                ec.message.clearErrors()
                const rendered = ec.screen
                    .makeTest()
                    .rootScreen("component://webroot/screen/webroot.xml")
                    .render(
                        "apps/Manufacturing/Routings/RoutingDetail/" + transition,
                        Object.assign({workEffortId}, parameters),
                        "post"
                    )
                const errors = rendered.errorMessages.join(" | ")
                ec.message.clearErrors()
                return errors
            }
            return as(users.method, () => {
                const workEffortId = invoke(R + "store#Routing", {
                    organizationPartyId: "ORG_ZIZI_RETAIL",
                    workEffortName: "Spec lanes routing",
                    changeReason: "Spec lanes"
                }).routing.workEffortId
                const add = (workEffortName, sequenceNum, methodWorkCenterId) =>
                    invoke(R + "store#RoutingOperation", {
                        workEffortId,
                        workEffortName,
                        sequenceNum,
                        methodWorkCenterId,
                        estimatedWorkTime: 0.5,
                        changeReason: "Spec lanes"
                    }).operationWorkEffortId
                const cut = add("Cut", 10, "BOSS_MFG_LINE_A"),
                    pack = add("Pack", 20, null)
                const read = (user = users.method) => as(user, () => invoke(get, {workEffortId, appRoot: "Manufacturing"}))
                const drawn = read(),
                    reader = read(users.read)
                const post1 = (transition, parameters) =>
                    post(
                        workEffortId,
                        transition,
                        Object.assign({expectedRevision: read().routingExpectedRevision, laneReason: "Balance"}, parameters)
                    )
                // Pack first, in line B; then Cut waits for Pack: the arrow starts at Pack and leads to Cut
                const placed = post1("placeOperation", {
                    operationWorkEffortId: pack,
                    methodWorkCenterId: "BOSS_MFG_LINE_B",
                    previousSiblingId: ""
                })
                const linked = post1("linkOperation", {operationWorkEffortId: pack, nextId: cut, linkAction: "add"})
                const changed = read()
                const loop = post1("linkOperation", {operationWorkEffortId: cut, nextId: pack, linkAction: "add"})
                // the operation's form names those it waits for; one that is not in the routing is refused in words
                const stranger = post1("saveOperation", {
                    operationWorkEffortId: cut,
                    centerNeedAsked: "Y",
                    methodPredecessorIds: [pack, "NO_SUCH_OPERATION"],
                    changeReason: "Order"
                })
                const noReason = post1("placeOperation", {
                    operationWorkEffortId: pack,
                    methodWorkCenterId: "_NONE_",
                    laneReason: ""
                })
                const none = post1("placeOperation", {
                    operationWorkEffortId: pack,
                    methodWorkCenterId: "_NONE_",
                    previousSiblingId: ""
                })
                // the operation's form keeps the reason in use for the lanes
                const saved = ec.screen
                    .makeTest()
                    .rootScreen("component://webroot/screen/webroot.xml")
                    .renderMode("tui")
                    .render(
                        "apps/Manufacturing/Routings/RoutingDetail/saveOperation",
                        {
                            workEffortId,
                            operationWorkEffortId: cut,
                            description: "Cut to length",
                            changeReason: "Instruction",
                            laneReason: "Balance",
                            selectedOperationId: cut
                        },
                        "post"
                    )
                const answered = JSON.parse(String(saved.output)).screenParameters
                // the operation is no longer the one chosen in the page drawn in place
                const kept = answered.laneReason + (answered.selectedOperationId === "" ? "" : " chosen " + answered.selectedOperationId)
                const end = read()
                // the form's box: ticked, refused beside a work center, and not ticked, which posts nothing but that it was there
                const box = parameters =>
                    post(
                        workEffortId,
                        "saveOperation",
                        Object.assign({operationWorkEffortId: pack, centerNeedAsked: "Y", changeReason: "Need"}, parameters)
                    )
                const need = () => read().nextOperationRows.find(row => row.operationWorkEffortId === pack).notNeededText
                const ticked = [box({methodWorkCenterId: "", methodWorkCenterNotNeeded: "Y"}), need()]
                const both = box({methodWorkCenterId: "BOSS_MFG_LINE_B", methodWorkCenterNotNeeded: "Y"})
                const unticked = [box({methodWorkCenterId: ""}), need()]
                // a work center's lane takes the mark away
                box({methodWorkCenterId: "", methodWorkCenterNotNeeded: "Y"})
                const dragged = [
                    post1("placeOperation", {
                        operationWorkEffortId: pack,
                        methodWorkCenterId: "BOSS_MFG_LINE_B",
                        previousSiblingId: ""
                    }),
                    need()
                ]
                return {
                    cut,
                    pack,
                    drawn,
                    reader,
                    placed,
                    linked,
                    changed,
                    loop,
                    stranger,
                    noReason,
                    none,
                    kept,
                    end,
                    ticked,
                    both,
                    unticked,
                    dragged
                }
            })
        },
        then({cut, pack, drawn, reader, placed, linked, changed, loop, stranger, noReason, none, kept, end, ticked, both, unticked, dragged}) {
            drawn.mayPlace == true
            drawn.nextOperationRows.map(row => row.laneId).join() == "BOSS_MFG_LINE_A,_NONE_"
            drawn.nextLanes[0] == "BOSS_MFG_LINE_A"
            drawn.nextLanes.includes("BOSS_MFG_LINE_B")
            drawn.nextLanes.at(-1) == "_NONE_"
            drawn.nextOrderOnly == true
            JSON.stringify(drawn.nextOperationRows[1].previous) == JSON.stringify([{id: cut, style: "dotted"}])
            drawn.nextOperationRows[0].laborText == "0.5 h a batch"
            // a reader without cost sees no standard times on the cards, and only the work centers in use
            reader.mayPlace == false
            reader.nextOperationRows[0].laborText == ""
            reader.nextLanes.join() == "BOSS_MFG_LINE_A,_NONE_"
            placed == ""
            linked == ""
            changed.nextOperationRows.map(row => row.operationWorkEffortId + " " + row.laneId).join() ==
                pack + " BOSS_MFG_LINE_B," + cut + " BOSS_MFG_LINE_A"
            changed.nextOrderOnly == false
            JSON.stringify(changed.nextOperationRows.map(row => row.previous)) == JSON.stringify([[], [{id: pack}]])
            // a refusal is one error in the service's own words
            loop == "Pack would wait for itself; its predecessors make a loop"
            stranger == "Predecessor NO_SUCH_OPERATION is not in this routing"
            noReason.includes("change reason")
            none == ""
            kept == "Balance"
            end.nextOperationRows[0].laneId == "_NONE_"
            end.nextOperationRows[0].notNeededText == ""
            ticked == ["", "Yes"]
            both.includes("Take one of the two away")
            unticked == ["", ""]
            dragged == ["", ""]
        }
    }
)

feature("New BOM is shown to a reader disabled with the access it needs, with no dialog", {
    when() {
        return asUser(users.read, () => page("BillsOfMaterials", {}, "qvt"))
    },
    then(list) {
        list.status == 200
        list.errors.length == 0
        !list.output.includes('id="NewBomDialog"')
        list.output.includes("New BOM: Needs")
    }
})
