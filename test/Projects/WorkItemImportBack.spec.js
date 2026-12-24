// An import that updates changes what the file says and nothing else, and the list's export read back finds its items (mr-mantle's
// WorkItemImportServices.xml). A project of the spec's, whose items have what an export rounds or shortens: times of the day, a third of
// an hour, a type that a tracker's words mean otherwise, a label with a comma, a parent, a repeating item, a closed one.
// Run: ./moq test mr-boss --spec WorkItemImportBack
const {render, as, sys, one, all} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const WORK = "mantle.work.effort.WorkEffort"
const TASK = "mantle.work.TaskServices."
const IMPORT = "mantle.work.WorkItemImportServices."
const LIST = "component://mr-boss/screen/Projects/WorkItems/List.xml.form_list$WorkItemList"
const COLUMNS =
    "workEffortId,workEffortName,purposeEnumId,statusId,priority,labelText,assigneePartyId,reporterPartyId,milestoneId,releaseId,sprintId,componentId,parentWorkEffortId,estimatedCompletionDate,estimatedStartDate,createdDate,actualCompletionDate,estimatedPoints,estimatedWorkTime"
const ROOT = "WIBK"
const ids = {}
const items = () => all(WORK, {rootWorkEffortId: ROOT, workEffortTypeEnumId: "WetTask"})
const preview = (fileText, more) =>
    sys(() => call(IMPORT + "preview#WorkItems", {rootWorkEffortId: ROOT, existingPolicy: "update", fileText, ...more}))
const read = (fileText, more) =>
    sys(() => call(IMPORT + "import#WorkItems", {rootWorkEffortId: ROOT, existingPolicy: "update", fileText, ...more}))
const warnings = out => Array.from(out.warningList, row => row.warning)
const failures = out => Array.from(out.failureList, row => row.error)
// everything there is of each item, but when it was saved
function everything() {
    const rows = (name, field, id) =>
        all(WORK + name, {[field]: id})
            .map(row => JSON.stringify({...row.getMap(), lastUpdatedStamp: null}))
            .sort()
    return Object.fromEntries(
        items().map(item => [
            item.workEffortId,
            {
                ...Object.fromEntries(
                    Object.entries(item.getMap())
                        .filter(([name, value]) => name !== "lastUpdatedStamp" && value != null)
                        .map(([name, value]) => [name, typeof value === "object" ? JSON.stringify(value) : String(value)])
                ),
                people: rows("Party", "workEffortId", item.workEffortId).join(),
                plans: rows("Assoc", "toWorkEffortId", item.workEffortId).join(),
                labels: rows("CategoryAppl", "workEffortId", item.workEffortId).join()
            }
        ])
    )
}
function changes(before, after) {
    const found = []
    for (const id of new Set([...Object.keys(before), ...Object.keys(after)]))
        for (const name of new Set([...Object.keys(before[id] || {}), ...Object.keys(after[id] || {})]))
            if (before[id]?.[name] !== after[id]?.[name]) found.push([id, name, after[id]?.[name] ?? null].join(" "))
    return found.sort()
}
const changedBy = run => {
    const before = everything()
    const out = run()
    return {out, changed: changes(before, everything())}
}
const notices = () => {
    assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
    return all("moqui.security.user.NotificationMessage", {topic: "WorkItemChanged"}).length
}

spec({
    setupSpec() {
        login("john.doe")
        sys(() => {
            call("mantle.work.ProjectServices.create#Project", {
                workEffortId: ROOT,
                workEffortName: "BOSS_TEST Read back",
                ownerPartyId: "ORG_ZIZI_CORP",
                statusId: "WeInProgress",
                assignToPartyId: "EX_JOHN_DOE",
                assignRoleTypeId: "ProjectManager"
            })
            const plan = (kind, workEffortName) =>
                call(`mantle.work.ProjectServices.create#${kind}`, {rootWorkEffortId: ROOT, workEffortName}).workEffortId
            // two of a name: an item stays in its own
            plan("Milestone", "Beta")
            ids.milestone = plan("Milestone", "Beta")
            ids.sprint = plan("Sprint", "Sprint 1")
            const label = call(TASK + "create#Label", {
                description: "Doors, windows",
                rootWorkEffortId: ROOT
            }).workEffortCategoryId
            const make = (name, title, more) => {
                ids[name] = call(TASK + "create#Task", {
                    rootWorkEffortId: ROOT,
                    workEffortName: title,
                    ownerPartyId: "ORG_ZIZI_JD",
                    assignToPartyId: "ORG_ZIZI_BD",
                    priority: 2,
                    statusId: "WeInProgress",
                    ...more
                }).workEffortId
            }
            make("whole", "Fit the doors", {
                purposeEnumId: "WepFeatureTest",
                description: "All of them",
                estimatedStartDate: "2027-01-04T15:30:20Z",
                estimatedCompletionDate: "2027-01-08T21:15:00Z",
                estimatedWorkTime: "1.3333",
                estimatedPoints: 3
            })
            for (const [assocTypeEnumId, planWorkEffortId] of [
                ["WeatMilestone", ids.milestone],
                ["WeatSprint", ids.sprint]
            ])
                call(TASK + "set#TaskPlanItem", {workEffortId: ids.whole, assocTypeEnumId, planWorkEffortId})
            call(TASK + "add#TaskLabel", {workEffortId: ids.whole, workEffortCategoryId: label})
            make("below", "Hang the first", {parentWorkEffortId: ids.whole, purposeEnumId: "WepDevelopment"})
            make("repeats", "Oil the hinges", {statusId: "WeInPlanning"})
            call("create#" + WORK + "Recurrence", {
                workEffortId: ids.repeats,
                recurrenceRule: "FREQ=WEEKLY",
                fromDate: ec.user.nowTimestamp
            })
            make("closed", "Order the wood")
            call(TASK + "add#TaskLabel", {workEffortId: ids.closed, workEffortCategoryId: label})
            for (const statusId of ["WeComplete", "WeClosed"])
                call(TASK + "set#TaskStatus", {workEffortId: ids.closed, statusId, resolutionEnumId: "WerCompleted"})

            const find = {formListFindId: "BOSS_READ_BACK", formConfigId: "BOSS_READ_BACK"}
            call("create#moqui.screen.form.FormConfig", {...find, formLocation: LIST})
            COLUMNS.split(",").forEach((fieldName, positionIndex) =>
                call("create#moqui.screen.form.FormConfigField", {...find, fieldName, positionIndex, positionSequence: 0})
            )
            call("create#moqui.screen.form.FormListFind", {...find, description: "Read back", formLocation: LIST})
            call("create#moqui.screen.form.FormListFindUserGroup", {...find, userGroupId: "ALL_USERS"})
        })
    }
})

const exported = () =>
    render("apps/Projects/WorkItems/List", {formListFindId: "BOSS_READ_BACK", list: "all", rootWorkEffortId: ROOT}, "csv").output

feature("the list's export read back changes nothing, tells nobody, and with one cell changed it changes that one", {
    when() {
        const file = exported()
        const told = notices()
        const same = changedBy(() => read(file))
        const toldOfNone = notices() - told
        const planned = Array.from(preview(file).previewList, row => row.action)
        const one = changedBy(() =>
            read(file.replace("Hang the first,Development,In Progress,2", "Hang the first,Development,In Progress,4"))
        )
        return {heads: file.replace(/^\ufeff/, "").split(/\r?\n/)[0], same, toldOfNone, planned, one}
    },
    then({heads, same, toldOfNone, planned, one}) {
        heads.startsWith("Key,Title,Type,Status,Priority,Labels,Assignee,Reporter,Milestone")
        same.changed == []
        same.out.createdCount == 0
        same.out.updatedCount == 4
        same.out.failedCount == 0
        warnings(same.out) == []
        toldOfNone == 0
        planned == ["update", "update", "update", "update"]
        one.changed == [ids.below + " priority 4"]
    }
})

feature("a user who reads the export in Spanish reads it back too", {
    when() {
        const back = ec.user.locale
        ec.user.setLocale("es")
        try {
            const file = exported()
            return {file, ...changedBy(() => read(file))}
        } finally {
            ec.user.setLocale(back || "en_US")
        }
    },
    then({file, out, changed}) {
        !file.includes("In Progress")
        failures(out) == []
        out.updatedCount == 4
        changed == []
    }
})

feature("a cell of the day, the estimate, the milestone, the parent or the label changes that alone", {
    when() {
        const {whole, below} = ids
        const go = (head, cell, id = whole, title = "Fit the doors") =>
            changedBy(() => read(`Key,Title,${head}\n${id},${title},${cell}`)).changed.map(line =>
                line.split(" ").slice(0, 2).join(" ")
            )
        return {
            due: go("Due", "2027-01-09"),
            estimate: go("Est.", "2.5"),
            milestone: go("Milestone", "Gamma"),
            label: go("Labels", "Glass"),
            parent: go("Parent", `${ids.repeats} Oil the hinges`, below, "Hang the first"),
            under: one(WORK, {workEffortId: below}).parentWorkEffortId
        }
    },
    then({due, estimate, milestone, label, parent, under}) {
        due == [ids.whole + " estimatedCompletionDate"]
        estimate == [ids.whole + " estimatedWorkTime"]
        milestone == [ids.whole + " plans"]
        label == [ids.whole + " labels"]
        // with its place among those there
        parent == [ids.below + " parentWorkEffortId", ids.below + " sequenceNum"]
        under == ids.repeats
    }
})

feature("a file that lacks a column, or has an empty cell, leaves the item its own, and a new item gets the defaults", {
    when() {
        const {whole} = ids
        const few = changedBy(() => read(`Key,Title\n${whole},Fit all the doors`))
        const heads =
            "Key,Title,Type,Status,Priority,Assignee,Reporter,Start,Due,Estimate,Points,Description,Parent,Labels,Milestone,Sprint"
        const empty = changedBy(() => read(`${heads}\n${whole},Fit the doors${",".repeat(14)}`))
        const unread = changedBy(() => read(`Key,Title,Assignee,Parent\n${whole},Fit the doors,Nobody Here,NONE-1`))
        const made = read("Key,Title\nNEW-1,Paint the doors")
        const {purposeEnumId, statusId, priority, sourceReferenceId} = one(WORK, {workEffortId: made.resultList[0].workEffortId})
        return {few, empty, unread, made: [purposeEnumId, statusId, priority, sourceReferenceId]}
    },
    then({few, empty, unread, made}) {
        few.changed == [ids.whole + " workEffortName Fit all the doors"]
        failures(empty.out) == []
        empty.changed == [ids.whole + " workEffortName Fit the doors"]
        unread.changed == []
        warnings(unread.out) ==
            [
                'No one matches the assignee "Nobody Here"; left as it is',
                "The parent NONE-1 is not in the file or the project; left as it is"
            ]
        made == ["WepTask", "WeInPlanning", 5, "NEW-1"]
    }
})

feature("a key that is one item's own and another's original key is that of the item with the title, and of neither without it", {
    when() {
        const {closed, repeats} = ids
        sys(() => call("update#" + WORK, {workEffortId: repeats, sourceReferenceId: closed}))
        const go = (title, more) => {
            const {out, changed} = changedBy(() => read(`Key,Title,Priority\n${closed},${title},7`, more))
            return {
                changed,
                told: [...warnings(out), ...failures(out)],
                planned: Array.from(preview(`Key,Title,Priority\n${closed},${title},7`, more).previewList, row => row.action)
            }
        }
        return {
            byKey: go("Order the wood"),
            byOriginal: go("Oil the hinges"),
            neither: go("Another title"),
            // a tracker's file has its own keys alone
            tracker: changedBy(() => read(`Issue key,Summary,Priority\n${closed},Oil the hinges,8\n${ids.whole},Its own item,8`)),
            title: one(WORK, {workEffortId: ids.whole}).workEffortName
        }
    },
    then({byKey, byOriginal, neither, tracker, title}) {
        const {closed, repeats} = ids
        const told = id => [
            `${closed} is the key of one item and the original key of another; taken for ${id}, which has the title`
        ]
        byKey.changed == [closed + " priority 7"]
        byKey.told == told(closed)
        byOriginal.changed == [repeats + " priority 7"]
        byOriginal.told == told(repeats)
        neither.changed == []
        neither.planned == ["fail"]
        neither.told == [`${closed} is the key of one item and the original key of another, and neither has this title`]
        tracker.changed.includes(repeats + " priority 8")
        tracker.out.createdCount == 1
        title == "Fit the doors"
    }
})
