// The real Files view with made-up answers: it fills its page even when space is reserved without resizing the browser, and its
// text editor keeps a text whose save was not taken; what it sends goes through moqui.uploads. FilesOpeners has what a file is opened with.
// Run ./moq test-client mr-boss --offline --spec FilesLayout
spec({server: false, timeout: 15})

// the view on a page of its own, with window.answers by transition name (else {}) and window.calls of what was asked
function filesPage(viewport) {
    const page = browser.newPage({viewport})
    page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
        <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head><body>
        <header id="top" style="height:51px"></header>
        <main class="q-page m-layout-page q-pa-sm"><div id="app"></div></main></body></html>`)
    for (const src of ["/libs/vue/vue.global.prod.js", "/libs/quasar/quasar.umd.prod.js", "/js/MoquiLib.js", "/js/WebrootUploads.js", "/js/WebrootExt.js", "/js/WebrootVue.qvt.js"]) page.addScript(src)
    page.evaluate(files.read("test/client/pages/FilesPage.js"))
    return page
}

feature("Files follows the page bottom and the edge of the reserved area in the same window", {
    expect() {
        const page = filesPage({width: 1080, height: 1920})
        page.waitFor(() => document.querySelector(".boss-files-frame")?.getBoundingClientRect().bottom === innerHeight)
        // The empty child screen below the browser used to add a second scrollable page.
        page.evaluate(() => document.documentElement.scrollHeight === innerHeight)
        page.evaluate(() => {
            document.body.classList.add("m-layout-open")
            document.body.style.setProperty("--m-layout-height", "1449px")
            return true
        })
        page.waitFor(() => document.querySelector(".boss-files-frame").getBoundingClientRect().bottom === innerHeight - 420)
        // Wait out Files' one-time delayed measurement before changing the reserved space again.
        page.evaluate(async () => {
            await new Promise(resolve => setTimeout(resolve, 350))
            document.body.style.setProperty("--m-layout-height", "1609px")
            return true
        })
        page.waitFor(() => document.querySelector(".boss-files-frame").getBoundingClientRect().bottom === innerHeight - 260)
        page.evaluate(() => {
            const page = document.querySelector(".m-layout-page")
            return page.scrollHeight === page.clientHeight
        })
        page.evaluate(() => getComputedStyle(document.querySelector(".m-layout-page")).paddingBottom === "0px")
        page.close()
    }
})

feature("a text edit that meets someone else's save keeps the editor and its text, open until the answer: Compare, also of a text edited since, and Save anyway over what was compared", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        const html = text => `<table class="moqui-diff"><tbody><tr class="diff-ins"><td class="code">${text}</td></tr></tbody></table>`
        page.evaluate(([first, second, edited]) => {
            // two others save one after the other, then the file is moved away
            const met = [{changed: true, gone: false, digest: "D2", diff: {html: first, stats: {insertions: 1, deletions: 0}}},
                {changed: true, gone: false, digest: "D3", diff: {html: second, stats: {insertions: 2, deletions: 0}}}, {changed: true, gone: true}, {newPath: "Docs/plan.txt"}]
            answers.text = () => ({text: "as it was", digest: "D1"})
            // the first answer waits for the spec
            answers.saveText = params => params.expectedDigest === "D1" ? new Promise(resolve => { window.answer = () => resolve(met.shift()) }) : met.shift()
            // one more save by someone else, met by Compare
            const newer = digest => ({gone: false, digest, diff: {html: edited, stats: {insertions: 1, deletions: 0}}})
            answers.compareText = params => params.text === "left" ? new Promise(resolve => { window.compared = () => resolve(newer("D9")) }) : newer("D2b")
            vm.$refs.files.openEditor({driveId: "DR", path: "Docs/plan.txt", name: "plan.txt"})
            return true
        }, [html("theirs"), html("a third one's"), html("mine and theirs")])
        const button = name => page.getByRole("button", {name, exact: true})
        const area = page.locator('textarea[name="textBody"]')
        const seen = () => page.evaluate(() => ({open: vm.$refs.files.editor.open, text: document.querySelector('textarea[name="textBody"]')?.value,
            banner: document.querySelector(".boss-files-changed")?.innerText || "", compares: calls.filter(call => call.name === "compareText").map(call => call.params), saves: calls.filter(call => call.name === "saveText").map(call => call.params)}))
        const saves = count => page.waitFor(count => calls.filter(call => call.name === "saveText").length === count && !vm.$refs.files.editor.saving, {arg: count})
        area.fill("mine")
        button("Save").click()
        // it does not close while its save is on its way
        page.waitFor(() => !!window.answer)
        button("Close dialog").click()
        page.evaluate(async () => { await new Promise(resolve => setTimeout(resolve, 50)); answer(); return true })
        saves(1)
        const met = seen()
        // Compare and out of it again with Esc, which once more leaves the editor open
        const compare = text => {
            button("Compare").click()
            page.waitFor(text => document.querySelector(".moqui-diff")?.innerText.trim() === text, {arg: text})
            page.keyboard.press("Escape")
            page.waitFor(() => !document.querySelector(".moqui-diff"))
        }
        compare("theirs")
        page.keyboard.press("Escape")
        page.evaluate(async () => { await new Promise(resolve => setTimeout(resolve, 50)); return true })
        const escaped = seen()
        // edited since, and Compare left before its answer comes: that one was never seen, so Save anyway does not go by it
        area.fill("left")
        button("Compare").click()
        page.waitFor(() => !!window.compared)
        page.keyboard.press("Escape")
        page.waitFor(() => !vm.$refs.files.diff.open)
        const left = page.evaluate(async () => {
            compared()
            await new Promise(resolve => setTimeout(resolve, 50))
            const {editor, diff} = vm.$refs.files
            return {open: diff.open, digest: editor.changed.digest}
        })
        // compared again
        area.fill("mine and theirs")
        compare("mine and theirs")
        const compared = seen()
        button("Save anyway").click()
        saves(2)
        const again = seen()
        button("Save anyway").click()
        saves(3)
        const gone = seen()
        const compareGone = button("Compare").count()
        button("Save anyway").click()
        saves(4)
        const done = seen()
        page.close()
        return {met, escaped, left, compared, again, gone, compareGone, done}
    },
    then({met, escaped, left, compared, again, gone, compareGone, done}) {
        met.open
        met.text == "mine"
        met.banner.includes("Someone changed this file after you opened it. Your text is kept here and not saved.")
        met.saves[0].expectedDigest == "D1"
        met.saves[0].text == "mine"
        escaped.open
        escaped.text == "mine"
        // the save's own answer was shown
        escaped.compares.length == 0
        !left.open
        left.digest == "D2"
        compared.open
        compared.compares.length == 2
        compared.compares[1].path == "Docs/plan.txt"
        compared.compares[1].text == "mine and theirs"
        compared.saves.length == 1
        again.open
        again.text == "mine and theirs"
        again.saves[1].expectedDigest == "D2b"
        gone.open
        gone.text == "mine and theirs"
        gone.banner.includes("Someone moved or deleted this file after you opened it.")
        gone.saves[2].expectedDigest == "D3"
        compareGone == 0
        // made anew, where it was
        done.saves[3].path == "Docs"
        done.saves[3].name == "plan.txt"
        done.saves[3].text == "mine and theirs"
        done.saves[3].replace == null
        !done.open
    }
})

feature("Esc asks before it drops what was typed in the text editor, once also on Back, and closes an untouched one", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        const settle = () => page.evaluate(async () => { await new Promise(resolve => setTimeout(resolve, 400)); return true })
        const open = () => {
            page.evaluate(() => { vm.$refs.files.openEditor({driveId: "DR", path: "Docs/plan.txt", name: "plan.txt"}); return true })
            page.waitFor(() => document.querySelector('textarea[name="textBody"]')?.value === "as it was")
        }
        const seen = () => page.evaluate(() => ({open: vm.$refs.files.editor.open, text: vm.$refs.files.editor.text,
            asked: Array.from(document.querySelectorAll(".q-dialog-plugin")).filter(el => el.innerText.includes("Close this without saving what you typed?")).length}))
        const answer = name => { page.locator(".q-dialog-plugin").getByRole("button", {name, exact: true}).click(); settle() }
        page.evaluate(() => { answers.text = () => ({text: "as it was", digest: "D1"}); return true })
        const area = page.locator('textarea[name="textBody"]')
        open()
        settle()
        page.keyboard.press("Escape")
        settle()
        const untouched = seen()
        open()
        area.fill("mine")
        page.keyboard.press("Escape")
        settle()
        const asked = seen()
        answer("Cancel")
        const kept = seen()
        page.keyboard.press("Escape")
        settle()
        answer("Confirm")
        const dropped = seen()
        // the phone's Back asks by itself
        open()
        area.fill("mine")
        page.evaluate(() => { moqui.back.pop(); return true })
        settle()
        const back = seen()
        answer("Confirm")
        const gone = seen()
        // Cancel is its own answer
        open()
        area.fill("mine")
        page.getByRole("button", {name: "Cancel", exact: true}).click()
        settle()
        const cancelled = seen()
        page.close()
        return {untouched, asked, kept, dropped, back, gone, cancelled}
    },
    then({untouched, asked, kept, dropped, back, gone, cancelled}) {
        ;[untouched.open, untouched.asked] == [false, 0]
        asked == {open: true, text: "mine", asked: 1}
        kept == {open: true, text: "mine", asked: 0}
        ;[dropped.open, dropped.asked] == [false, 0]
        ;[back.open, back.asked] == [true, 1]
        ;[gone.open, gone.asked] == [false, 0]
        ;[cancelled.open, cancelled.asked] == [false, 0]
    }
})

feature("Save anyway and Replace say that the old file stays as a version only on a drive that keeps versions", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        page.waitFor(() => vm.$refs.files.rail.loaded)
        page.evaluate(() => {
            // the rail has not the drive of which the user has only a folder
            vm.$refs.files.rail.drives = [{driveId: "KEEPS", isVersioned: true}, {driveId: "DISK", isVersioned: false}]
            answers.folder = ({driveId}) => ({fileList: [], folder: {path: "", canWrite: true, canUpload: true}, drive: {driveId, isVersioned: driveId !== "DISK"}})
            answers.uploadCheck = () => ({conflictList: [{name: "plan.txt", path: "plan.txt"}]})
            answers.text = () => ({text: "as it was", digest: "D1"})
            answers.saveText = () => ({changed: true, gone: false, digest: "D2"})
            // the words shown over a button, if any
            window.button = name => [...document.querySelectorAll(".q-dialog button")].find(item => item.innerText.trim().endsWith(name))
            window.over = async name => {
                const button = window.button(name)
                button.dispatchEvent(new PointerEvent("pointerenter", {pointerType: "mouse"}))
                await new Promise(resolve => setTimeout(resolve, 100))
                const text = document.querySelector(".q-tooltip")?.innerText || ""
                button.dispatchEvent(new PointerEvent("pointerleave", {pointerType: "mouse"}))
                return text
            }
            return true
        })
        const dialog = name => page.waitFor(name => !!button(name), {arg: name})
        const closed = () => page.waitFor(() => !document.querySelector(".q-dialog") && !document.querySelector(".q-tooltip"))
        const seen = {}
        for (const driveId of ["KEEPS", "DISK", "SHARED"]) {
            page.evaluate(driveId => { vm.currentParameters = {drive: driveId}; return true }, driveId)
            page.waitFor(driveId => vm.$refs.files.drive?.driveId === driveId && !vm.$refs.files.loading, {arg: driveId})
            page.evaluate(async driveId => {
                const files = vm.$refs.files
                files.openEditor({driveId, path: "plan.txt", name: "plan.txt"})
                await new Promise(resolve => setTimeout(resolve, 0))
                files.saveEditor(false)
                return true
            }, driveId)
            dialog("Save anyway")
            const anyway = page.evaluate(() => over("Save anyway"))
            page.evaluate(() => { vm.$refs.files.editor.open = false; return true })
            closed()
            page.evaluate(() => { vm.$refs.files.startUpload([{file: {name: "plan.txt"}}]); return true })
            dialog("Replace")
            seen[driveId] = [anyway, page.evaluate(() => over("Replace"))]
            page.evaluate(() => { vm.$refs.files.resolveConflicts(null); return true })
            closed()
        }
        page.close()
        return seen
    },
    then(seen) {
        seen.KEEPS.join() == "The old file stays as a version,The old file stays as a version"
        seen.SHARED.join() == "The old file stays as a version,The old file stays as a version"
        seen.DISK.join() == ","
    }
})

feature("files go to the folder they were given to, with their own folders and the answer for names already there, and the list follows", {
    when() {
        const page = filesPage({width: 1080, height: 900})
        page.waitFor(() => vm.$refs.files.rail.loaded)
        page.evaluate(() => {
            answers.folder = ({driveId, path}) => ({fileList: [], folder: {path: path || "", canWrite: true, canUpload: true}, drive: {driveId}})
            answers.uploadCheck = () => ({conflictList: [{name: "b.mp4", path: "Films/b.mp4"}]})
            // there at once, as an empty file is
            answers.uploadStart = ({driveId, path, relativePath, fileName}) => ({status: "finished", receivedSize: 0,
                result: {driveId, path: path + "/" + relativePath, name: fileName, outcome: "created"}})
            vm.currentParameters = {drive: "D1", path: "Films"}
            return true
        })
        page.waitFor(() => vm.$refs.files.drive?.driveId === "D1" && !vm.$refs.files.loading)
        page.evaluate(() => {
            const files = vm.$refs.files
            calls.length = 0
            files.startUpload([{file: new File([], "a.mp4"), relativePath: "Trip/a.mp4"}, {file: new File([], "b.mp4"), relativePath: "b.mp4"}])
            return true
        })
        page.waitFor(() => vm.$refs.files.conflicts.open)
        page.evaluate(() => { vm.$refs.files.resolveConflicts("replace"); return true })
        page.waitFor(() => calls.filter(call => call.name === "uploadStart").length === 2 && calls.some(call => call.name === "folder"))
        const out = page.evaluate(() => calls.filter(call => call.name === "uploadStart").map(({params}) => [params.driveId, params.path, params.relativePath, params.conflictPolicy].join()).sort().join(" "))
        page.close()
        return {out}
    },
    then({out}) {
        out == "D1,Films,Trip/a.mp4,keepBoth D1,Films,b.mp4,replace"
    }
})
