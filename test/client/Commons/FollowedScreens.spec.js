// The qvue screens that are told of others' changes (moqui.watch.follow, mr-moqui docs/ui/Qvt-Client.md): which of its GETs each has
// watched, below the path it asks them at, and what it reads again when the user takes the changes in: the lists alone, with the user's
// place in them, what they typed and their open dialogs left as they are. The real components on made-up answers; a file's text editor
// is the case that counts most. How a page is told is WebrootWatch (webroot); that these records are told, the acceptance walk EntityWatchWalk.
// Run: ./moq test-client mr-boss --offline --spec FollowedScreens
spec({server: false, timeout: 15})

/** The screen at file (below mr-boss/screen, or component/... of another) on a page of its own: calls has the GETs and POSTs it makes, answers what each is answered. */
function screenPage(file, path, answers, more = {}) {
    const page = browser.newPage({viewport: {width: 1280, height: 900}, settleAfterAction: false})
    page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
        <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head><body><main class="q-page q-pa-sm"><div id="app"></div></main></body></html>`)
    for (const src of ["/libs/vue/vue.global.prod.js", "/libs/quasar/quasar.umd.prod.js", "/js/MoquiLib.js", "/js/MoquiL10n.js", "/js/WebrootWatch.js", "/js/WebrootVue.qvt.js"])
        page.addScript(src)
    page.evaluate(
        async ([file, path, given, more]) => {
            const text = await (await fetch("/files/" + (file.startsWith("component/") ? "" : "component/mr-boss/screen/") + file)).text()
            const part = tag => text.slice(text.indexOf("<" + tag + ">") + tag.length + 2, text.lastIndexOf("</" + tag + ">"))
            const module = {}
            new Function("module", part("script"))(module)
            Object.assign(window, {answers: given, calls: [], follows: [], unshown: []})
            moqui.watch.follow = (vm, path, changed, names) => follows.push({vm, path, changed, names})
            moqui.watch.unshown = (vm, names) => unshown.push(...names)
            moqui.notifyMessages = () => {}
            window.problems = 0
            moqui.handleAjaxError = () => { problems++ }
            moqui.request = async (url, options) => {
                calls.push({url: url.split("?")[0], name: url.split("?")[0].split("/").pop(), params: {...options?.params}, watch: options?.watch})
                const {name} = calls[calls.length - 1]
                // no answer to any (true), or the status of one: {name: status}
                const status = window.down === true ? 503 : window.down?.[name]
                if (status) throw {status}
                const answer = {json: JSON.parse(JSON.stringify(answers[name] || {})), headers: new Headers()}
                // as it was when asked, once the case lets it come: {name: promise}
                await window.slow?.[name]
                return answer
            }
            // the user presses Apply for changes of these GETs: what is asked for then
            window.apply = async names => {
                calls.length = 0
                follows[0].changed({paths: names.map(name => follows[0].path.replace(/\/+$/, "") + "/" + name)})
                await window.settle()
                return calls.map(call => call.name)
            }
            window.settle = async () => { for (let i = 0; i < 3; i++) { await new Promise(resolve => setTimeout(resolve, 0)); await Vue.nextTick() } }
            const app = Vue.createApp({
                data() {
                    return {basePath: "/apps", appRootPath: "/apps", linkBasePath: "/qapps", currentAppName: "Sales", currentPathList: path, currentParameters: {}, labels: {}, ...more.root}
                },
                provide: more.provide || {},
                methods: {addSubscreen() {}, setUrl() {}, getLinkPath: path => path},
                template: '<followed-screen ref="screen"/>'
            })
            app.use(Quasar)
            Object.entries(moqui.qvt.components).forEach(([name, component]) => app.component(name, component))
            app.component("followed-screen", Object.assign(module.exports, {template: part("template")}))
            window.vm = app.mount("#app")
            await window.settle()
            window.screenVm = vm.$refs.screen
            return true
        },
        [file, path, answers, more]
    )
    return page
}
/** What the screen follows, and whether each GET of those names it made was at that path. */
const followed = page =>
    page.evaluate(() => ({
        count: follows.length,
        path: follows[0]?.path,
        names: follows[0]?.names,
        there: calls.filter(call => follows[0]?.names.includes(call.name)).every(call => call.url === follows[0].path + "/" + call.name && call.watch === undefined),
        first: calls.map(call => call.name)
    }))
const apply = (page, ...names) => page.evaluate(names => window.apply(names), names)

feature("Files: its rail and its rows are read again, and the text open in the editor, the selection and the user's place stay", {
    when() {
        const file = name => ({name, path: "Docs/" + name, fileType: "text", isEditableText: true, contentType: "text/plain", isDirectory: false, size: 3, tags: []})
        const page = screenPage("Commons/Files.qvue", ["Commons", "Files"], {
            filesData: {driveList: [{driveId: "D1", isPersonal: true, canWrite: true, driveName: "Mine"}], personalDriveId: "D1"},
            folder: {fileList: ["b.txt", "c.txt", "d.txt"].map(file), folder: {path: "Docs", name: "Docs", canWrite: true, canUpload: true, level: 3},
                drive: {driveId: "D1", driveKindEnumId: "RdkPersonal"}, breadcrumbList: []},
            text: {text: "as it was", digest: "D"},
            versions: {versionList: [{versionName: "V1", shortName: "V1"}]},
            detail: {item: file("d.txt"), drive: {driveId: "D1"}, access: {level: 3}}
        }, {root: {currentParameters: {drive: "D1", path: "Docs", file: "b.txt"}}})
        page.waitFor(() => screenVm.rows.length === 3 && screenVm.detail.item)
        const follow = followed(page)
        // the user ticks two files, looks at the details of one, and writes in the third
        const before = page.evaluate(async () => {
            const [b, c, d] = screenVm.shownRows
            screenVm.checkRow(b, 0)
            screenVm.checkRow(d, 2)
            screenVm.focusIndex = 2
            screenVm.showDetail(d)
            await settle()
            screenVm.openEditor({driveId: "D1", path: c.path, name: c.name})
            await settle()
            return {unshown: unshown.splice(0)}
        })
        page.locator('textarea[name="textBody"]').fill("what I write")
        // others added a file before them, took one of the ticked away, and changed the one that is open here
        const taken = page.evaluate(async () => {
            const [b, c, d] = answers.folder.fileList
            answers.folder.fileList = [{...b, name: "a.txt", path: "Docs/a.txt"}, {...b, name: "aa.txt", path: "Docs/aa.txt"}, {...c, size: 99}, d]
            const asked = await apply(["folder"])
            return {asked, rows: screenVm.shownRows.map(row => row.name), selected: screenVm.selectedKeys, focused: screenVm.focusedRow().name, last: screenVm.lastIndex,
                detail: screenVm.detail.path, editor: {open: screenVm.editor.open, text: document.querySelector('textarea[name="textBody"]').value, digest: screenVm.editor.digest}}
        })
        const rail = apply(page, "filesData")
        // no answer now takes nothing off the page, nor off the details beside the rows
        const down = page.evaluate(async () => {
            screenVm.detail.tab = "versions"
            screenVm.loadDetailTab("versions")
            await settle()
            const details = () => ({item: screenVm.detail.item?.name, tab: screenVm.detail.tab, versions: screenVm.detail.versions?.map(version => version.shortName), error: screenVm.detail.error})
            window.down = true
            await apply(["folder"])
            const out = {rows: screenVm.shownRows.length, selected: screenVm.selectedKeys, error: screenVm.loadError, problems: problems > 0, details: details()}
            window.down = {versions: 503}
            await apply(["folder"])
            out.versionsDown = details().versions
            // the server is back, with another version; and then the file is gone
            window.down = false
            answers.versions.versionList.unshift({versionName: "V2", shortName: "V2"})
            await apply(["folder"])
            out.back = details()
            window.down = {detail: 404}
            await apply(["folder"])
            window.down = false
            out.gone = [screenVm.detail.item, !!screenVm.detail.error]
            return out
        })
        // what the Move dialog asks is another folder than the page's; and the page goes on to a list of another kind
        const other = page.evaluate(async () => {
            calls.length = 0
            screenVm.moveLoad("D1", "")
            const move = calls[0]
            unshown.length = 0
            vm.currentParameters = {view: "recent"}
            await settle()
            return {move: [move.name, move.watch], unshown: unshown.slice(), last: calls[calls.length - 1].name}
        })
        const recent = apply(page, "rows")
        // behind a subscreen the rail and the rows are read again when the user is back
        const behind = page.evaluate(async () => {
            unshown.length = calls.length = 0
            vm.currentPathList = ["Commons", "Files", "Drives"]
            await settle()
            const [dropped, asked] = [unshown.slice(), calls.length]
            vm.currentPathList = ["Commons", "Files"]
            await settle()
            return {dropped, asked, back: calls.map(call => call.name)}
        })
        page.close()
        return {follow, before, taken, rail, down, other, recent, behind}
    },
    then({follow, before, taken, rail, down, other, recent, behind}) {
        follow.count == 1
        follow.path == "/apps/Commons/Files"
        // not detail and preview, which write what was opened last, nor usage, which reads the whole drive
        follow.names == ["filesData", "folder", "rows"]
        follow.there == true
        follow.first.includes("folder")
        before.unshown.every(name => name === "rows") == true
        taken.asked == ["folder", "detail"]
        taken.rows == ["a.txt", "aa.txt", "c.txt", "d.txt"]
        taken.selected == ["Docs/d.txt"]
        taken.focused == "d.txt"
        taken.last == 3
        taken.detail == "Docs/d.txt"
        taken.editor == {open: true, text: "what I write", digest: "D"}
        rail == ["filesData", "usage"]
        down.rows == 4
        down.selected == ["Docs/d.txt"]
        down.error == null
        down.problems == true
        down.details == {item: "d.txt", tab: "versions", versions: ["V1"], error: null}
        down.versionsDown == ["V1"]
        down.back == {item: "d.txt", tab: "versions", versions: ["V2", "V1"], error: null}
        down.gone == [null, true]
        other.move == ["folder", false]
        other.unshown == ["folder"]
        other.last == "rows"
        recent[0] == "rows"
        behind.dropped == ["filesData", "folder", "rows"]
        behind.asked == 0
        behind.back.filter(name => name !== "usage").sort() == ["filesData", "rows"]
    }
})

feature("Files opened at a subscreen asks for its rail and its rows when the user comes to them", {
    when() {
        const page = screenPage("Commons/Files.qvue", ["Commons", "Files", "Drives"], {
            filesData: {driveList: [{driveId: "D1", isPersonal: true, canWrite: true, driveName: "Mine"}], personalDriveId: "D1"},
            folder: {fileList: [], drive: {driveId: "D1"}, breadcrumbList: []}
        })
        const out = page.evaluate(async () => {
            const first = calls.map(call => call.name).filter(name => follows[0].names.includes(name))
            calls.length = 0
            vm.currentPathList = ["Commons", "Files"]
            await settle()
            await settle()
            return {first, then: calls.map(call => call.name).filter(name => follows[0].names.includes(name))}
        })
        page.close()
        return out
    },
    then({first, then}) {
        first == []
        then == ["filesData", "folder"]
    }
})

feature("Knowledge: with no answer to changes taken in the page and the tree stay, and come with the next; only a refusal empties the page", {
    when() {
        const page = screenPage("Commons/Knowledge.qvue", ["Commons", "Knowledge"], {
            setup: {spaceList: [{wikiSpaceId: "S", description: "Space"}], defaultWikiSpaceId: "S", me: {}},
            children: {childList: [{pagePath: "One", name: "One"}]},
            page: {page: {wikiPageId: "K1", wikiSpaceId: "S", pagePath: "", title: "As it was", text: "Text", exists: true, wikiType: "md",
                ...Object.fromEntries(["tags", "records", "links", "attachments", "reviews", "crumbs", "breadcrumbs", "children", "backlinks", "watchers"].map(name => [name, []]))}}
        }, {root: {currentParameters: {wikiPageId: "K1"}}})
        page.waitFor(() => screenVm.page && screenVm.treeNodes.length)
        const follow = followed(page)
        const out = page.evaluate(async () => {
            const now = () => ({title: screenVm.page?.title, gone: screenVm.notAvailable, tree: screenVm.treeNodes.map(node => node.label)})
            answers.page.page.title = "By others"
            answers.children.childList.push({pagePath: "Two", name: "Two"})
            window.down = true
            const down = {asked: (await apply(["page", "children"])).sort(), ...now(), problems}
            window.down = false
            const back = {asked: (await apply(["page", "children"])).sort(), ...now()}
            window.down = {page: 403}
            await apply(["page"])
            return {down, back, refused: now()}
        })
        page.close()
        return {follow, ...out}
    },
    then({follow, down, back, refused}) {
        follow.path == "/apps/Commons/Knowledge"
        // not the versions and their compare, which may be large
        follow.names == ["setup", "children", "page"]
        follow.there == true
        down == {asked: ["children", "page"], title: "As it was", gone: false, tree: ["One"], problems: 2}
        back == {asked: ["children", "page"], title: "By others", gone: false, tree: ["One", "Two"]}
        [refused.title, refused.gone] == [undefined, true]
    }
})

feature("Notes: with no answer to changes taken in the note stays, and comes with the next; what is typed meanwhile is kept", {
    when() {
        const page = screenPage("Commons/Notes.qvue", ["Commons", "Notes"], {
            notes: {noteList: [{wikiPageId: "N1", title: "Mine"}], tagList: [], totalCount: 1},
            note: {page: {wikiPageId: "N1", pageName: "Mine", text: "as it was", currentVersionName: "01", tags: [], records: []}}
        }, {root: {currentParameters: {wikiPageId: "N1"}}})
        page.waitFor(() => screenVm.note)
        const follow = followed(page)
        const out = page.evaluate(async () => {
            const now = () => ({text: screenVm.note && screenVm.text, gone: screenVm.notFound, version: screenVm.baseVersion})
            Object.assign(answers.note.page, {text: "by others", currentVersionName: "02"})
            window.down = true
            const down = {asked: await apply(["note"]), ...now(), problems}
            window.down = false
            const back = {asked: await apply(["note"]), ...now()}
            // typed before the answer is there: the text stays, on the version it was made of
            Object.assign(answers.note.page, {text: "by others again", currentVersionName: "03"})
            const taken = apply(["note"])
            screenVm.text = "by others and me"
            await taken
            const typed = now()
            // typed and saved before an answer that is from before the save: it is asked for again
            const save = version => { answers.saveNote = {currentVersionName: version}; return screenVm.saveNow(null, false) }
            await save("04")
            Object.assign(answers.note.page, {text: "by others and me", currentVersionName: "04"})
            let come
            window.slow = {note: new Promise(resolve => { come = resolve })}
            await apply(["note"])
            screenVm.text = "by others, me and more"
            await save("05")
            Object.assign(answers.note.page, {text: "by others, me and more", currentVersionName: "05"})
            window.slow = null
            come()
            await settle()
            const saved = {...now(), asked: calls.filter(call => call.name === "note").length}
            Object.assign(answers.note.page, {text: "by others again", currentVersionName: "06"})
            screenVm.text = "by others, me and mine"
            // the user gives theirs up for the saved text: not before that is there
            screenVm.conflict = "This note was saved elsewhere"
            window.down = true
            screenVm.reloadNote(true)
            await settle()
            const kept = {...now(), conflict: !!screenVm.conflict}
            window.down = false
            screenVm.reloadNote(true)
            await settle()
            const discarded = {...now(), conflict: !!screenVm.conflict}
            window.down = {note: 403}
            await apply(["note"])
            return {down, back, typed, saved, kept, discarded, refused: now()}
        })
        page.close()
        return {follow, ...out}
    },
    then({follow, down, back, typed, saved, kept, discarded, refused}) {
        follow.path == "/apps/Commons/Notes"
        follow.names == ["notes", "note"]
        follow.there == true
        down == {asked: ["note"], text: "as it was", gone: false, version: "01", problems: 1}
        back == {asked: ["note"], text: "by others", gone: false, version: "02"}
        typed == {text: "by others and me", gone: false, version: "02"}
        saved == {text: "by others, me and more", gone: false, version: "05", asked: 2}
        kept == {text: "by others, me and mine", gone: false, version: "05", conflict: true}
        discarded == {text: "by others again", gone: false, version: "06", conflict: false}
        [refused.text, refused.gone] == [null, true]
    }
})

feature("a record's files are read again, and an upload being filled in stays", {
    when() {
        const page = screenPage("Shared/RecordFiles.qvue", ["Sales"], {
            filesData: {visible: true, record: {title: "R"}, hasContent: true, canUpload: true, fileList: [], fileCount: 0, typeOptions: []}
        }, {provide: {mRecordPanel: {kind: "recordFiles", recordEntity: "mantle.request.Request", recordId: "R1", appRoot: "Sales"}}})
        page.waitFor(() => screenVm.state === "ready")
        const follow = followed(page)
        page.evaluate(async () => { screenVm.uploadOpen = true; await settle(); return true })
        const field = '[name="description"]'
        page.locator(field).fill("The signed one")
        const taken = page.evaluate(async field => {
            Object.assign(answers.filesData, {fileCount: 1, fileList: [{contentKey: "{}", fileName: "theirs.pdf", hasFile: true}]})
            const asked = await apply(["filesData"])
            return {asked, shown: document.body.innerText.includes("theirs.pdf"), text: document.querySelector(field).value}
        }, field)
        // a click on a file shows a kind that has a view here, says what there is to say of one with none, and downloads any other
        const opened = page.evaluate(async () => {
            const hrefs = []
            const click = HTMLAnchorElement.prototype.click
            HTMLAnchorElement.prototype.click = function() { hrefs.push(this.getAttribute("href").split("?")[0]) }
            const shown = []
            const file = Vue.reactive({fileName: "theirs", drivePath: "R1/theirs", contentKey: "{}"})
            for (const answer of [{kind: "archive", rows: [["a.txt", 3000]]}, {kind: "none"}, {kind: "spreadsheet", rows: [["b", 3]]},
                {kind: "none", advice: "Save it as DOCX"}, {kind: "none", reasonCode: "busy", reason: {text: "Busy now", again: true}}]) {
                answers.preview = answer
                screenVm.openFile(file)
                await settle()
                const dialog = document.querySelector(".q-dialog:last-of-type .q-card")?.innerText || ""
                shown.push(screenVm.preview.open && ["a.txt", "2.9 KB", "Save it as DOCX", "Busy now", "Try again"].filter(text => dialog.includes(text)))
            }
            // the last again, an SVG picture by then, drawn from its text
            answers.preview = {kind: "image", svgText: "<svg/>"}
            screenVm.showSheet(null)
            await settle()
            shown.push(screenVm.preview.src)
            HTMLAnchorElement.prototype.click = click
            screenVm.preview = screenVm.emptyPreview()
            await settle()
            return {shown, hrefs}
        })
        // the server gives no answer now: the panel stays as it is, and only one that never loaded is not shown
        const down = page.evaluate(async field => {
            window.down = true
            await apply(["filesData"])
            const out = {state: screenVm.state, shown: document.body.innerText.includes("theirs.pdf"), text: document.querySelector(field)?.value, problems}
            screenVm.state = "loading"
            screenVm.load()
            await settle()
            return {...out, first: screenVm.state}
        }, field)
        page.close()
        return {follow, taken, opened, down}
    },
    then({follow, taken, opened, down}) {
        opened == {shown: [["a.txt", "2.9 KB"], false, [], ["Save it as DOCX"], ["Busy now", "Try again"], "data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E"],
            hrefs: ["/apps/Sales/RecordFiles/download"]}
        down == {state: "ready", shown: true, text: "The signed one", problems: 1, first: "hidden"}
        follow.path == "/apps/Sales/RecordFiles"
        follow.names == ["filesData"]
        follow.there == true
        taken == {asked: ["filesData"], shown: true, text: "The signed one"}
    }
})

feature("Calendar: its events are read again, after the calendars when those changed, and not behind an event's own page", {
    when() {
        const page = screenPage("Commons/Calendar.qvue", ["Commons", "Calendar"], {
            calendarSetup: {calendarList: [{calendarId: "C1", calendarName: "Mine", group: "own"}], todayText: "2026-12-27", timeZone: "UTC",
                defaults: {view: "week", weekStart: 0, dayStart: 8, dayEnd: 18, hiddenCalendarIds: []}, me: {}},
            calendarEvents: {eventList: []}
        })
        page.waitFor(() => screenVm.ready && !screenVm.loadingEvents && calls.some(call => call.name === "calendarEvents"))
        const follow = followed(page)
        const [events, setup] = [apply(page, "calendarEvents"), apply(page, "calendarEvents", "calendarSetup")]
        const behind = page.evaluate(async () => {
            vm.currentPathList = ["Commons", "Calendar", "EventDetails"]
            await settle()
            const out = {unshown: unshown.slice(), asked: await apply(["calendarEvents"])}
            calls.length = 0
            vm.currentPathList = ["Commons", "Calendar"]
            await settle()
            return {...out, back: calls.map(call => call.name)}
        })
        page.close()
        return {follow, events, setup, behind}
    },
    then({follow, events, setup, behind}) {
        follow.path == "/apps/Commons/Calendar"
        follow.names == ["calendarSetup", "calendarEvents"]
        follow.there == true
        events == ["calendarEvents"]
        setup == ["calendarSetup", "calendarEvents"]
        behind == {unshown: ["calendarSetup", "calendarEvents"], asked: [], back: ["calendarSetup", "calendarEvents"]}
    }
})

feature("A board: back on the list of boards the user has it open no more, so the others do not see them there", {
    when() {
        const page = screenPage("component/basic-comms/screen/BasicComms/Boards/Board.qvue", ["Comms", "Boards", "Board"], {
            notesBoards: {boards: [{wikiPageId: "B1", title: "Plan"}], changed: []},
            // a scene that cannot be read: the page without the editor
            board: {title: "Plan", canEdit: true, scene: "no scene", versionList: []}
        }, {root: {currentParameters: {wikiPageId: "B1"}}})
        page.waitFor(() => !!screenVm.board)
        const follow = followed(page)
        const list = page.evaluate(async () => {
            unshown.length = calls.length = 0
            vm.currentParameters = {}
            await settle()
            return {unshown: unshown.slice(), asked: calls.map(call => call.name), boards: screenVm.boards.length}
        })
        page.close()
        return {follow, list}
    },
    then({follow, list}) {
        follow.names == ["board", "notesBoards"]
        follow.there == true
        follow.first == ["board"]
        list == {unshown: ["board"], asked: ["notesBoards"], boards: 1}
    }
})

feature("Backlog: its lists are read again, and the title being typed, the ticked items and an open sprint form stay", {
    when() {
        const row = id => ({workEffortId: id, workEffortName: id, url: "#" + id})
        const page = screenPage("Projects/WorkItems/Backlog.qvue", ["Projects", "WorkItems", "Backlog"], {
            backlog: {backlog: {project: {workEffortId: "P", canUpdate: true, canManage: true, isOpen: true, sprintsOn: true, unitLabel: "h"},
                filters: {typeOptions: [{value: "WepTask", label: "Task"}], assigneeOptions: [], labelOptions: [], componentOptions: [], epicOptions: []},
                sprintList: [], backlogList: [row("P-1"), row("P-2")], newSprint: {workEffortName: "Sprint 1", startDay: "", endDay: ""}}}
        }, {root: {currentParameters: {rootWorkEffortId: "P"}}})
        page.waitFor(() => !!screenVm.backlog)
        const follow = followed(page)
        page.getByLabel("Add a work item", {exact: true}).fill("Half a tit")
        page.evaluate(async () => { screenVm.toggle(screenVm.backlog.backlogList[1]); screenVm.openSprintForm(null); await settle(); return true })
        page.locator('[name="workEffortName"]').fill("My sprint")
        const taken = page.evaluate(async () => {
            answers.backlog.backlog.backlogList.unshift({workEffortId: "P-3", workEffortName: "Theirs", url: "#"})
            const asked = await apply(["backlog"])
            return {asked, rows: screenVm.backlog.backlogList.map(row => row.workEffortId), selected: screenVm.selectedIds, title: screenVm.quick.name,
                sprint: screenVm.sprintForm.open && document.querySelector('[name="workEffortName"]').value}
        })
        page.close()
        return {follow, taken}
    },
    then({follow, taken}) {
        follow.path == "/apps/Projects/WorkItems/Backlog"
        follow.names == ["backlog"]
        follow.there == true
        taken == {asked: ["backlog"], rows: ["P-3", "P-1", "P-2"], selected: ["P-2"], title: "Half a tit", sprint: "My sprint"}
    }
})

feature("Timeline, of work items and of a mounted schedule, and Team planner read their bars again", {
    when() {
        const timeline = {timeline: {project: {workEffortId: "P", canUpdate: true}, todayText: "2026-12-27", rowList: [], planItemList: [], dependencyList: [], holidayList: [],
            filters: {typeOptions: [], assigneeOptions: [], sprintOptions: [], milestoneOptions: []}}}
        const seen = (file, path, answers, name) => {
            const page = screenPage(file, path, answers, {root: {currentParameters: {rootWorkEffortId: "P"}}})
            const out = {follow: followed(page), asked: apply(page, name)}
            page.close()
            return out
        }
        const file = "Projects/WorkItems/Timeline.qvue"
        return {
            items: seen(file, ["Projects", "WorkItems", "Timeline"], {timeline}, "timeline"),
            shifts: seen(file, ["People", "Time", "ShiftRoster"], {schedule: {resource: {}}}, "schedule"),
            planner: seen("Projects/Resources/TeamPlanner.qvue", ["Projects", "Resources", "TeamPlanner"], {plan: {planner: {fromDate: "2026-12-21", thruDate: "2026-12-27", today: "2026-12-27",
                personList: [], placeholderList: [], projectList: [], weekList: [], roleOptions: [], options: {projectOptions: [], skillOptions: [], requestProjectOptions: []}}}}, "plan")
        }
    },
    then({items, shifts, planner}) {
        items.follow.path == "/apps/Projects/WorkItems/Timeline"
        items.follow.names == ["timeline", "schedule"]
        items.asked == ["timeline"]
        shifts.follow.path == "/apps/People/Time/ShiftRoster"
        shifts.asked == ["schedule"]
        planner.follow.path == "/apps/Projects/Resources/TeamPlanner"
        planner.follow.names == ["plan"]
        planner.asked == ["plan"]
        ;[items, shifts, planner].every(one => one.follow.there && one.follow.first.length === 1) == true
    }
})
