/* The apps that show a work item (screen/Shared/WorkItemDetail.xml), each a row of CONTEXTS: whose rule says who sees and changes
 * an item there (app: commons or projects, get#TaskAccess), which items the app admits, the way back, what the page says of an
 * item that is not available, the sections it shows, the actions it offers and the app's own box. The page, each screen under it
 * and the check of the record panels (Chatter, RecordFiles) in an app's root all ask open() here, so an app that is not in the
 * table shows no work item. A client contact and the Peek pane are narrower rows.
 *
 * Not inert: it asks each app's own check as the current user. CC0 plus patent grant. */
const households = ec.resource.script("component://mr-mantle/service/mantle/party/Households.js")
const words = ec.resource.script("component://mr-mantle/service/mantle/work/StatusWords.js")
const {find, one, denied} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const WORK = "mantle.work.effort.WorkEffort"

const PROJECTS = {
    app: "projects",
    shows: "path,people,subItems,links,files,time,development,requests,requirements,records,issue,activity",
    may: "edit,logTime,timer,addSubItem,link,repeat,branch,move,copy,request,delete,watch"
}
const COMMONS = {
    app: "commons",
    shows: "people,subItems,files,time,records,activity",
    may: "edit,logTime,timer,addSubItem,today,copy,request,delete,watch"
}
// a home's tasks (mr-home plan/design-core-apps.md §6.5): no time, no requests and no projects
const HOME = {app: "commons", shows: "people,subItems,files,records,activity", may: "edit,addSubItem,today,copy,delete,watch"}
// the work of a request, which is not deleted while it serves one (WorkItemDelete.js)
const REQUEST_WORK = {...COMMONS, may: "edit,logTime,timer,addSubItem,today,copy,request,watch"}
// a follow-up task of a work order, whose copy would be none
const ORDER_WORK = {...COMMONS, may: "edit,logTime,timer,addSubItem,today,request,delete,watch"}
// a task that another record of the app is followed up with: no sub-items, no time and nothing made of it
const FOLLOW_UP = {app: "commons", shows: "people,files,records,activity", may: "edit,today,watch"}
// what the project shares with its client, and nothing they would be refused
const CLIENT = {app: "projects", shows: "path,subItems,activity", may: ""}
// the Peek pane is narrow and read beside its list
const PEEK = {shows: "subItems,links,activity", may: "edit,timer"}

// The answer of a check of the current user's access, {} when it is refused: in a transaction of its own, as a refusal would leave
// the caller's to be rolled back, and the next check with it.
function ask(name, parameters) {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(name).parameters(parameters).requireNewTransaction(true).call()
        return (!ec.message.hasError() && out) || {}
    } catch (error) {
        return {}
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
// The first case the user sees that the item is work of.
const caseOf = workEffortId =>
    Array.from(
        find("mantle.request.RequestWorkEffort", {workEffortId}).orderBy("requestId").list(),
        link => link.requestId
    ).find(
        recordId =>
            ask("ironstone.customerservice.AccessServices.check#Record", {
                appRoot: "CustomerService",
                recordType: "case",
                recordId
            }).recordId
    )

// Each app by its appRoot. admit(workEffortId, visible) answers {available, back, own, missing}: whether the app has the item
// (one with no admit has each item its rule shows), where the page came from ({text} and url, a sharedLinks screen with its
// parameters, or list for the list the page is under; with delete, the url or the list), the data of the app's own box, and what to say of an item it has not
// ({text, url, link}).
const CONTEXTS = {
    Projects: {
        ...PROJECTS,
        missing: {list: true, link: "Back to Work items"}
    },
    Commons: {
        ...COMMONS,
        back: {list: true, text: "Tasks"},
        missing: {list: true, link: "Back to Tasks"}
    },
    HomeCommons: {
        ...HOME,
        back: {list: true, text: "Tasks"},
        missing: {list: true, link: "Back to Tasks", text: "This task is not available to you"},
        // there in a request of HOME alone
        admit: () => ({available: !!households.mode()})
    },
    CustomerService: {
        ...REQUEST_WORK,
        missing: {
            text: "Work item ${workEffortId} is not available in Customer Service: it is not the work of a case you see.",
            screen: "Cases/Cases",
            link: "Back to Cases"
        },
        admit(workEffortId) {
            const requestId = caseOf(workEffortId)
            if (!requestId) return {}
            return {
                available: true,
                back: {
                    screen: "Cases/CaseDetail",
                    parameters: {requestId, tab: "work"},
                    text: ec.resource.expand("Case ${requestId}", "", {requestId})
                }
            }
        }
    },
    Manufacturing: {
        ...REQUEST_WORK,
        back: {screen: "WorkCenters/Downtime", text: "Downtime"},
        missing: {
            text: "Task ${workEffortId} is not available in Manufacturing: it is not a follow-up task of a maintenance request of your plants.",
            screen: "WorkCenters/Downtime",
            link: "Back to Downtime"
        },
        admit(workEffortId, visible) {
            const own = visible ? ask("ironstone.manufacturing.DowntimeServices.get#WorkItemContext", {workEffortId}) : {}
            return {
                available: own.available,
                own,
                missing: own.productionWork && {
                    text: "This is an operation of a work order, not a follow-up task; open it in Work orders.",
                    url: own.url,
                    urlText: "Open the work order"
                }
            }
        }
    },
    Maintenance: {
        ...ORDER_WORK,
        missing: {
            text: "Task ${workEffortId} is not available in Maintenance: it is not a follow-up task of a work order you see.",
            screen: "WorkOrders/Find",
            link: "Back to Work orders"
        },
        admit(workEffortId) {
            const own = ask("ironstone.maintenance.WorkItemServices.get#WorkItemContext", {workEffortId})
            const order = own.orderRows?.[0]
            return {
                available: own.available,
                own,
                back: order && {url: order.url, text: ec.resource.expand("Work order ${workEffortId}", "", order)},
                missing: own.processWork && {
                    text: "This is a work order or a step of its procedure, not a follow-up task: it is worked and completed from its work order.",
                    url: own.url,
                    urlText: "Open the work order"
                }
            }
        }
    },
    People: {
        ...FOLLOW_UP,
        missing: {
            text: "Task ${workEffortId} is not available in People: it is not a checklist task you do or may read.",
            screen: "Home",
            link: "Back to People"
        },
        admit(workEffortId) {
            const own = ask("mantle.humanres.PeopleServices.get#ChecklistTask", {workEffortId})
            const {canReadEmployee, partyId, personName} = own
            return {
                available: !!own.workEffortId,
                // HR reads the checklist's box of a task they are not on, and nothing else of it
                readOnly: !!own.workEffortId,
                own,
                back: canReadEmployee
                    ? {screen: "Employees/Employee360", parameters: {partyId}, text: personName}
                    : {screen: "Home", text: "People"}
            }
        }
    },
    Sales: {
        ...FOLLOW_UP,
        missing: {
            text: "Task ${workEffortId} is not available in Sales: it is not an activity of a lead or opportunity you see.",
            screen: "Pipeline/Opportunities",
            link: "Back to opportunities"
        },
        admit(workEffortId) {
            const own = ask("ironstone.sales.ContextServices.get#WorkItemContext", {workEffortId})
            const deal = own.opportunityRows?.[0]
            return {
                available: own.available,
                own,
                back: deal && {url: deal.url, text: deal.typeText + " " + deal.opportunityName}
            }
        }
    }
}

const setOf = names => new Set(names.split(",").filter(Boolean))
// The names of a row that the narrower rows have too, as a map of flags.
const flags = (name, rows) =>
    Object.fromEntries(
        Array.from(setOf(rows[0][name]))
            .filter(key => rows.every(row => setOf(row[name]).has(key)))
            .map(key => [key, true])
    )
// What the current user may open of a work item in an app: {available, readOnly, app, appRoot, client, access, back, own, missing,
// shows, may}. access is get#TaskAccess' answer, shows and may the flags of the sections and the actions; an action that changes
// the item is only for one who may change it. readOnly: the app's own box alone. Nothing of a hidden item is told, and a hidden
// one and one that does not exist answer the same.
function open(workEffortId, appRoot, {peek = false, visibleProjectInfo = null} = {}) {
    const context = Object.hasOwn(CONTEXTS, appRoot) ? CONTEXTS[appRoot] : null
    if (!context) return {available: false, shows: {}, may: {}}
    const client = appRoot === "Projects" && !!ec.user.userId && ec.resource.script("component://mr-mantle/service/mantle/Access.js").projectClient()
    const access =
        ec.service
            .sync()
            .name("mantle.work.TaskServices.get#TaskAccess")
            .parameters({workEffortId, need: "check", app: context.app, visibleProjectInfo})
            .call() || {}
    const visible = !!access.visible
    const admitted = context.admit ? context.admit(workEffortId, visible) : {available: true}
    const available = visible && !!admitted.available
    const answer = {available, app: context.app, appRoot, client, back: null, own: admitted.own || {}, missing: null, shows: {}, may: {}}
    if (!available) {
        answer.readOnly = !!admitted.readOnly
        if (answer.readOnly) answer.back = admitted.back
        else {
            const found = admitted.missing || {}
            answer.own = {}
            answer.missing = {
                ...context.missing,
                url: found.url || null,
                urlText: found.urlText,
                text: ec.resource.expand(
                    found.text ||
                        context.missing.text ||
                        "Task ${workEffortId} is not available: it does not exist, or you are not one of its people or organizations.",
                    "",
                    {workEffortId}
                )
            }
        }
        return answer
    }
    const rows = [context, ...(client ? [CLIENT] : []), ...(peek ? [PEEK] : [])]
    const {canUpdate, canDelete} = access
    const may = flags("may", rows)
    for (const action of ["edit", "logTime", "timer", "addSubItem", "link", "repeat", "branch", "move"]) may[action] &&= !!canUpdate
    may.delete &&= !!canDelete
    // a copy of a household's task is one that a guest would make for its people
    may.copy &&= !access.householdPartyId || households.inside(households.mode())
    return {...answer, access, back: admitted.back || context.back || null, shows: flags("shows", rows), may}
}
// Whether an item is under another, at any depth.
function isUnder(itemId, workEffortId) {
    let at = one(WORK, {workEffortId: itemId})
    for (let guard = 0; at?.parentWorkEffortId && guard < 200; guard++) {
        if (at.parentWorkEffortId === workEffortId) return true
        at = one(WORK, {workEffortId: at.parentWorkEffortId})
    }
    return false
}
// The same for a screen or service about the item, or about one action (may) or section (shows) of it, refused to one who has
// it not. itemId: a sub-item that the caller goes on with, refused when it is not under the item.
function required(workEffortId, appRoot, part = null, itemId = null) {
    const context = open(workEffortId, appRoot)
    const has = context.available && (!part || context.may[part] || context.shows[part])
    if (has && (!itemId || isUnder(itemId, workEffortId))) return context
    const text = households.mode() ? words.missing(workEffortId) : ec.resource.expand("${workEffortId} is not available", "", {workEffortId})
    throw denied("RECORD_UNAVAILABLE: " + text)
}

// The item for a record panel (Chatter, RecordFiles) that an app's root is asked for: the check's answer, with its recordId, or {}
// for one who may not have it there, or is not authorized for the check at all.
const panel = (workEffortId, appRoot) =>
    ask("ironstone.projects.WorkItemServices.check#WorkItemContext", {workEffortId, appRoot, part: "activity"})

;({open, required, panel})
