// The activity of a work item in its Chatter (service/ironstone/shared/ChatterServices.xml, Mantle's get#RecordTimeline;
// design-projects.md §5): a save's changes and its note as one entry, the filters, the commits of the repositories the reader
// may view, and a comment's files, reactions and link. Authorization stays on.
// Run: ./moq test mr-boss --spec WorkItemActivity
const {post, sys, as, one, all, itemOfNobody} = ec.resource.script("component://mr-boss/test/Projects/WorkItemSpecLib.js")
const WORK = "mantle.work.effort.WorkEffort"
const made = {}
const recordOf = recordId => ({recordEntity: WORK, recordId})
const timeline = (recordId, more) => post("Chatter/timeline", {...recordOf(recordId), ...more}, "get").json
const text = html =>
    String(html || "")
        .replace(/<br>/g, "; ")
        .replace(/<[^>]*>/g, "")
const shown = (recordId, more) =>
    Array.from(timeline(recordId, more).entryList || [], entry =>
        [entry.kindLabel, text(entry.changesHtml), text(entry.bodyHtml), entry.title].filter(part => part).join(" | ")
    )
const save = parameters =>
    sys(() => call("ironstone.projects.WorkItemServices.update#WorkItem", {workEffortId: made.item, ...parameters}))

spec({
    setupSpec() {
        login("john.doe")
        made.item = itemOfNobody("BOSS_TEST Active item")
    }
})

feature("what a save changed and the note written with it are one entry, on one page; who may not read the note sees no sign of it", {
    when() {
        const logged = save({
            values: {priority: "2", description: "BOSS_TEST text"},
            note: "<p>BOSS_TEST why</p>",
            hours: 1.5,
            timeDay: "2026-07-02",
            timeComments: "BOSS_TEST looked"
        })
        save({values: {priority: "3"}, note: "<p>BOSS_TEST secret</p>", notePrivate: true})
        save({note: "<p>BOSS_TEST alone</p>"})
        const mantle = more =>
            sys(() =>
                call("mantle.party.CommunicationServices.get#RecordTimeline", {
                    recordEntityName: WORK,
                    recordId: made.item,
                    kinds: "changes,notes",
                    ...more
                })
            )
        const groups = () => Array.from(mantle().entryList, entry => entry.kind + (entry.group ?? ""))
        const first = mantle({pageSize: 2})
        const rest = mantle({pageSize: 2, beforeDate: first.nextBeforeDate, seenKeys: first.nextSeenKeys})
        const ids = all("moqui.entity.EntityAuditLog", {pkPrimaryValue: made.item}).map(row => row.changedInTransactionId)
        const answers = JSON.stringify([mantle(), timeline(made.item)])
        const john = {shown: shown(made.item), groups: groups()}
        const diff = Array.from(timeline(made.item).entryList).find(
            entry => entry.communicationEventId === logged.communicationEventId
        ).diffHtml
        const outcome = {
            john,
            diff,
            joe: as("joe.developer", () => ({shown: shown(made.item), groups: groups(), all: JSON.stringify(timeline(made.item))})),
            pages: [first, rest].map(page => Array.from(page.entryList, entry => entry.kind)),
            withId: ids.filter(id => id && answers.includes(id)).length,
            ids: ids.filter(id => id).length
        }
        // a note brought with a date of its own is no part of the save that brought it
        sys(() =>
            call("update#mantle.party.communication.CommunicationEvent", {
                communicationEventId: logged.communicationEventId,
                entryDate: Number(ec.user.nowTimestamp) - 3600000
            })
        )
        return {...outcome, brought: groups()}
    },
    then({john, joe, pages, withId, ids, diff, brought}) {
        john.shown.slice(0, 4) ==
            [
                "Note | BOSS_TEST alone",
                "Change · Private note | Priority: 2 → 3 | BOSS_TEST secret",
                "Change · Note | Description: Changed (+1 −0); Priority: 5 → 2 | BOSS_TEST why",
                "Change | Status: Set to In Planning"
            ]
        john.shown[4].startsWith("Time logged | BOSS_TEST looked | 1.5 h")
        john.groups == ["note", "note1", "change1", "note2", "change2", "change"]
        joe.shown[1] == "Change | Priority: 2 → 3"
        joe.groups == ["note", "change", "note1", "change1", "change"]
        !joe.all.includes("secret")
        pages == [
            ["note", "note", "change"],
            ["note", "change"]
        ]
        withId == 0
        ids > 0
        diff.includes("BOSS_TEST text")
        brought == ["note", "note1", "change1", "change", "change", "note"]
    }
})

feature("the hours that remained when time was logged are in the time's entry, where the save changed nothing else", {
    when() {
        const workEffortId = itemOfNobody("BOSS_TEST Logged item", {estimatedWorkTime: 2, remainingWorkTime: 2})
        const change = parameters => save({workEffortId, timeDay: "2026-07-02", ...parameters})
        change({hours: 1.5})
        change({values: {remaining: "3"}})
        change({hours: 1, values: {priority: "2"}})
        const lines = kinds => shown(workEffortId, {kinds}).map(line => line.split(" · ")[0])
        return {all: lines(), changes: lines("changes"), time: lines("time").sort()}
    },
    then({all, changes, time}) {
        time == ["Time logged | 1 h", "Time logged | 1.5 h, remaining 0.5 h"]
        changes ==
            [
                "Change | Priority: 5 → 2; Remaining: 3 → 2",
                "Change | Remaining: 0.5 → 3",
                "Change | Remaining: 2 → 0.5",
                "Change | Status: Set to In Planning"
            ]
        all.filter(line => line.startsWith("Change")) == [changes[0], changes[1], changes[3]]
        all.length == 5
    }
})

feature("the filters of a work item: comments, changes, time and commits, as the user chose last for all of them", {
    when() {
        for (const [repositoryId, commitId, summary, ago] of [
            ["iron", "aaaaaaaaaaaa1", "BOSS_TEST a commit", 1000],
            ["acme-portal", "bbbbbbbbbbbb2", "BOSS_TEST elsewhere", 0]
        ])
            sys(() =>
                call("create#mantle.work.effort.WorkEffortGitCommit", {
                    workEffortId: made.item,
                    repositoryId,
                    commitId,
                    summary,
                    authorName: "Ann Author",
                    commitDate: new Date(Date.now() - ago),
                    refName: "refs/heads/main",
                    linkSourceEnumId: "WglsMessage"
                })
            )
        const kinds = value => shown(made.item, {kinds: value}).map(line => line.split(" | ")[0])
        const data = (recordEntity, recordId) => {
            const {filterList, filter, filterPreferenceKey} = post("Chatter/chatterData", {recordEntity, recordId}, "get").json
            return {values: filterList.map(item => item.value).join(), filter, filterPreferenceKey}
        }
        const before = data(WORK, made.item)
        ec.user.setPreference(before.filterPreferenceKey, "changes")
        const chosen = {item: data(WORK, "IRON-3"), project: data(WORK, "IRON")}
        ec.user.setPreference(before.filterPreferenceKey, "files")
        const unknown = data(WORK, "IRON-3").filter
        ec.user.setPreference(before.filterPreferenceKey, "all")
        const terminal = ec.screen
            .makeTest()
            .rootScreen("component://mr-boss/screen/Projects.xml")
            .renderMode("tui")
            .render("Chatter/ChatterTui", {...recordOf(made.item), kinds: "changes"}, null)
        return {
            by: Object.fromEntries(["comments", "changes", "time", "commits"].map(value => [value, kinds(value)])),
            commits: shown(made.item, {kinds: "commits"}),
            bob: as("bob.developer", () => shown(made.item, {kinds: "commits"})),
            before,
            chosen,
            unknown,
            terminal: {status: terminal.status, output: String(terminal.output || "")}
        }
    },
    then({by, commits, bob, before, chosen, unknown, terminal}) {
        by.comments == ["Note", "Private note", "Note"]
        by.changes == ["Change", "Change", "Change"]
        by.time == ["Time logged"]
        by.commits == ["Commit", "Commit"]
        commits == ["Commit | bbbbbbbbbb BOSS_TEST elsewhere", "Commit | aaaaaaaaaa BOSS_TEST a commit"]
        bob == ["Commit | aaaaaaaaaa BOSS_TEST a commit"]
        before == {values: "all,comments,changes,time,commits", filter: "all", filterPreferenceKey: "ironstone.workitem.activity"}
        chosen.item.filter == "changes"
        chosen.project == {values: "all,messages,notes,activities,changes,files", filter: "all", filterPreferenceKey: null}
        unknown == "all"
        terminal.status == 200
        !terminal.output.includes("Error rendering")
        terminal.output.includes("Priority: 2 → 3")
        !terminal.output.includes("BOSS_TEST alone")
        /ChatterTui\?[^"]*kinds=commits/.test(terminal.output)
    }
})

feature("a comment has its files and others' reactions, and a link opens the timeline at it", {
    when() {
        const entryOf = (id, more) => Array.from(timeline(made.item, more).entryList).find(entry => entry.communicationEventId === id)
        const log = (body, more) => post("Chatter/logNote", {...recordOf(made.item), body, ...more})
        const id = log("<p>BOSS_TEST the plan</p>", {
            contentFile: [uploadedFile("plan.txt", "The plan"), uploadedFile("costs.txt", "The costs")]
        }).json.communicationEventId
        const privateId = log("<p>BOSS_TEST hush</p>", {isPrivate: "true"}).json.communicationEventId
        const latest = log("<p>BOSS_TEST the last</p>").json.communicationEventId
        const attachment = communicationEventContentId =>
            post("Chatter/attachment", {...recordOf(made.item), communicationEventContentId}, "get")
        const react = (communicationEventId, reactionKey, on) =>
            post("Chatter/react", {...recordOf(made.item), communicationEventId, reactionKey, on})
        const own = react(id, "like", "true").errors
        const noFile = ["x", {name: "x"}].map(contentFile => log("<p>BOSS_TEST no file</p>", {contentFile}).json.errors)
        const joe = as("joe.developer", () => {
            for (const key of ["thanks", "like", "laugh"]) react(id, key, "true")
            const answered = react(id, "laugh", "false").json.reactions
            const {attachments, reactions, canReact} = entryOf(id)
            return {
                attachments: attachments.map(item => [item.name, attachment(item.id).output]),
                reactions,
                answered,
                canReact,
                hush: react(privateId, "like", "true").errors.replace(privateId, ""),
                none: react("BOSS_TEST_NONE", "like", "true").errors.replace("BOSS_TEST_NONE", ""),
                // a link to a comment he may not read, and to one there never was
                links: [privateId, "BOSS_TEST_NONE"].map(entry => {
                    const {entryKey, entryMessage, entryList} = timeline(made.item, {entry})
                    return [entryKey, entryMessage, entryList[0].communicationEventId === latest]
                })
            }
        })
        const linked = timeline(made.item, {entry: id, kinds: "time", pageSize: 2})
        const after = timeline(made.item, {beforeDate: linked.nextBeforeDate, seenKeys: linked.nextSeenKeys.join()})
        const seen = entryOf(id)
        const deleted = post("Chatter/deleteEntry", {...recordOf(made.item), communicationEventId: id}).json.deleted
        return {
            own,
            noFile,
            joe,
            linked: [linked.entryKey, linked.entryList[0].key, linked.entryMessage],
            id,
            repeated: after.entryList.some(entry => linked.entryList.some(before => before.key === entry.key)),
            seen: {reactions: seen.reactions, canReact: seen.canReact},
            deleted,
            left: all("mantle.forum.ForumReaction", {communicationEventId: id}).length
        }
    },
    then({own, noFile, joe, linked, id, repeated, seen, deleted, left}) {
        own.includes("your own note")
        noFile.every(errors => String(errors).endsWith("What is attached is not a file: attach the file again"))
        joe.attachments ==
            [
                ["plan.txt", "The plan"],
                ["costs.txt", "The costs"]
            ]
        joe.reactions ==
            [
                {key: "like", count: 1, isMine: true, names: "Joe Developer"},
                {key: "thanks", count: 1, isMine: true, names: "Joe Developer"}
            ]
        // what the page shows after a reaction is the answer's own
        joe.answered == joe.reactions
        joe.canReact == true
        joe.hush == joe.none
        joe.hush.includes("not found")
        joe.links ==
            [
                [null, "That comment is not available", true],
                [null, "That comment is not available", true]
            ]
        linked == ["ce-" + id, "ce-" + id, null]
        repeated == false
        seen.reactions.map(item => item.isMine) == [false, false]
        seen.canReact == false
        deleted == true
        left == 0
    }
})
