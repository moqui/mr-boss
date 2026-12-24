// The custom fields of a work item (WorkItemCustom.js; mr-mantle's WorkCustomFields.js) on its page, in Edit, New, Projects' list, a bulk
// change, an import, its history and its notices: saved with the item's own fields under the rules of its flow, a field limited to others
// told to nobody else, and none to a client contact. The type Bug Fix of the demo's IRON has a flow of the spec's. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemCustomFields
const {render, post, ask, one, all, as, sys, pageOf, rows, keep, itemOfNobody} = ec.resource.script(
    "component://mr-boss/test/Projects/WorkItemSpecLib.js"
)
const WORK = "mantle.work.effort.WorkEffort"
const RULE = "mantle.work.effort.WorkFieldRule"
const FLOW = "BOSS_TEST_CUSTOM"
const PLACE = "Projects/WorkItems/WorkItemDetail"
const UPDATE = "projects.WorkItemServices.update#WorkItem"
const fieldIds = []
const define = (fieldKey, more) =>
    fieldIds.push(
        sys(() =>
            call("org.moqui.impl.CustomFieldServices.store#CustomField", {
                entityName: WORK,
                fieldKey,
                label: "Wic " + fieldKey,
                fieldTypeEnumId: "CftText",
                showInList: "Y",
                isFilter: "Y",
                screens: [PLACE],
                ...more
            })
        ).customFieldId
    )
const rule = (fieldName, ruleEnumId, statusId) =>
    sys(() => call("create#" + RULE, {statusFlowId: FLOW, fieldName, ruleEnumId, statusId}))
const item = (name, more) =>
    itemOfNobody("BOSS_TEST Custom " + name, {
        purposeEnumId: "WepFix",
        statusId: "WeInProgress",
        assignToPartyId: "ORG_ZIZI_JD",
        ...more
    })
const stored = workEffortId => one(WORK, {workEffortId})
const valuesOf = workEffortId => stored(workEffortId).customFields || {}
const give = (workEffortId, customFields) => sys(() => call("update#" + WORK, {workEffortId, customFields}))
const factOf = (workEffortId, name) =>
    pageOf(workEffortId)
        .factGroups.flatMap(group => Array.from(group.facts))
        .find(fact => fact.field === "customFields." + name)
// a service of Mantle as a screen of the app calls it
const asked = (name, parameters) => sys(() => call(name, parameters))
const csv = parameters => render("apps/Projects/WorkItems/List", {list: "all", ...parameters}, "csv").output

spec({
    setupSpec() {
        login("john.doe")
        define("severity", {
            fieldTypeEnumId: "CftChoice",
            options: [
                {optionValue: "high", label: "Very high"},
                {optionValue: "low", label: "Quite low"}
            ],
            typeFieldName: "purposeEnumId",
            recordTypes: ["WepFix"]
        })
        define("weight", {fieldTypeEnumId: "CftDecimal"})
        define("dock")
        define("hush", {limitToGroups: "Y", userGroups: [{userGroupId: "ADMIN", mayChange: "Y"}]})
        sys(() => {
            call("create#moqui.basic.StatusFlow", {
                statusFlowId: FLOW,
                statusTypeId: "WorkEffort",
                description: "BOSS_TEST custom"
            })
            call("create#mantle.work.effort.WorkFlow", {statusFlowId: FLOW})
            for (const [statusId, toStatusId] of [
                ["WeInPlanning", "WeInProgress"],
                ["WeInProgress", "WeInReview"],
                ["WeInReview", "WeInProgress"]
            ])
                call("create#moqui.basic.StatusFlowTransition", {
                    statusFlowId: FLOW,
                    statusId,
                    toStatusId,
                    transitionName: toStatusId
                })
            call("create#mantle.work.effort.WorkTypeFlow", {workEffortId: "IRON", purposeEnumId: "WepFix", statusFlowId: FLOW})
        })
        rule("custom:severity", "WfrRequired", "WeInReview")
        rule("custom:dock", "WfrReadOnly", "WeInReview")
    },
    cleanupSpec() {
        for (const customFieldId of fieldIds)
            sys(() => call("org.moqui.impl.CustomFieldServices.end#CustomField", {customFieldId}))
        sys(() => {
            ec.entity.find("mantle.work.effort.WorkTypeFlow").condition("statusFlowId", FLOW).deleteAll()
            for (const entity of [
                RULE,
                "mantle.work.effort.WorkFlow",
                "moqui.basic.StatusFlowTransition",
                "moqui.basic.StatusFlow"
            ])
                ec.entity.find(entity).condition("statusFlowId", FLOW).deleteAll()
        })
    }
})

feature(
    "a move that lacks a custom field opens Edit with it marked, one save fills it and moves the item, and a rule holds for a change of it",
    {
        allowMessageErrors: true,
        when() {
            const id = item("fill")
            give(id, {hush: "secret"})
            // by one who does not see every field
            const [moved, form] = as("joe.developer", () => [
                post("WorkItems/WorkItemDetail/changeStatus", {workEffortId: id, toStatusId: "WeInReview"}),
                render("apps/Projects/WorkItems/WorkItemDetail/Edit", {workEffortId: id})
            ])
            const read = {status: "WeInProgress", title: "BOSS_TEST Custom fill"}
            const send = more =>
                post("WorkItems/WorkItemDetail/Edit/save", {
                    workEffortId: id,
                    title: read.title,
                    status: "WeInReview",
                    readValues: JSON.stringify(read),
                    customFieldsScreen: PLACE,
                    customFieldsRead: '{"severity":null,"weight":null,"dock":null}',
                    "customFields.severity": "",
                    "customFields.dock": "",
                    "customFields.weight": "",
                    ...more
                })
            const lacks = send({}).errors
            const filled = send({"customFields.severity": "high", "customFields.weight": "2.50"})
            const after = [stored(id).statusId, valuesOf(id).severity, String(valuesOf(id).weight)]
            const locked = ask(UPDATE, {workEffortId: id, values: {}, custom: {"customFields.dock": "7"}}).errors
            const fact = factOf(id, "dock")
            // someone else changed it since the form was opened
            give(id, {weight: "7"})
            const late = ask(UPDATE, {
                workEffortId: id,
                values: {},
                custom: {customFieldsScreen: PLACE, customFieldsRead: '{"weight":"2.5"}', "customFields.weight": "3"}
            }).errors
            return {
                moved,
                form,
                lacks,
                filled,
                after,
                locked,
                fact,
                late,
                severity: factOf(id, "severity"),
                weight: String(valuesOf(id).weight)
            }
        },
        then({moved, form, lacks, filled, after, locked, fact, late, severity, weight}) {
            moved.location.includes("_openDialog=WorkItemEditDialog")
            !form.broken
            form.output.includes("For status In Review it needs: Wic severity")
            form.output.includes("Wic severity *")
            !form.output.includes("secret") && !form.output.includes("hush")
            form.output.includes('focus-field="customFields.severity"')
            lacks.includes("Wic severity is required in status In Review")
            filled.errors == ""
            after == ["WeInReview", "high", "2.5"]
            locked.includes("Wic dock cannot be changed in status In Review")
            fact.text == "–" && fact.empty == true && fact.widget == null
            severity.text == "Very high" && severity.widget == "form"
            late.includes("changed meanwhile") && late.includes("Wic weight")
            weight == "7"
        }
    }
)

feature("the form that opens again after a conflict has the values typed, and its save keeps what someone else gave meanwhile", {
    allowMessageErrors: true,
    when() {
        const id = item("again")
        give(id, {weight: "1"})
        const send = more =>
            post("WorkItems/WorkItemDetail/Edit/save", {workEffortId: id, title: "Mine", customFieldsScreen: PLACE, ...more})
        sys(() => call("update#" + WORK, {workEffortId: id, workEffortName: "Theirs"}))
        send({
            readValues: '{"title":"BOSS_TEST Custom again"}',
            customFieldsRead: '{"weight":"1","dock":null}',
            "customFields.weight": "2.5",
            "customFields.dock": ""
        })
        const form = render("apps/Projects/WorkItems/WorkItemDetail/Edit", {workEffortId: id}).output
        const customStart = /customStart':'([^']*)'/.exec(form)?.[1].replaceAll("&quot;", '"')
        const unsaved = String(valuesOf(id).weight)
        give(id, {dock: "theirs"})
        const second = () =>
            send({
                readValues: '{"title":"Theirs"}',
                customFieldsRead: '{"weight":"2.5","dock":null}',
                customStart,
                "customFields.weight": "2.5",
                "customFields.dock": ""
            }).errors
        return {form, unsaved, errors: second(), values: valuesOf(id), title: stored(id).workEffortName}
    },
    then({form, unsaved, errors, values, title}) {
        unsaved == "1"
        form.includes("'customFields.weight':'2.5'")
        errors == ""
        values.dock == "theirs"
        String(values.weight) == "2.5"
        title == "Mine"
    }
})

feature("the history and the notice of a change name the custom fields that their reader sees", {
    allowMessageErrors: true,
    when() {
        const id = item("told", {assignToPartyId: "ORG_ZIZI_BD"})
        const saved = ask(UPDATE, {
            workEffortId: id,
            values: {priority: "2"},
            custom: {"customFields.severity": "low", "customFields.hush": "secret"}
        })
        const alone = ask(UPDATE, {workEffortId: id, values: {}, custom: {"customFields.hush": "secret 2"}})
        assert(ec.factory.waitWorkerPoolEmpty(50), "The notices were not sent")
        const history = () =>
            sys(() =>
                ec.resource
                    .script("component://mr-mantle/service/mantle/work/WorkHistory.js")
                    .entries(id, null, 10)
                    .map(entry => entry.text)
            )
        const notices = all("moqui.security.user.NotificationMessageByUser", {topic: "WorkItemChanged", userId: "ORG_ZIZI_BD"})
            .map(row => JSON.parse(row.messageJson))
            .filter(row => row.recordId === id)
            .map(row => row.summary)
        return {saved, alone, john: history(), bob: as("bob.developer", history), notices}
    },
    then({saved, alone, john, bob, notices}) {
        saved.errors == "" && alone.errors == ""
        john[0] == "Wic hush: secret → secret 2"
        john[1] == "Priority: 5 → 2\nWic hush: Set to secret\nWic severity: Set to Quite low"
        bob[0] == "Priority: 5 → 2\nWic severity: Set to Quite low"
        notices == ["Priority: 5 → 2; Wic severity: Set to Quite low"]
    }
})

feature("Projects' list finds, orders and exports by a custom field, and a bulk change sets one and clears another", {
    allowMessageErrors: true,
    when() {
        const [light, heavy] = ["light", "heavy"].map(name => item(name))
        give(light, {weight: "9", dock: "A", hush: "secret 1"})
        give(heavy, {weight: "10", dock: "B", hush: "secret 2"})
        const found = filters =>
            rows({list: "all", filters: {text: "BOSS_TEST Custom", ...filters}}).rowList.map(row => row.workEffortId)
        const order = rows({list: "all", filters: {"customFields.weight_from": "9"}, orderByField: "-customFields.weight"})
        const bob = as("bob.developer", () => ({
            hidden: found({"customFields.hush": "secret 1"}).length === found({}).length,
            out: csv({text: "BOSS_TEST Custom"})
        }))
        const bulk = post("WorkItems/List/bulkAction", {
            bulk: "edit",
            selectedIds: [light, heavy].join(),
            keep: keep(),
            customFieldsScreen: PLACE,
            customFieldsRead: '{"severity":null}',
            "customFields.severity": "high",
            "customFields.weight": "",
            clearCustom: "customFields.dock"
        })
        return {
            light,
            heavy,
            nine: found({"customFields.weight": "9.0"}),
            order: order.rowList.map(row => row.workEffortId).filter(id => [light, heavy].includes(id)),
            shown: order.rowList.find(row => row.workEffortId === heavy)["customFields.weight"],
            bob,
            bulk: bulk.errors,
            values: [light, heavy]
                .map(valuesOf)
                .map(({severity, weight, dock}) => [severity, String(weight), dock ?? null].join()),
            kept: ec.resource
                .script("component://mr-boss/service/ironstone/projects/WorkItemFind.js")
                .kept('{"list":"all","customFields.weight":"9","nosuch":"1"}')
        }
    },
    then({light, heavy, nine, order, shown, bob, bulk, values, kept}) {
        nine == [light]
        order == [heavy, light]
        String(shown) == "10"
        bob.hidden == true
        bob.out.includes("Wic weight") && !bob.out.includes("secret") && !bob.out.includes("hush")
        bulk == ""
        values == ["high,9,", "high,10,"]
        kept["customFields.weight"] == "9" && !("nosuch" in kept)
    }
})

feature("a client contact is told of no custom field: not on the page, in the list, by a find or in a save", {
    allowMessageErrors: true,
    when() {
        const id = as("sheldon.acme", () => rows({list: "all"}).rowList[0].workEffortId)
        give(id, {dock: "ours alone"})
        return as("sheldon.acme", () => ({
            id,
            page: render("apps/Projects/WorkItems/WorkItemDetail", {workEffortId: id}).output,
            list: csv({}),
            sameFind: rows({list: "all", filters: {"customFields.dock": "none such"}}).rowCount === rows({list: "all"}).rowCount,
            save: ask(UPDATE, {workEffortId: id, values: {}, custom: {"customFields.dock": "theirs"}}).errors,
            kept: valuesOf(id).dock
        }))
    },
    then({id, page, list, sameFind, save, kept}) {
        page.includes(id) && page.includes("Priority") && !page.includes("Wic ") && !page.includes("ours alone")
        list.includes(id) && !list.includes("Wic ") && !list.includes("ours alone")
        sameFind == true
        save != ""
        kept == "ours alone"
    }
})

feature(
    "a column of a file fills the custom field of its name, a value that is none of it fails its row, and what is made without a form gets the defaults",
    {
        allowMessageErrors: true,
        when() {
            define("origin", {defaultValue: "Phone", isRequired: "Y"})
            const parameters = {
                rootWorkEffortId: "IRON",
                customPlace: PLACE,
                fileText: [
                    "Key,Title,Type,Wic severity,weight,Wic dock",
                    "WIC-1,BOSS_TEST Custom row one,Bug,very HIGH,3.5,D1",
                    "WIC-2,BOSS_TEST Custom row two,Bug,huge,,",
                    "WIC-3,BOSS_TEST Custom row three,Task,low,,D3"
                ].join("\n")
            }
            const preview = asked("mantle.work.WorkItemImportServices.preview#WorkItems", parameters)
            const made = asked("mantle.work.WorkItemImportServices.import#WorkItems", parameters)
            const [first, , third] = made.resultList
            const update = asked("mantle.work.WorkItemImportServices.import#WorkItems", {
                ...parameters,
                existingPolicy: "update",
                fileText: "Key,Title,Type,Wic severity\nWIC-1,BOSS_TEST Custom row one,Bug,Quite low"
            })
            return {
                columns: Array.from(preview.customColumnList, ({label}) => label).join(),
                actions: preview.previewList.map(row => row.action).join(),
                problem: preview.previewList[1].problems.join(),
                failed: made.failureList.map(row => row.error).join(),
                one: valuesOf(first.workEffortId),
                three: valuesOf(third.workEffortId),
                warned: made.warningList.map(row => row.warning).join(),
                updated: update.updatedCount
            }
        },
        then({columns, actions, problem, failed, one, three, warned, updated}) {
            columns == "Wic severity,Wic weight,Wic dock"
            actions == "create,fail,create"
            problem.includes("Wic severity: huge is not one of the options")
            failed == problem
            one.severity == "low" && String(one.weight) == "3.5" && one.dock == "D1" && one.origin == "Phone"
            three.severity == null && three.dock == "D3" && three.origin == "Phone"
            warned.includes("Wic severity is not for this type of item")
            updated == 1
        }
    }
)

feature(
    "a copy has the custom field that a rule requires in the first status, and says of one its user does not see that there is one",
    {
        allowMessageErrors: true,
        when() {
            rule("custom:severity", "WfrRequired", "WeInPlanning")
            rule("custom:hush", "WfrRequired", "WeInPlanning")
            try {
                const top = item("copied")
                const below = item("copied below", {parentWorkEffortId: top})
                for (const id of [top, below]) give(id, {severity: "high", hush: "secret"})
                const copy = username =>
                    as(username, () =>
                        ask("projects.WorkItemServices.copy#WorkItem", {workEffortId: top, rootWorkEffortId: "IRON"})
                    )
                const [joe, john] = [copy("joe.developer"), copy("john.doe")]
                const values = out =>
                    [top, below].map(id => {
                        const {severity, hush} = valuesOf(out.copies[id])
                        return [severity, hush ?? "none"].join()
                    })
                const bulk = ask("projects.WorkItemServices.bulk#WorkItems", {action: "copy", workEffortIds: [top]})
                give(below, {severity: null})
                return {joe, john, values: [joe, john].map(values), bulk, lacks: copy("john.doe").errors}
            } finally {
                sys(() => ec.entity.find(RULE).condition({statusFlowId: FLOW, statusId: "WeInPlanning"}).deleteAll())
            }
        },
        then({joe, john, values, bulk, lacks}) {
            joe.errors == ""
            john.errors == ""
            values ==
                [
                    ["high,none", "high,none"],
                    ["high,secret", "high,secret"]
                ]
            joe.message.includes("2 values of custom fields that you may not see were not copied") &&
                !joe.message.includes("hush")
            bulk.errors == "" && bulk.failures.length == 0
            lacks.includes("Wic severity is required in status In Planning")
        }
    }
)

feature("an import reads back what the list exports, and a file with no Type column leaves the type", {
    allowMessageErrors: true,
    when() {
        define("contact", {fieldTypeEnumId: "CftParty"})
        define("caller", {fieldTypeEnumId: "CftUser"})
        define("visit", {fieldTypeEnumId: "CftDateTime"})
        define("sides", {
            fieldTypeEnumId: "CftChoices",
            options: [
                {optionValue: "lf", label: "Left, front"},
                {optionValue: "l", label: "Left"},
                {optionValue: "b", label: "Back"}
            ]
        })
        const id = item("round trip")
        const had = {
            contact: "ORG_ZIZI_BD",
            caller: "ORG_ZIZI_JD",
            visit: "2026-12-28T09:30:45Z",
            sides: ["lf", "b"],
            severity: "high",
            weight: "1234.5678",
            dock: "Gate 4, north"
        }
        give(id, had)
        // the item is found by the key that the export has
        sys(() => call("update#" + WORK, {workEffortId: id, sourceReferenceId: id}))
        const read = workEffortId => JSON.stringify(valuesOf(workEffortId), Object.keys(had).sort())
        const go = (fileText, existingPolicy) =>
            asked("mantle.work.WorkItemImportServices.import#WorkItems", {
                rootWorkEffortId: "IRON",
                customPlace: PLACE,
                existingPolicy,
                fileText
            })
        const file = csv({text: "BOSS_TEST Custom round trip"}).replace(/^\ufeff/, "")
        const before = read(id)
        const back = go(file, "update")
        const after = read(id)
        const made = go(file.replaceAll(id, "WIC-RT"), "update")
        const copy = made.resultList[0]?.workEffortId
        const contact = (who, key = "WIC-U") =>
            as("joe.developer", () =>
                go(`Key,Title,Status,Type,Wic contact\n${key},BOSS_TEST Custom unseen,In Progress,Bug,${who}`, "update")
            ).failureList.map(row => row.error)
        // a party that the item has stays, though who imports does not see it
        const theirs = item("theirs")
        sys(() => call("update#" + WORK, {workEffortId: theirs, sourceReferenceId: theirs}))
        give(theirs, {contact: "BOSS_SAL_ACC_FABRIKAM"})
        const unchanged = contact("BOSS_SAL_ACC_FABRIKAM: Fabrikam", theirs)
        const plain = go(`Key,Title,Status,Wic severity\n${id},BOSS_TEST Custom round trip,In Progress,Quite low`, "update")
        return {
            failed: [back, made, plain].flatMap(out => out.failureList.map(row => row.error)).concat(unchanged),
            same: before === after,
            copy: copy ? valuesOf(copy) : {},
            // one that is not there and one that the user does not see are refused in the same words
            refused: ["NO_SUCH: Somebody", "BOSS_SAL_ACC_FABRIKAM: Fabrikam"].flatMap(contact),
            type: stored(id).purposeEnumId,
            severity: valuesOf(id).severity,
            warned: plain.warningList.map(row => row.warning).join()
        }
    },
    then({failed, same, copy, refused, type, severity, warned}) {
        failed == []
        same == true
        copy.contact == "ORG_ZIZI_BD" && copy.caller == "ORG_ZIZI_JD"
        Array.from(copy.sides).sort().join() == "b,lf"
        copy.severity == "high" && String(copy.weight) == "1234.5678" && copy.dock == "Gate 4, north"
        refused ==
            ["Wic contact: There is no party NO_SUCH: Somebody", "Wic contact: There is no party BOSS_SAL_ACC_FABRIKAM: Fabrikam"]
        type == "WepFix"
        severity == "low"
        warned == ""
    }
})

feature("New asks for a required custom field, and a quick way to add an item goes on in the New form", {
    allowMessageErrors: true,
    when() {
        define("asked", {isRequired: "Y"})
        const form = render("apps/Projects/WorkItems/NewItem", {rootWorkEffortId: "IRON"})
        const send = more =>
            post("WorkItems/NewItem/create", {
                rootWorkEffortId: "IRON",
                title: "BOSS_TEST Custom new",
                type: "WepFix",
                priority: "5",
                customFieldsScreen: PLACE,
                "customFields.asked": "",
                ...more
            })
        const without = send({}).errors
        const made = send({"customFields.asked": "yes", "customFields.severity": "low", "customFields.origin": "Mail"})
        const [row] = all(WORK, {workEffortName: "BOSS_TEST Custom new"})
        const quick = post("WorkItems/List/quickAdd", {
            workEffortName: "BOSS_TEST Custom quick",
            purposeEnumId: "WepTask",
            projectId: "IRON",
            keep: keep()
        })
        // and with what a rule of the type's flow requires: a custom field, and one of the item's own
        rule("custom:severity", "WfrRequired", "WeInPlanning")
        rule("due", "WfrRequired", "WeInPlanning")
        const ruled = as("bob.developer", () =>
            ec.resource
                .script("component://mr-boss/service/ironstone/projects/WorkItemCreate.js")
                .goesOn({rootWorkEffortId: "IRON", values: {title: "BOSS_TEST Custom quick", type: "WepFix"}})
        )
        sys(() => ec.entity.find(RULE).condition({statusFlowId: FLOW, statusId: "WeInPlanning"}).deleteAll())
        return {
            form,
            without,
            ruled,
            made: made.errors,
            values: row?.customFields || {},
            quick: quick.location,
            unmade: all(WORK, {workEffortName: "BOSS_TEST Custom quick"}).length
        }
    },
    then({form, without, ruled, made, values, quick, unmade}) {
        !form.broken && form.output.includes("Wic asked") && form.output.includes("Wic severity")
        without.includes("Wic asked is required")
        made == ""
        values.asked == "yes" && values.severity == "low" && values.origin == "Mail"
        quick.includes("_openDialog=NewWorkItemDialog")
        unmade == 0
        ruled == "Not added yet, as a work item needs: Wic asked, Wic severity, Due"
    }
})
