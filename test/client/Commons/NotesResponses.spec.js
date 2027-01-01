// Focused regression for the real Notes component's saves while another note opens (DC-UI-040): held responses exercise
// the race without a database.
let page
spec({
    server: false,
    timeout: 15,
    setupSpec() {
        page = browser.newPage({viewport: {width: 1280, height: 900}, settleAfterAction: false})
    }
})

feature("a note opened while a save is on its way keeps the earlier note's later typing and its own saved state", {
    when() {
        page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
            <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head>
            <body><div id="app"></div><script src="/libs/vue/vue.global.prod.js"></script>
            <script src="/libs/quasar/quasar.umd.prod.js"></script><script src="/js/MoquiLib.js"></script>
            <script src="/js/WebrootVue.qvt.js"></script><script>
            window.pending = []; window.calls = [];
            // the wait before an autosave (Notes.qvue AUTOSAVE_MS) is kept for the spec to run (autosave); the other waits pass
            window.autosaves = [];
            const [realSet, realClear] = [window.setTimeout.bind(window), window.clearTimeout.bind(window)];
            window.setTimeout = (fn, ms, ...more) => { if (ms !== 2500) return realSet(fn, ms, ...more); const wait = {fn}; autosaves.push(wait); return wait; };
            window.clearTimeout = id => { if (id && id.fn) autosaves = autosaves.filter(wait => wait !== id); else realClear(id); };
            window.autosave = () => { const count = autosaves.length; autosaves.splice(0).forEach(wait => wait.fn()); return count; };
            window.settle = () => new Promise(resolve => setTimeout(resolve, 0)).then(() => Vue.nextTick());
            window.pages = {N1: {wikiPageId: 'N1', pageName: 'First', text: '# First', currentVersionName: 'n1-v1', tags: [], records: []},
                N2: {wikiPageId: 'N2', pageName: 'Second', text: '# Second', currentVersionName: 'n2-v1', tags: [], records: []}};
            window.take = name => {const index = pending.findIndex(request => request.name === name); return pending.splice(index, 1)[0]};
            moqui.notifyMessages = () => {};
            moqui.handleAjaxError = () => {};
            moqui.request = (url, options) => {
                const name = url.split('/').pop(), params = Object.assign({}, options && options.params);
                calls.push({name, params});
                if (name === 'notes') return Promise.resolve({json: {noteList: [{wikiPageId: 'N1', title: 'First'}, {wikiPageId: 'N2', title: 'Second'}],
                    tagList: [], totalCount: 2}});
                if (name === 'note') return Promise.resolve({json: {page: Object.assign({}, pages[params.wikiPageId])}});
                return new Promise((resolve, reject) => pending.push({name, params, resolve, reject}));
            };
            fetch('/files/component/mr-boss/screen/Commons/Notes.qvue').then(response => response.text()).then(text => {
                const part = tag => text.slice(text.indexOf('<' + tag + '>') + tag.length + 2, text.lastIndexOf('<' + '/' + tag + '>'));
                const module = {}; new Function('module', part('script'))(module);
                window.app = Vue.createApp({data() { return {basePath: '/apps', linkBasePath: '/qapps', currentPathList: ['Commons', 'Notes'],
                        currentParameters: {wikiPageId: 'N1'}, show: true}; },
                    methods: {setUrl(url) { const match = /wikiPageId=([^&]+)/.exec(url); this.currentParameters = match ? {wikiPageId: decodeURIComponent(match[1])} : {}; }},
                    template: '<notes-screen v-if="show" ref="screen"></notes-screen>'});
                app.use(Quasar); Object.entries(moqui.qvt.components).forEach(([name, component]) => app.component(name, component));
                app.component('notes-screen', Object.assign(module.exports, {template: part('template')})); window.vm = app.mount('#app');
            });
            </script></body></html>`)
        page.waitFor(() => !!(window.vm && vm.$refs.screen && vm.$refs.screen.note && vm.$refs.screen.note.wikiPageId === "N1"))
        // the first edit's save is held; more is typed, then the second note is opened from the list
        page.evaluate(async () => {
            const screen = vm.$refs.screen
            screen.text = "# First\nline1"
            screen.saveNow(null, false)
            await settle()
            screen.text = "# First\nline1\nline2"
            await settle()
            return true
        })
        page.getByText("Second", {exact: true}).click()
        page.evaluate(async () => {
            await settle()
            return true
        })
        const beforeRelease = page.evaluate(() => ({
            saves: calls.filter(call => call.name === "saveNote").length,
            noteLoads: calls.filter(call => call.name === "note").length
        }))
        page.evaluate(async () => {
            take("saveNote").resolve({json: {currentVersionName: "n1-v2", savedText: "now"}})
            await settle()
            return true
        })
        page.waitFor(() => pending.some(request => request.name === "saveNote"))
        const second = page.evaluate(() => pending.find(request => request.name === "saveNote").params)
        page.evaluate(async () => {
            take("saveNote").resolve({json: {currentVersionName: "n1-v3", savedText: "now"}})
            await settle()
            return true
        })
        page.waitFor(() => vm.$refs.screen.note && vm.$refs.screen.note.wikiPageId === "N2")
        const opened = page.evaluate(() => {
            const screen = vm.$refs.screen
            return {savedText: screen.savedText, baseVersion: screen.baseVersion, dirty: screen.dirty, savedAt: screen.savedAt}
        })
        return {beforeRelease, second, opened}
    },
    then({beforeRelease, second, opened}) {
        // the second note waits for the first's save: nothing more is sent or loaded before it answers
        beforeRelease.saves == 1
        beforeRelease.noteLoads == 1
        // then what was typed after it is saved on the version it made
        second.wikiPageId == "N1"
        second.pageText == "# First\nline1\nline2"
        second.baseVersionName == "n1-v2"
        // and the second note opens with its own saved state
        opened.savedText == "# Second"
        opened.baseVersion == "n2-v1"
        opened.dirty == false
        opened.savedAt == ""
    }
})

// what the note's screen has, a save of a text, the answer to it (with more typed before it comes), and what was sent
const state = () =>
    page.evaluate(() => {
        const screen = vm.$refs.screen
        return {text: screen.text, savedText: screen.savedText, baseVersion: screen.baseVersion, dirty: screen.dirty}
    })
const save = text =>
    page.evaluate(async text => {
        const screen = vm.$refs.screen
        screen.text = text
        screen.saveNow(null, false)
        await settle()
        return true
    }, text)
const answer = (json, typed) =>
    page.evaluate(
        async ({json, typed}) => {
            if (typed) vm.$refs.screen.text = typed
            await settle()
            take("saveNote").resolve({json})
            await settle()
            return true
        },
        {json, typed: typed || null}
    )
const params = () => page.evaluate(() => pending.find(request => request.name === "saveNote").params)

// Others' text that a save took in (KnowledgeServices.save#Page, mergedText): the text area takes it, or says with its next save what
// it was made from.
feature("a save that took in what others wrote is the note's text, and is not taken out by what was typed meanwhile", {
    when() {
        save("# Second\nmine")
        const first = params()
        answer({
            currentVersionName: "n2-v1",
            mergedText: "# Second\nmine\n\nTheirs.\n",
            mergedVersionName: "n2-v2",
            savedText: "now"
        })
        const taken = state()
        save("# Second\nmine, more\n\nTheirs.\n")
        answer(
            {
                currentVersionName: "n2-v2",
                mergedText: "# Second\nmine, more\n\nTheirs.\n\nAgain.\n",
                mergedVersionName: "n2-v3",
                savedText: "now"
            },
            "# Second\nmine, more and more\n\nTheirs.\n"
        )
        const typed = state()
        const autosaves = page.evaluate(() => autosave())
        page.waitFor(() => pending.some(request => request.name === "saveNote"))
        const second = params()
        answer({
            currentVersionName: "n2-v3",
            mergedText: "# Second\nmine, more and more\n\nTheirs.\n\nAgain.\n",
            mergedVersionName: "n2-v4",
            savedText: "now"
        })
        return {first, taken, typed, autosaves, second, last: state()}
    },
    then({first, taken, typed, autosaves, second, last}) {
        first.baseText === undefined
        taken.text == "# Second\nmine\n\nTheirs.\n"
        taken.savedText == taken.text
        taken.baseVersion == "n2-v2"
        taken.dirty == false
        // what is typed stays, and the save after it says what it was made from
        typed.text == "# Second\nmine, more and more\n\nTheirs.\n"
        typed.dirty == true
        autosaves > 0
        second.baseVersionName == "n2-v3"
        second.baseText == "# Second\nmine, more\n\nTheirs.\n"
        last.text == "# Second\nmine, more and more\n\nTheirs.\n\nAgain.\n"
        last.dirty == false
    }
})

// Only what others wrote is a conflict (KnowledgeServices.save#Page): after any other error the text area tries again as before.
feature("a save that failed is tried again with what its text was made from, and a conflict says what saving anyway takes out", {
    when() {
        const text = state().text
        save(text + "More.\n")
        answer(
            {
                currentVersionName: "n2-v4",
                mergedText: text + "More.\n\nTheirs too.\n",
                mergedVersionName: "n2-v5",
                savedText: "now"
            },
            text + "More and more.\n"
        )
        const autosaves = page.evaluate(() => autosave())
        page.waitFor(() => pending.some(request => request.name === "saveNote"))
        const held = params()
        const failed = page.evaluate(async () => {
            take("saveNote").reject(new Error("deadlock"))
            await settle()
            const screen = vm.$refs.screen
            return {conflict: screen.conflict, saveFailed: screen.saveFailed}
        })
        save(text + "More and more, again.\n")
        const again = params()
        answer({conflict: true, conflictText: "Someone changed the same part of this page"})
        page.waitFor(() => !!document.querySelector(".q-banner"))
        const banner = page.evaluate(() => document.querySelector(".q-banner").textContent)
        return {text, autosaves, held, failed, again, banner}
    },
    then({text, autosaves, held, failed, again, banner}) {
        autosaves > 0
        held.baseText == text + "More.\n"
        failed.conflict == null
        failed.saveFailed == true
        again.baseText == held.baseText
        again.baseVersionName == "n2-v5"
        banner.includes("Someone changed the same part of this page.")
        banner.includes("takes out what others wrote since")
    }
})

feature("who keeps no new notes reads and deletes the old ones, and is offered nothing that is refused", {
    when() {
        return page.evaluate(async () => {
            const request = moqui.request
            const screen = vm.$refs.screen
            const wait = async () => { for (let at = 0; at < 8; at++) await settle() }
            // the buttons, the menu of the note and the lines to type in
            const offered = async () => {
                document.querySelector('[aria-label="Note actions"]').click()
                await wait()
                const menu = Array.from(document.querySelectorAll(".q-menu .q-item"), item => item.innerText.split("\n").pop()).join()
                document.querySelector('[aria-label="Note actions"]').click()
                await wait()
                return {menu, newNote: document.body.innerText.includes("New note"), pins: document.querySelectorAll('[aria-label="Pin"]').length,
                    lines: ["boss-notes-tag", "boss-notes-record", "boss-notes-closed"].map(id => !!document.getElementById(id)), readonly: (area => area.readOnly ?? !area.isContentEditable)(document.getElementById("boss-notes-editor"))}
            }
            const as = async (canCreate, wikiPageId) => {
                Object.assign(pages[wikiPageId], {canUpdate: canCreate, canDelete: true, tags: ["Home"]})
                moqui.request = (url, options) => request(url, options).then(({json}) => ({json: url.endsWith("/notes") ? {...json, canCreate} : json}))
                await screen.loadList()
                screen.loadNote(wikiPageId)
                await wait()
                return offered()
            }
            const [staff, outside] = [await as(true, "N1"), await as(false, "N2")]
            const before = calls.length
            screen.newNote()
            await wait()
            moqui.request = request
            return {staff, outside, asked: calls.slice(before).map(call => call.name)}
        })
    },
    then({staff, outside, asked}) {
        assert.deepEqual(staff, {menu: "Save a named version,Move to a space,Copy link,Delete", newNote: true, pins: 3, lines: [true, true, false], readonly: false})
        assert.deepEqual(outside, {menu: "Copy link,Delete", newNote: false, pins: 0, lines: [false, false, true], readonly: true})
        asked == []
    }
})
