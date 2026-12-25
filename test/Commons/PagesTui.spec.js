// The pages of Knowledge and the notes in a terminal (screen/Commons/KnowledgeTui.xml and NotesTui.xml, service/ironstone/commons/
// KnowledgeServices.xml get#PageLive, get#PageEdit, save#PageText): a page someone writes is read as they write it, with who they are;
// who may change it saves their own text of it, or of a section, with what others wrote meanwhile in it; where both changed the same
// lines nothing is written until they say so. Bob Developer, who may only read the handbook, is told what the browser tells him.
// Run: ./moq test mr-boss --spec PagesTui
const commons = "component://mr-boss/screen/Commons.xml"
const RUN = Date.now().toString(36).slice(-3).toUpperCase()

const call_ = (path, parameters, method, mode) => {
    const test = ec.screen.makeTest().rootScreen(commons)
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

spec({ setupSpec() { login("john.doe") }, cleanup() { login("john.doe") } })

const TEXT = `# Terminal page ${RUN}\n\nFirst words.\n\n## Tasks\n\n- one\n- two\n\n## Notes\n\nNone.\n`

feature("a page that someone writes is read as they write it, and written together with them", {
    when() {
        const { wikiPageId } = service(pages + "save#Page", { wikiSpaceId: "BOSSKB", pagePath: `Terminal page ${RUN}`, pageText: TEXT })
        const at = { wikiPageId, wikiSpaceId: "BOSSKB", pagePath: `Terminal page ${RUN}` }
        const quiet = service(pages + "get#PageLive", { wikiPageId })
        const opened = editing({ wikiPageId })
        write("joe.developer", wikiPageId, TEXT, TEXT.replace("None.", "See [[Policies]]."))
        const live = call_("KnowledgeTui", { wikiPageId }, null, "tui")
        const file = fileText(wikiPageId)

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
        return { quiet, opened, live, file, saved, both, saidNow, versions, part, section, more, clash, kept, over, last: fileText(wikiPageId),
            gone: editing({ wikiPageId, section: "Nowhere" }) }
    },
    then({ quiet, opened, live, file, saved, both, saidNow, versions, part, section, more, clash, kept, over, last, gone }) {
        quiet.text == null
        opened.errors == ""
        opened.editing.pageText == TEXT
        opened.sectionList.map((one) => one.section) == [`Terminal page ${RUN}`, "Tasks", "Notes"]
        live.errors == ""
        nodes(live.output).filter((node) => node.t === "markdown").map((node) => node.live) == [true]
        nodes(live.output).find((node) => node.t === "markdown").text.includes("See [Policies](")
        nodes(live.output).some((node) => node.text === "Being edited by Joe Developer: this is the text as it is written.")
        nodes(live.output).filter((node) => node.t === "dynamicDialog").map((node) => node.button) == ["Edit", "Edit a section"]
        file == TEXT
        saved.errors == ""
        both == TEXT.replace("First words.", "My words.").replace("None.", "See [[Policies]].")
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
        write("john.doe", noteId, start.editing.pageText, start.editing.pageText + "\nFrom the browser.\n")
        const live = call_("NotesTui", { wikiPageId: noteId }, null, "tui")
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
        saved.errors == ""
        note.startsWith("Mine first.")
        note.includes("From the browser.")
        other.errors.includes("Page not found")
        page_.errors.includes("Note not found")
    },
})
