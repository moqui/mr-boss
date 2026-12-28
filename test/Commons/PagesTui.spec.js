// The pages of Knowledge and the notes in a terminal (screen/Commons/KnowledgeTui.xml and NotesTui.xml, service/ironstone/commons/
// KnowledgeServices.xml get#PageLive, get#PageEdit, save#PageText): a page someone writes is read as they write it, with who they are;
// who may change it saves their own text of it, or of a section, with what others wrote meanwhile in it; where both changed the same
// lines nothing is written until they say so. Bob Developer, who may only read the handbook, is told what the browser tells him.
// What a version changed is text (get#PageCompare), and a review is decided only beside it; a new page, versions restored and
// published, tags, the pin and files (template/PageVersions.xml). A file of a drive (FilesTui.xml, service/ironstone/commons/
// TerminalFile.js): its text in an editor with the screens that open it, a save that keeps its line ends, one that met another.
// Run: ./moq test mr-boss --spec PagesTui
const commons = "component://mr-boss/screen/Commons.xml"
const webroot = "component://webroot/screen/webroot.xml"
const RUN = Date.now().toString(36).slice(-3).toUpperCase()

const call_ = (path, parameters, method, mode, root) => {
    const test = ec.screen.makeTest().rootScreen(root || commons)
    const str = (mode ? test.renderMode(mode) : test).render(path, parameters || {}, method || null)
    ec.message.clearErrors()
    return { errors: str.errorMessages.join(" | "), output: String(str.output || "") }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}
const service = (name, parameters) => {
    const out = sys(() => ec.service.sync().name(name).parameters(parameters).call()) || {}
    const errors = ec.message.errorsString
    ec.message.clearErrors()
    return { ...out, errors }
}
const pages = "ironstone.commons.KnowledgeServices."
const editing = (parameters) => service(pages + "get#PageEdit", parameters)
const fileText = (wikiPageId) => service(pages + "get#PageView", { wikiPageId }).page.text
/** Someone else's edit of the page where it is edited together. */
const write = (username, wikiPageId, from, to) => as(username, () => service("org.moqui.resource.CollabServices.edit#CollabPage", {
    documentKey: "WikiPage:" + wikiPageId, rewrite: { from, to } }))
/** The nodes of a terminal's screen. */
function nodes(output) {
    const all = []
    const walk = (node) => {
        if (Array.isArray(node)) return node.forEach(walk)
        if (!node || typeof node !== "object") return
        if (node.t) all.push(node)
        Object.values(node).forEach(walk)
    }
    walk(JSON.parse(output))
    return all
}

const made = {}

spec({ setupSpec() { login("john.doe") }, cleanup() { login("john.doe") } })

const TEXT = `# Terminal page ${RUN}\n\nFirst words.\n\n## Tasks\n\n- one\n- two\n\n## Notes\n\nNone.\n`

feature("a page that someone writes is read as they write it, and written together with them", {
    when() {
        const { wikiPageId } = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `Terminal page ${RUN}`, pageText: TEXT })
        const at = { wikiPageId, wikiSpaceId: "BOSSKB", pagePath: `Terminal page ${RUN}` }
        const quiet = service(pages + "get#PageLive", { wikiPageId })
        const opened = editing({ wikiPageId })
        write("joe.developer", wikiPageId, TEXT, TEXT.replace("None.", "See [[Policies/Travel|Travel]]."))
        // a tag, a file, and Joe's request for a review of it
        service(pages + "set#PageTags", { wikiPageId, tags: "Spec, Terminal" })
        sys(() => {
            for (const [name, text] of [["menu.txt", "Soup"], ["prices.csv", "dish,price\nSoup,4\n"]])
                service(pages + "get#PageRef", { wikiPageId }).pageReference.findChildFile("_attachments/" + name).putText(text)
        })
        const reviewId = as("joe.developer", () => service(pages + "request#Review", { wikiPageId, reviewerUserIds: "EX_JOHN_DOE", note: "The tasks" }))
            .wikiPageReviewId
        // the path in the parameters, as the browser and the links have it (the one render of KnowledgeTui for a terminal)
        const live = call_("apps/Commons/KnowledgeTui", { wikiSpaceId: "BOSSKB", pagePath: at.pagePath }, null, "tui", webroot)
        const file = fileText(wikiPageId)
        as("joe.developer", () => service(pages + "cancel#Review", { wikiPageReviewId: reviewId }))

        const save = (parameters) => call_("KnowledgeTui/savePage", { ...at, ...parameters }, "post")
        const saved = save({ pageText_base: opened.editing.pageText, pageText: TEXT.replace("First words.", "My words."), versionNote: "From a terminal" })
        const both = fileText(wikiPageId)
        const saidNow = service(pages + "get#PageLive", { wikiPageId })
        const versions = service(pages + "get#PageView", { wikiPageId }).page.versionCount

        // a section, while another is changed; then the same line by both
        const part = editing({ wikiPageId, section: "Tasks" })
        write("joe.developer", wikiPageId, both, both.replace("My words.", "Our words."))
        const section = save({ section: "Tasks", pageText_base: part.editing.pageText, pageText: part.editing.pageText.replace("- one", "- one, done") })
        const more = fileText(wikiPageId)
        write("joe.developer", wikiPageId, more, more.replace("- two", "- two by Joe"))
        const mine = { pageText_base: more, pageText: more.replace("- two", "- two by John").replace("Our words.", "Our own words.") }
        const clash = save(mine)
        const kept = service(pages + "get#PageLive", { wikiPageId }).text
        const over = save({ ...mine, mine: "Y" })
        return { wikiPageId, reviewId, quiet, opened, live, file, saved, both, saidNow, versions, part, section, more, clash, kept, over, last: fileText(wikiPageId),
            gone: editing({ wikiPageId, section: "Nowhere" }) }
    },
    then({ wikiPageId, reviewId, quiet, opened, live, file, saved, both, saidNow, versions, part, section, more, clash, kept, over, last, gone }) {
        quiet.text == null
        opened.errors == ""
        opened.editing.pageText == TEXT
        opened.sectionList.map((one) => one.section) == [`Terminal page ${RUN}`, "Tasks", "Notes"]
        live.errors == ""
        nodes(live.output).filter((node) => node.t === "markdown").map((node) => node.live) == [true]
        // a link of the page opens its page, and a space's link that space's home, not the open page's path in it
        nodes(live.output).find((node) => node.t === "markdown").text
            .includes("See [Travel](/apps/Commons/Knowledge?wikiSpaceId=BOSSKB&pagePath=Policies%2FTravel).")
        nodes(live.output).filter((node) => String(node.url || "").includes("BOSSENG")).map((node) => node.url) == ["/apps/Commons/Knowledge?wikiSpaceId=BOSSENG"]
        nodes(live.output).filter((node) => node.t === "link" && node.text === "Team handbook").length == 2
        nodes(live.output).some((node) => node.text === "Being edited by Joe Developer: this is the text as it is written.")
        nodes(live.output).filter((node) => node.t === "dynamicDialog").map((node) => node.button) == ["Edit", "Edit a section", "New page", "See the change"]
        // the review leads to its change, and nothing on the screen decides it
        const change = nodes(live.output).find((node) => node.button === "See the change")
        change.id == "KnowledgeTuiReviewDialog_" + reviewId
        change.url.includes("edit=compare") && change.url.includes("review=" + reviewId)
        nodes(live.output).some((node) => node.text === "Joe Developer asked for a review of version 01")
        !live.output.includes("decideReview")
        nodes(live.output).some((node) => node.text === "Tags: Spec, Terminal")
        nodes(live.output).find((node) => node.text === "Pin").url.includes("setPinned")
        nodes(live.output).find((node) => node.text === "History").url.includes("show=history")
        const download = nodes(live.output).find((node) => node.text === "Download").url
        download.startsWith("/apps/Commons/Knowledge/attachment?") && download.includes(`wikiPageId=${wikiPageId}&filename=menu.txt`)
        // each opener of an app that takes a file of its kind, as a link with the file's keys (calcgrid asks offer#FileOpener)
        const openers = nodes(live.output).filter((node) => String(node.url || "").includes("fileSource="))
        openers.map((node) => node.text).sort() == ["Import contacts: prices.csv", "Make a page: menu.txt", "Open in CalcGrid: prices.csv"]
        openers.some((node) => node.url.startsWith("/qapps/Commons/Contacts/Import/Source?fresh=Y&fileSource="))
        openers.some((node) => node.url.startsWith("/qapps/Commons/CalcGrid?fileSource="))
        const attached = { kind: "wiki", wikiPageId, attachment: "prices.csv" }
        openers.map((node) => JSON.parse(decodeURIComponent(node.url.split("fileSource=")[1])))
            .filter((source) => source.attachment === "prices.csv") == [attached, attached]
        file == TEXT
        saved.errors == ""
        both == TEXT.replace("First words.", "My words.").replace("None.", "See [[Policies/Travel|Travel]].")
        // all of it is in a version
        saidNow.text == null
        versions == 2
        part.editing.pageText == "## Tasks\n\n- one\n- two\n"
        section.errors == ""
        more == both.replace("My words.", "Our words.").replace("- one", "- one, done")
        clash.errors.includes("Joe Developer changed the same lines of this page.")
        clash.errors.includes('It is now: "- two by Joe". Your text is kept here.')
        kept == more.replace("- two", "- two by Joe")
        over.errors == ""
        last == more.replace("- two", "- two by John").replace("Our words.", "Our own words.")
        gone.errors.includes("Someone took this section out of the page")
    },
})

feature("a page that is not edited together is saved whole, while its text is the one it was made of", {
    when() {
        // a file, and one whose storage has versions: the version it was read at tells nothing, as the editor may have come again since
        const results = ["runtime://tmp", "dbresource:/"].map((root, index) => {
            const [dir, wikiSpaceId] = [`spec-pages-tui-${RUN}`, `SPKT${index}${RUN}`]
            const file = (name) => ec.resource.getLocationReference(`${root}/${dir}/${name}.md`)
            const text = (name) => sys(() => file(name).getText())
            sys(() => {
                file("README").putText("# Folder home\n")
                file("Phones").putText("# Phones\n\nCall \u202A+1 555\u202C.\n")
                ec.entity.makeValue("moqui.resource.wiki.WikiSpace").setAll({ wikiSpaceId, description: "Spec terminal folder",
                    rootPageLocation: `${root}/${dir}` }).create()
            })
            try {
                const save = (parameters) => call_("KnowledgeTui/savePage", { wikiSpaceId, ...parameters }, "post").errors
                const at = { wikiSpaceId, pagePath: "" }
                const opened = editing(at)
                sys(() => file("README").putText("# Folder home\n\nBy hand.\n"))
                const mine = { pagePath: "", pageText_base: opened.editing.pageText, pageText: "# Folder home\n\nMine.\n" }
                const clash = save({ ...mine, versionName: editing(at).editing.versionName })
                const kept = text("README")
                const over = save({ ...mine, mine: "Y" })
                // a terminal is not given the marks of the direction of a text: they stay, and are no change
                const phones = "# Phones\n\nCall +1 555.\n"
                const marked = save({ pagePath: "Phones", pageText_base: phones, pageText: phones + "\nMine.\n" })
                return { opened, clash, kept, over, last: text("README"), marked, phones: text("Phones") }
            } finally { if (index == 0) sys(() => ec.resource.makeChangeSet(root).delete(dir).commit(null)) }
        })
        return { file: results[0], versioned: results[1] }
    },
    then({ file, versioned }) {
        [file, versioned].map(({ opened }) => [opened.errors, opened.editing.together, !!opened.editing.versionName])
            == [["", false, false], ["", false, true]]
        file.clash == "Someone saved this page since you opened it. Your text is kept here."
        versioned.clash == file.clash
        [file, versioned].map(({ kept }) => kept) == ["# Folder home\n\nBy hand.\n", "# Folder home\n\nBy hand.\n"]
        [file, versioned].map(({ over }) => over) == ["", ""]
        [file, versioned].map(({ last }) => last) == ["# Folder home\n\nMine.\n", "# Folder home\n\nMine.\n"]
        [file, versioned].map(({ marked }) => marked) == ["", ""]
        file.phones == "# Phones\n\nCall \u202A+1 555\u202C.\n\nMine.\n"
        versioned.phones == file.phones
    },
})

feature("a text is taken only with the one it was made of, which may be empty", {
    when() {
        const { wikiPageId } = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `No base ${RUN}`, pageText: TEXT })
        const noteId = service(pages + "create#Note", { title: `No base ${RUN}` }).wikiPageId
        const page = call_("KnowledgeTui/savePage", { wikiPageId, pageText: "Mine\n" }, "post").errors
        const note = call_("NotesTui/saveNote", { wikiPageId: noteId, pageText: "Mine\n" }, "post").errors
        const kept = fileText(wikiPageId)
        service(pages + "save#Page", { wikiPageId, pageText: "" })
        const empty = call_("KnowledgeTui/savePage", { wikiPageId, pageText_base: "", pageText: "Mine\n" }, "post").errors
        return { page, note, kept, empty, last: fileText(wikiPageId) }
    },
    then({ page, note, kept, empty, last }) {
        page == "Read the page again, then edit it."
        note == "Read the page again, then edit it."
        kept == TEXT
        empty == ""
        last == "Mine\n"
    },
})

feature("the terminal offers to edit a page where its text can be had, and a section by its name", {
    when() {
        const text = TEXT + "\n## When x < 5\n\nLess.\n"
        const { wikiPageId } = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `Offered ${RUN}`, pageText: text })
        const board = service("org.moqui.resource.WikiServices.create#WikiBoard", { wikiSpaceId: "BOSSKB", pageName: `Offered board ${RUN}` })
        const offered = (parameters) => ({ offered: service(pages + "get#PageView", parameters).page.canEditText, refused: editing(parameters).errors !== "" })
        const offers = [offered({ wikiPageId }), as("bob.developer", () => offered({ wikiPageId })), offered({ wikiPageId: board.wikiPageId }),
            offered({ wikiSpaceId: "BOSSKB", pagePath: `Not written ${RUN}` })]
        const part = editing({ wikiPageId, section: "When x < 5" })
        const saved = call_("KnowledgeTui/savePage", { wikiPageId, section: "When x < 5", pageText_base: part.editing.pageText,
            pageText: part.editing.pageText + "\nMuch less.\n" }, "post").errors
        const ids = () => Object.fromEntries(editing({ wikiPageId }).sectionList.map((one) => [one.section, one.sectionId]))
        const before = ids()
        const now = fileText(wikiPageId)
        write("joe.developer", wikiPageId, now, now.replace("## Tasks", "## Before\n\nJoe's.\n\n## Tasks"))
        return { offers, part, saved, now, before, after: ids() }
    },
    then({ offers, part, saved, now, before, after }) {
        offers.map((one) => one.offered) == [true, false, false, false]
        offers.map((one) => one.refused) == [false, true, true, true]
        part.editing.pageText == "## When x < 5\n\nLess.\n"
        saved == ""
        now.includes("Less.\n\nMuch less.\n")
        /^[A-Za-z0-9]+_[0-9a-f]{8}$/.test(before["When x < 5"])
        new Set(Object.values(after)).size == 5
        // one that is put in before them changes the ids of none
        Object.keys(before).every((name) => after[name] === before[name])
    },
})

feature("who may only read a page is refused with the browser's words, and a note is its user's alone", {
    when() {
        const wikiPageId = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `Read only ${RUN}`, pageText: TEXT }).wikiPageId
        const bob = as("bob.developer", () => ({ opened: editing({ wikiPageId }),
            saved: call_("KnowledgeTui/savePage", { wikiPageId, pageText_base: TEXT, pageText: "Mine\n" }, "post"),
            browser: call_("Knowledge/savePage", { wikiPageId, pageText: "Mine\n" }, "post") }))
        const noteId = service(pages + "create#Note", { title: `Terminal note ${RUN}` }).wikiPageId
        const start = editing({ wikiPageId: noteId, notesOnly: true })
        made.noteId = noteId
        sys(() => service(pages + "get#PageRef", { wikiPageId: noteId }).pageReference.findChildFile("_attachments/Menu.html")
            .putText("<title>Menu of the day</title><p>Soup</p><script>alert(1)</script><p><img src='https://example.com/soup.png' alt='Bowl'></p>"))
        write("john.doe", noteId, start.editing.pageText, start.editing.pageText + "\nFrom the browser.\n")
        const live = call_("apps/Commons/NotesTui", { wikiPageId: noteId }, null, "tui", webroot)
        const saved = call_("NotesTui/saveNote", { wikiPageId: noteId, pageText_base: start.editing.pageText, pageText: "Mine first.\n\n" + start.editing.pageText }, "post")
        return { bob, page: fileText(wikiPageId), live, saved, note: fileText(noteId),
            other: as("joe.developer", () => call_("NotesTui/saveNote", { wikiPageId: noteId, pageText: "Joe's" }, "post")),
            page_: call_("NotesTui/saveNote", { wikiPageId, pageText_base: TEXT, pageText: "Mine\n" }, "post") }
    },
    then({ bob, page, live, saved, note, other, page_ }) {
        bob.opened.editing == null
        bob.opened.errors.includes("You may not change this page")
        bob.saved.errors.includes("You may not change this page")
        bob.browser.errors.includes("You may not change this page")
        page == TEXT
        live.errors == ""
        nodes(live.output).find((node) => node.t === "markdown").text.includes("From the browser.")
        nodes(live.output).some((node) => node.text === "Being edited by you: this is the text as it is written.")
        nodes(live.output).find((node) => node.text === "History").url.includes("show=history")
        nodes(live.output).some((node) => node.text === "Pin") && nodes(live.output).some((node) => node.name === "NotesTuiTagsForm")
        // its files, to download or to open with what takes them
        nodes(live.output).find((node) => node.text === "Download").url.startsWith("/apps/Commons/Notes/attachment?")
        nodes(live.output).find((node) => node.text === "Make a page: Menu.html").url.startsWith("/qapps/Commons/PageImport?fileSource=")
        // a note is not published
        !live.output.includes("publishVersion")
        saved.errors == ""
        note.startsWith("Mine first.")
        note.includes("From the browser.")
        other.errors.includes("Page not found")
        page_.errors.includes("Note not found")
    },
})

// the framework's WikiCapture has the import itself; here the form, the one render of it, and who may have the file
feature("a document the user has here is made a page from the terminal, in their notes unless they choose a space", {
    when() {
        const fileSource = JSON.stringify({ kind: "wiki", wikiPageId: made.noteId, attachment: "Menu.html" })
        const post = (parameters) => {
            const out = ec.screen.makeTest().rootScreen(webroot).render("apps/Commons/PageImport/importPage", { fileSource, ...parameters }, "post")
            const errors = out.errorMessages.join(" | ")
            ec.message.clearErrors()
            return { errors, location: String(out.header("Location") || "") }
        }
        const form = call_("apps/Commons/PageImport", { fileSource }, null, "tui", webroot)
        const note = post({})
        const page = post({ wikiSpaceId: "BOSSKB", parentPath: `Read only ${RUN}`, pageName: "Menu", keepOriginal: "no" })
        const others = as("joe.developer", () => post({ wikiSpaceId: "BOSSKB" }))
        const reader = as("bob.developer", () => post({ wikiSpaceId: "BOSSKB" }))
        const at = (where) => service(pages + "get#PageView", { wikiPageId: where.location.split("wikiPageId=")[1] }).page
        return { form, note, page, others, reader, noted: at(note), paged: at(page) }
    },
    then({ form, note, page, others, reader, noted, paged }) {
        form.errors == ""
        const field = (name) => nodes(form.output).find((node) => node.t === "field" && node.name === name)
        field("fileText").w.text.startsWith("Menu.html · ")
        !field("documentFile") && !field("bookPages") && field("keepOriginal").w.value == "yes"
        field("parentPath").visibleWhen == { field: "wikiSpaceId", value: "NOTES_EX_JOHN_DOE", operator: "not-equals" }
        const space = field("wikiSpaceId").w
        space.value == "NOTES_EX_JOHN_DOE"
        space.options[0].label == "My notes (you and administrators only)"
        space.options.some((option) => option.value === "BOSSKB" && option.label === "Team handbook (everyone may read it)")
        note.errors == ""
        note.location.includes("/Commons/Notes?wikiPageId=")
        noted.isMyNotes && noted.title == "Menu of the day" && noted.attachments.map((file) => file.filename) == ["Menu.html"]
        noted.text == "# Menu of the day\n\nSoup\n\n![Bowl](https://example.com/soup.png)\n"
        page.errors == ""
        page.location.includes("/Commons/Knowledge?wikiPageId=")
        paged.wikiSpaceId == "BOSSKB" && paged.pagePath == `Read only ${RUN}/Menu` && paged.attachments == []
        // the whole of what a refused import says: its one reason
        others.errors == "This file is not there, or you may not open it."
        reader.errors == "You may not add pages to this space"
    },
})

feature("a page opened from a review, and a history, are on the first screen, without the list of spaces", {
    when() {
        const screen = (name) => MNode.parse("component://mr-boss/screen/Commons/" + name + ".xml")
        const spaces = screen("KnowledgeTui").descendants("section").find((node) => node.attribute("name") === "KnowledgeTuiSpacesBox").attribute("condition")
        const shown = (page, review, showHistory) => ec.resource.condition(spaces, "", { mount: { hide: {} }, projectMode: false, spaceList: [{}], page, review, showHistory })
        return { asked: shown({}, "open", false), history: shown({}, null, true), read: shown({}, null, false), noPage: shown(null, "open", false),
            tui: screen("Knowledge").descendants("text").find((node) => node.attribute("type") === "tui").text }
    },
    then({ asked, history, read, noPage, tui }) {
        !asked && !history && read && noPage
        // the terminal's part of Knowledge gives it on
        tui.includes('review: ec.context.get("review")')
    },
})

/** What a version changed, for the user logged in: the service's pageChange, or its errors. */
const changeOf = (parameters) => service(pages + "get#PageCompare", parameters)

feature("what a version changed is text a terminal shows: against the version before, the first one whole, long lines folded", {
    when() {
        const pagePath = `Compared ${RUN}`
        const LONG = "The kitchen closes at two on Fridays, so whoever comes later brings their own lunch and leaves the room as it was, please."
        const { wikiPageId } = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath, pageText: TEXT })
        service(pages + "save#Page", { wikiPageId, pageText: TEXT.replace("None.", LONG) })
        service(pages + "save#Page", { wikiPageId, pageText: TEXT.replace("None.", "\u6211".repeat(70)) })
        const board = service("org.moqui.resource.WikiServices.create#WikiBoard", { wikiSpaceId: "BOSSKB", pageName: `Compared board ${RUN}` })
        const noteId = service(pages + "create#Note", { title: `Compared note ${RUN}` }).wikiPageId
        return { LONG, first: changeOf({ wikiPageId, toVersionName: "01" }), second: changeOf({ wikiSpaceId: "BOSSKB", pagePath, toVersionName: "02" }),
            wide: changeOf({ wikiPageId }), reader: as("bob.developer", () => changeOf({ wikiPageId, toVersionName: "02" })),
            gone: changeOf({ wikiPageId, toVersionName: "77" }), board: changeOf({ wikiPageId: board.wikiPageId }),
            page: changeOf({ wikiPageId, notesOnly: true }), note: changeOf({ wikiPageId: noteId, notesOnly: true }),
            other: as("joe.developer", () => changeOf({ wikiPageId: noteId, notesOnly: true })) }
    },
    then({ LONG, first, second, wide, reader, gone, board, page, note, other }) {
        first.errors == ""
        first.pageChange.text == TEXT.trimEnd().split("\n").map((line) => "+" + line).join("\n")
        first.pageChange.changeText == "Version 01, the first of this page"
        first.pageChange.canRestore && first.pageChange.canPublish
        first.pageChange.publishText.startsWith("Publish version 01? It is the one")
        second.pageChange.changeText == "Version 01 to 02: +1 -1"
        const lines = second.pageChange.text.split("\n")
        // the two versions are not named again, and a line that is folded has its mark on each part
        lines[0].startsWith("@@")
        lines.includes("-None.")
        const added = lines.filter((line) => line.startsWith("+"))
        added.length == 3
        added.every((line) => line.length <= 60)
        added.map((line) => line.substring(1)).join("") == LONG
        // a letter that takes two columns counts for two; the current version is not restored
        wide.pageChange.text.split("\n").filter((line) => line.startsWith("+")).map((line) => line.length) == [30, 30, 13]
        !wide.pageChange.canRestore && wide.pageChange.canPublish
        reader.pageChange.text == second.pageChange.text
        !reader.pageChange.canRestore && !reader.pageChange.canPublish
        gone.pageChange == null && gone.errors.includes("That version of the page was not found")
        board.pageChange == null && board.errors.includes("A whiteboard is compared in the browser.")
        page.pageChange == null && page.errors.includes("Note not found")
        note.errors == "" && !note.pageChange.canPublish
        other.pageChange == null && other.errors.includes("Page not found")
    },
})

feature("a review's decisions come with its change, against the version published now, and with none that cannot be shown", {
    when() {
        const asked = (wikiPageId) => as("joe.developer", () => service(pages + "request#Review", { wikiPageId, reviewerUserIds: "EX_JOHN_DOE" })).wikiPageReviewId
        const save = (pagePath, pageText) => service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath, pageText }).wikiPageId
        const wikiPageId = save(`Reviewed ${RUN}`, TEXT)
        const early = asked(wikiPageId)
        const unpublished = changeOf({ wikiPageId, wikiPageReviewId: early })
        const secondId = save(`Unpublished ${RUN}`, TEXT)
        save(`Unpublished ${RUN}`, TEXT.replace("First", "Second"))
        const secondReview = asked(secondId)
        const second = changeOf({ wikiPageId: secondId, wikiPageReviewId: secondReview })
        as("joe.developer", () => service(pages + "cancel#Review", { wikiPageReviewId: secondReview }))
        as("joe.developer", () => service(pages + "cancel#Review", { wikiPageReviewId: early }))
        service(pages + "publish#Version", { wikiPageId, versionName: "01" })
        save(`Reviewed ${RUN}`, TEXT.replace("First", "Second"))
        save(`Reviewed ${RUN}`, TEXT.replace("First", "Second").replace("- two", "- three"))
        const wikiPageReviewId = asked(wikiPageId)
        const reviewer = changeOf({ wikiPageId, wikiPageReviewId })
        const requester = as("joe.developer", () => changeOf({ wikiPageId, wikiPageReviewId }))
        const elsewhere = changeOf({ wikiPageId: save(`Not reviewed ${RUN}`, TEXT), wikiPageReviewId })
        // the version asked about is gone: neither its change nor its decisions
        const row = sys(() => ec.entity.find("moqui.resource.wiki.WikiPageReview").condition({ wikiPageReviewId }).one())
        sys(() => { row.versionName = "77"; row.update() })
        const lost = changeOf({ wikiPageId, wikiPageReviewId })
        sys(() => { row.versionName = "03"; row.update() })
        // a correction is published while the review waits: approving puts the version asked about in its place
        save(`Reviewed ${RUN}`, TEXT.replace("None.", "Corrected."))
        const offered = changeOf({ wikiPageId, toVersionName: "04" })
        service(pages + "publish#Version", { wikiPageId, versionName: "04" })
        const since = changeOf({ wikiPageId, wikiPageReviewId })
        service(pages + "publish#Version", { wikiPageId, versionName: "03" })
        const already = changeOf({ wikiPageId, wikiPageReviewId })
        const decide = (parameters) => call_("KnowledgeTui/decideReview", { wikiPageReviewId, ...parameters }, "post").errors
        const published = () => service(pages + "get#PageView", { wikiPageId }).page.publishedVersionName
        const noNote = decide({ decision: "changes" })
        // published since the change was shown (version 04 then): the approval is refused until it is shown again
        const stale = [since.pageChange.review.comparedVersionName, "none"].map((comparedVersionName) => decide({ decision: "approve", comparedVersionName }))
        const approved = decide({ decision: "approve", comparedVersionName: already.pageChange.review.comparedVersionName })
        const out = { wikiPageReviewId, unpublished, second, offered, since, already, reviewer, requester, elsewhere, lost, noNote, stale, approved, published: published(), after: changeOf({ wikiPageId, wikiPageReviewId }) }
        const last = as("joe.developer", () => service(pages + "request#Review", { wikiPageId, reviewerUserIds: "ORG_ZIZI_BD" })).wikiPageReviewId
        const cancel = () => call_("KnowledgeTui/cancelReview", { wikiPageReviewId: last }, "post").errors
        return { ...out, cancelOther: as("bob.developer", cancel), cancelOwn: as("joe.developer", cancel) }
    },
    then({ wikiPageReviewId, unpublished, second, offered, since, already, reviewer, requester, elsewhere, lost, noNote, stale, approved, published, after, cancelOther, cancelOwn }) {
        unpublished.pageChange.review.canDecide
        // the first version has no other to be compared with
        unpublished.pageChange.review.basedText == ""
        second.pageChange.changeText == "Version 01 to 02: +1 -1"
        second.pageChange.review.basedText == "No version is published: it is compared with the one before it."
        reviewer.pageChange.changeText == "Version 01 to 03: +2 -2"
        reviewer.pageChange.text.includes("-First words.") && reviewer.pageChange.text.includes("+- three")
        [unpublished, since].map((one) => one.pageChange.review.comparedVersionName) == ["none", "04"]
        reviewer.pageChange.review == { wikiPageReviewId, basedText: "", comparedVersionName: "01", canDecide: true, canCancel: false }
        // against the correction, which it takes away, and says so; the history's Publish names it as well
        offered.pageChange.publishText.startsWith("Publish version 04 in place of 01?")
        since.pageChange.changeText == "Version 04 to 03: +3 -3"
        since.pageChange.text.includes("-Corrected.")
        since.pageChange.review.basedText == "Version 04 was published since this was asked for: approving puts version 03 in its place."
        since.pageChange.review.canDecide
        already.pageChange.changeText == "Version 02 to 03: +1 -1"
        already.pageChange.review.basedText == "This version is published already."
        // a review is decided there, not gone round
        !reviewer.pageChange.canPublish && !reviewer.pageChange.canRestore
        !requester.pageChange.review.canDecide && requester.pageChange.review.canCancel
        elsewhere.pageChange == null && elsewhere.errors.includes("This review was decided already")
        lost.pageChange == null && lost.errors.includes("That version of the page was not found")
        noNote.includes("Say what to change")
        stale.every((errors) => errors.includes("Another version was published since you were shown this change"))
        approved == ""
        published == "03"
        after.pageChange == null && after.errors.includes("This review was decided already")
        cancelOther.includes("Only the one who asked for a review cancels it")
        cancelOwn == ""
    },
})

feature("a terminal makes a page under another, restores and publishes a version, and sets the tags and the pin", {
    when() {
        const parent = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `Parent ${RUN}`, pageText: TEXT }).wikiPageId
        const create = (parameters) => {
            const out = ec.screen.makeTest().rootScreen(webroot).render("apps/Commons/KnowledgeTui/createPage", { wikiSpaceId: "BOSSKB",
                wikiPageId: parent, pagePath: `Parent ${RUN}`, pageText: "Text\n", ...parameters }, "post")
            const errors = out.errorMessages.join(" | ")
            ec.message.clearErrors()
            return { errors, location: String(out.header("Location") || "") }
        }
        const made = create({ parentPath: `Parent ${RUN}`, pageName: "Child" })
        const noParent = create({ parentPath: `Nowhere ${RUN}`, pageName: "Child" })
        const reader = as("bob.developer", () => create({ parentPath: `Parent ${RUN}`, pageName: "Bob's" }))
        const child = () => service(pages + "get#PageView", { wikiSpaceId: "BOSSKB", pagePath: `Parent ${RUN}/Child` }).page
        const wikiPageId = child().wikiPageId
        service(pages + "save#Page", { wikiPageId, pageText: "Other\n" })
        const post = (name, parameters) => call_("KnowledgeTui/" + name, { wikiPageId, ...parameters }, "post").errors
        const refused = as("bob.developer", () => [post("restoreVersion", { versionName: "01" }), post("publishVersion", { versionName: "01" }),
            post("setTags", { tags: "Bob" }), post("setPinned", { pinned: "true" })])
        const errors = [post("restoreVersion", { versionName: "01" }), post("publishVersion", { versionName: "02" }),
            post("setTags", { tags: "One, Two" }), post("setPinned", { pinned: "true" })]
        const set = child()
        return { made, noParent, reader, wikiPageId, refused, errors, set, off: post("setPinned", { pinned: "false" }), last: child() }
    },
    then({ made, noParent, reader, wikiPageId, refused, errors, set, off, last }) {
        made.errors == ""
        // on the page made, not at the path of the page it was made from
        made.location.endsWith("/apps/Commons/Knowledge?wikiPageId=" + wikiPageId)
        noParent.errors.includes("The parent page has not been made yet")
        reader.errors != ""
        refused.every((one) => one.includes("You may not change this page"))
        errors == ["", "", "", ""]
        set.text == "Text\n" && set.versionCount == 3
        set.publishedVersionName == "02"
        set.tags == ["One", "Two"] && set.pinned
        off == "" && !last.pinned && last.tags == ["One", "Two"]
    },
})

feature("a text file of a drive is edited in a terminal with its line ends kept, and a save that met someone else's writes nothing until the user says so", {
    allowMessageErrors: true,
    when() {
        const driveId = sys(() => call("org.moqui.resource.FileServices.ensure#PersonalDrive", {})).driveId
        const file = (name) => ({ driveId, path: `terminal ${RUN} ${name}` })
        const put = (name, text) => call_("Files/saveText", { driveId, path: "", name: file(name).path, text }, "post")
        const read = (name) => service("ironstone.commons.DriveServices.get#ItemText", file(name)).text
        put("prices.csv", 'dish,"price\tnow"\r\nSoup,"4\n5"\r\n')
        // the one render of FilesTui for a terminal
        const shown = call_("apps/Commons/FilesTui", { drive: driveId, file: file("prices.csv").path }, null, "tui", webroot)
        const field = (name) => nodes(shown.output).find((node) => node.id === "FilesTuiEdit." + name).w.value
        const save = (parameters) => call_("FilesTui/saveFile", { drive: driveId, path: "", file: file("prices.csv").path, crlf: field("crlf"),
            expectedDigest: field("expectedDigest"), ...parameters }, "post").errors
        const mine = field("fileText").replace("dish", "Dish")
        const saved = save({ fileText: mine, versionNote: "From a terminal" })
        const after = read("prices.csv")
        const met = save({ fileText: "mine\n" })
        const kept = read("prices.csv")
        const over = save({ fileText: "mine\n", anyway: "Y" })
        const last = read("prices.csv")

        // what is not edited, though the user may write, and what an agent is shown
        const script = ec.resource.script("component://mr-boss/service/ironstone/commons/TerminalFile.js")
        const view = (at) => sys(() => script.view(at))
        const texts = { "feed.txt": "one\ftwo\n", "old.txt": "one\rtwo\r", "marked.txt": "\uFEFFone\n", "large.sql": "select 1;\n".repeat(7000), "plain.txt": "one" }
        for (const [name, text] of Object.entries(texts)) put(name, text)
        const refused = Object.keys(texts).map((name) => view(file(name)))
        const source = ec.resource.getLocationText("component://mr-boss/service/ironstone/commons/TerminalFile.js")
        const asAgent = (at, answer, inRun, verb = "view") => sys(() => runInContext(source, { ec: { ...["service", "entity", "message", "user", "l10n", "factory"].reduce((all, name) => ({ ...all, [name]: ec[name] }), {}),
            user: { agentAtWork: inRun ? "A" : null }, llm: { inAgentRun: () => false }, screen: { isAgentRender: () => true },
            resource: { script: (location) => (location.endsWith("DocumentSources.js") ? { fileFor: () => answer } : ec.resource.script(location)),
                digestText: (text) => ec.resource.digestText(text) } } })[verb](at))
        const agent = [asAgent(file("plain.txt"), { reasonCode: "unavailable", message: "Not for an agent" }), asAgent(file("plain.txt"), {}), asAgent(file("plain.txt"), {}, true)]
        asAgent({ ...file("plain.txt"), text: "an agent's", expectedDigest: refused[4].edit.expectedDigest, crlf: false }, {}, false, "save")
        const agentSave = ec.message.errorsString
        ec.message.clearErrors()
        const onRecord = save({ drive: "BOSS_RECORDS", file: "request/BOSS_DEMO_REQUEST/content_BOSS_DEMO_RC_OPTIONS/calendar-options.txt", fileText: "x" })
        const missing = view(file("nothing.txt"))
        const others = as("joe.developer", () => view(file("plain.txt")))
        return { shown, mine, saved, after, met, kept, over, last, refused, agent, agentSave, plain: read("plain.txt"), onRecord, missing, others }
    },
    then({ shown, mine, saved, after, met, kept, over, last, refused, agent, agentSave, plain, onRecord, missing, others }) {
        shown.errors == ""
        mine == 'Dish,"price\tnow"\nSoup,"4\n5"\n'
        const editor = nodes(shown.output).find((node) => node.name === "code").props
        [editor.readOnly, editor.form, editor.field] == [false, "FilesTuiEdit", "fileText"]
        editor.text == mine.replace("Dish", "dish")
        nodes(shown.output).some((node) => node.text === "The lines of this file end in two ways. A line you change takes the way that most have. A tab in this file shows as one space here, and the Tab key adds spaces.")
        nodes(shown.output).filter((node) => String(node.url || "").includes("fileSource=")).map((node) => node.text).sort() == ["Import contacts", "Open in CalcGrid"]
        !nodes(shown.output).find((node) => node.text === "Back to the folder").url.includes("prices.csv")
        nodes(shown.output).find((node) => node.text === "Download").url.startsWith("/apps/Commons/Files/download?")
        saved == ""
        after == 'Dish,"price\tnow"\r\nSoup,"4\n5"\r\n'
        met == "Someone changed this file after you opened it. Your text is kept here and not saved."
        kept == after
        over == ""
        last == "mine\r\n"
        refused.map(({ kind, edit }) => [kind, !!edit]) == [["text", false], ["text", false], ["text", false], ["text", false], ["text", true]]
        refused.map(({ editNote }) => (editNote || "").split(" ").slice(0, 5).join(" ")) == ["This file has characters that", "This file has characters that", "This file has characters that", "This file is too large", ""]
        agent.map(({ kind, text, edit, note }) => [kind, text, edit, (note || "").split(" ").slice(0, 3).join(" ")]) == [[undefined, undefined, undefined, "Not for an"], ["text", "one", undefined, ""], [undefined, undefined, undefined, "An agent does"]]
        [agentSave, plain] == ["You may not change this file here", "one"]
        onRecord == "You may not change this file here"
        missing.note == "This file is not there, or you may not open it."
        others == missing
    },
})
