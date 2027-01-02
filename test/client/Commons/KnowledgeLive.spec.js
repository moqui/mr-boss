// The Knowledge page while others write it (Entity Watch): who reads it sees their text live, once one there edits, and gets
// the saved page back when the last of them leaves; who writes in it edits; who closed it is left alone. The document and who
// is there are stood in for: the document itself is the webroot's (WebrootVue.qvt.coedit.page.js).
let page
spec({
    server: false,
    timeout: 15,
    setupSpec() {
        page = browser.newPage({viewport: {width: 1280, height: 900}})
        page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
            <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head>
            <body><div id="app"></div><script src="/libs/vue/vue.global.prod.js"></script>
            <script src="/libs/quasar/quasar.umd.prod.js"></script><script src="/js/MoquiLib.js"></script>
            <script src="/js/WebrootVue.qvt.js"></script><script>
            window.loads = 0; window.canUpdate = true; window.canDelete = false;
            window.settle = () => new Promise(resolve => setTimeout(resolve, 0)).then(() => Vue.nextTick());
            moqui.notifyMessages = () => {}; moqui.handleAjaxError = () => {};
            moqui.watch = {on: true, follow() {}, state: Vue.reactive({people: []})};
            moqui.request = (url) => {
                const name = url.split('/').pop();
                if (name === 'page') { loads++; return Promise.resolve({json: {page: {wikiPageId: 'K1', wikiSpaceId: 'S', pagePath: 'Home', title: 'Home', text: 'Saved ' + loads,
                    exists: true, canUpdate, canDelete, wikiType: 'md', tags: [], records: [], links: [], attachments: [{filename: 'a.txt'}], reviews: [], crumbs: [], breadcrumbs: [], children: [], backlinks: [], watchers: [], versionCount: 1, currentVersionName: 'v1'}}}); }
                return Promise.resolve({json: {spaceList: [{wikiSpaceId: 'S', title: 'Space', description: 'Space', value: 'S', label: 'Space'}], recentList: [], pageList: [], childList: []}});
            };
            window.writes = editing => { moqui.watch.state.people = editing === null ? [] : [{entity: 'moqui.resource.wiki.WikiPage', id: 'K1', people: [{editing}]}]; return settle(); };
            window.docStatus = (state, ...edits) => { document_.$emit('status', {state, pending: 0, peers: edits.map((one, at) => ({client: 'c' + at, name: 'B', edits: one}))}); return settle(); };
            window.now = () => ({following: vm.$refs.screen.following, editing: vm.$refs.screen.editing, inside: !!window.document_,
                shown: !!document.getElementById('boss-knowledge-editor') && document.getElementById('boss-knowledge-editor').offsetParent !== null,
                text: !!document.getElementById('boss-knowledge-body'), offer: !!document.getElementById('boss-knowledge-live'), loads});
            fetch('/files/component/mr-boss/screen/Commons/Knowledge.qvue').then(response => response.text()).then(text => {
                const part = tag => text.slice(text.indexOf('<' + tag + '>') + tag.length + 2, text.lastIndexOf('<' + '/' + tag + '>'));
                const module = {}; new Function('module', part('script'))(module);
                window.app = Vue.createApp({data() { return {basePath: '/apps', linkBasePath: '/qapps', currentPathList: ['Commons', 'Knowledge'],
                        currentParameters: {wikiPageId: 'K1'}, notificationClient: {}}; },
                    methods: {setUrl() {}, addSubscreen() {}, getLinkPath: path => path}, template: '<knowledge-screen ref="screen"></knowledge-screen>'});
                app.use(Quasar); Object.entries(moqui.qvt.components).forEach(([name, component]) => app.component(name, component));
                app.component('m-chatter', {template: '<i></i>'});
                app.component('m-markdown', {template: '<p>text</p>'});
                app.component('m-coedit', {props: ['docKey', 'follows'], emits: ['status', 'saved', 'fallback', 'wrote'], template: '<p>the document</p>',
                    created() { window.document_ = this; }, unmounted() { window.document_ = null; }});
                app.component('knowledge-screen', Object.assign(module.exports, {template: part('template')})); window.vm = app.mount('#app');
            });
            </script></body></html>`)
        page.waitFor(() => !!(window.vm && vm.$refs.screen && vm.$refs.screen.page && document.getElementById("boss-knowledge-body")))
    }
})

feature("who reads a page others write sees it live, and the page as saved when the last who edits left", {
    when() {
        return page.evaluate(async () => {
            const out = {}
            await writes(true)
            out.wait = now()
            // only another who follows is there: what was typed was a comment
            await docStatus("synced", false)
            out.comment = now()
            await docStatus("synced", false, true)
            out.live = now()
            const { follows, docKey } = document_.$props
            Object.assign(out, {follows, docKey})
            await docStatus("synced", false)
            document_.$emit("saved", {name: "B"})
            await settle()
            await settle()
            out.saved = now()
            await writes(null)
            return out
        })
    },
    then({wait, comment, live, follows, docKey, saved}) {
        [wait.following, wait.shown, wait.text] == ["wait", false, true]
        [comment.following, comment.shown, comment.text] == ["wait", false, true]
        [live.following, live.shown, live.text, live.editing] == ["on", true, false, false]
        follows === true
        docKey == "WikiPage:K1"
        [saved.following, saved.shown, saved.text] == ["", false, true]
        saved.loads == live.loads + 1
    }
})

feature("who writes in the live text edits it, in the same document; who closed it stays out until nobody writes, or asks", {
    when() {
        return page.evaluate(async () => {
            const out = {}
            await writes(true)
            await docStatus("synced", true)
            const same = document_
            document_.$emit("wrote")
            await settle()
            out.wrote = Object.assign(now(), {same: document_ === same})
            vm.$refs.screen.cancelEdit()
            await settle()
            await settle()
            out.done = now()
            document.getElementById("boss-knowledge-live").click()
            await settle()
            await docStatus("synced", true)
            out.asked = now()
            document.getElementById("boss-knowledge-live-close").click()
            await settle()
            await settle()
            out.closed = now()
            await writes(false)
            await writes(true)
            out.again = now()
            // the other is in the text, and the page is told that they write only after the user is done
            await docStatus("synced", true)
            document_.$emit("wrote")
            await settle()
            await writes(false)
            vm.$refs.screen.cancelEdit()
            await settle()
            await writes(true)
            out.late = now()
            await writes(null)
            return out
        })
    },
    then({wrote, done, asked, closed, again, late}) {
        [wrote.editing, wrote.following, wrote.shown, wrote.same] == [true, "", true, true]
        [done.editing, done.following, done.inside, done.offer] == [false, "", false, true]
        asked.following == "on"
        [closed.following, closed.offer] == ["", true]
        again.following == "wait"
        [late.editing, late.following, late.offer] == [false, "", true]
    }
})

feature("nothing takes the page away from who is typing on it, and who may only read it sees it live too", {
    when() {
        return page.evaluate(async () => {
            const out = {}
            const field = document.createElement("textarea")
            vm.$refs.screen.$el.appendChild(field)
            field.focus()
            await writes(true)
            out.typing = now()
            field.remove()
            await writes(null)
            canUpdate = false
            vm.$refs.screen.reloadPage()
            await settle()
            await settle()
            await writes(true)
            await docStatus("readonly", true)
            out.reader = Object.assign(now(), {note: document.getElementById("boss-knowledge-following").textContent})
            // who may not write may still delete, in their notes from before
            const icons = () => { const {page, canEdit, canDelete} = vm.$refs.screen; return [canEdit, canDelete, document.querySelectorAll(".q-btn .q-icon.text-negative, .q-btn.text-negative").length, page.canDelete] }
            const none = icons()
            canDelete = true
            vm.$refs.screen.reloadPage()
            await settle()
            await settle()
            out.deletes = [none, icons()]
            canDelete = false
            return out
        })
    },
    then({typing, reader, deletes}) {
        assert.deepEqual(deletes, [[false, false, 0, false], [false, true, 1, true]])
        [typing.following, typing.offer] == ["", true]
        [reader.following, reader.shown, reader.note.includes("may write")] == ["on", true, false]
    }
})

feature("a review is compared by the server's word on what an approval takes away, and is decided in the dialog once that is shown", {
    when() {
        return page.evaluate(async () => {
            const screen = vm.$refs.screen
            const request = moqui.request
            const [asked, decided] = [[], []]
            let answer
            moqui.request = (url, options) => {
                const name = url.split("/").pop()
                if (name === "decideReview") { decided.push(options.params); return Promise.reject({status: 400}) }
                if (name !== "diff") return name === "history" ? Promise.resolve({json: {versionList: []}}) : request(url, options)
                asked.push(options.params)
                return new Promise((resolve, reject) => { answer = {resolve: json => resolve({json}), reject} })
            }
            const wait = async () => { for (let at = 0; at < 6; at++) await settle() }
            const buttons = (within, text) => Array.from(document.querySelectorAll(within + " button")).some(one => one.textContent.includes(text))
            const now = () => ({approve: buttons(".q-dialog", "Approve and publish"),
                told: document.body.textContent.includes("Version 04 was published")})
            const out = {}
            const review = {wikiPageReviewId: "R1", versionName: "03", baseVersionName: "01", canDecide: true, requestedByName: "Ana"}
            // on the page itself it is only looked at, or sent back
            screen.page.reviews = [{...review, statusId: "WprRequested"}]
            await wait()
            out.onPage = ["See the changes", "Request changes", "Approve and publish"].map(text => buttons("#app", text))
            screen.openReviewCompare(review)
            await wait()
            out.before = now()
            out.first = asked[0]
            answer.resolve({html: "<p>change</p>", fromShort: "04", toShort: "03", basedText: "Version 04 was published since", comparedVersionName: "04"})
            await wait()
            out.shown = now()
            // another version is published, which the page is told of: it is compared with that before it can be approved
            asked.length = 0
            screen.entityChanged({paths: ["/apps/Commons/Knowledge/page"]})
            await wait()
            out.told = {asked: asked.map(one => one.wikiPageReviewId), approve: now().approve}
            answer.resolve({html: "<p>change</p>", fromShort: "05", toShort: "03", comparedVersionName: "05"})
            await wait()
            // the approval says what the change was compared with, and is refused when another is published by then: compared again
            screen.decide(review, "approve")
            await wait()
            out.stale = {decided, asked: asked.length, approve: now().approve}
            answer.resolve({html: "<p>change</p>", fromShort: "05", toShort: "03", comparedVersionName: "05"})
            await wait()
            // other versions are compared: the review's buttons go, also when its own answer comes after theirs
            screen.compare("01", "02")
            await wait()
            answer.resolve({html: "<p>other</p>", fromShort: "01", toShort: "02"})
            await wait()
            out.other = now()
            screen.openReviewCompare(review)
            await wait()
            const late = answer
            screen.compare("01", "02")
            await wait()
            answer.resolve({html: "<p>other</p>", fromShort: "01", toShort: "02"})
            late.resolve({html: "<p>change</p>", fromShort: "04", toShort: "03", basedText: "Version 04 was published since"})
            await wait()
            out.late = Object.assign(now(), {html: screen.diff.html})
            // a whiteboard's versions are pictures: it is approved beside the picture of the one asked about, which must be there
            const picture = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')
            out.boards = []
            for (const previewUrl of [picture, null, "data:image/svg+xml,broken"]) {
                screen.openReviewCompare(review)
                await wait()
                const failed = new Promise(resolve => document.addEventListener("error", resolve, {capture: true, once: true}))
                answer.resolve({html: "", stats: {}, boardList: [{versionName: "01", shortName: "01", previewUrl: picture}, {versionName: "03", shortName: "03", previewUrl}]})
                await wait()
                if (previewUrl && previewUrl !== picture) { await failed; await wait() }
                out.boards.push([document.querySelectorAll(".q-dialog img").length, now().approve, buttons(".q-dialog", "Request changes")])
            }
            // and with what the picture leaves out
            screen.openReviewCompare(review)
            await wait()
            answer.resolve({html: "", stats: {}, boardList: [{versionName: "03", shortName: "03", previewUrl: picture, notShownText: "The picture leaves out: pictures (1)."}]})
            await wait()
            out.leftOut = [document.querySelector(".q-dialog").textContent.includes("The picture leaves out: pictures (1)."), now().approve]
            screen.openReviewCompare(review)
            await wait()
            answer.reject({status: 400})
            await wait()
            out.refused = now()
            screen.page.reviews = []
            screen.history.open = false
            moqui.request = request
            return out
        })
    },
    then({first, onPage, before, shown, told, stale, other, late, boards, leftOut, refused}) {
        onPage == [true, true, false]
        [first.wikiPageReviewId, first.fromVersionName] == ["R1", undefined]
        before == {approve: false, told: false}
        shown == {approve: true, told: true}
        told == {asked: ["R1"], approve: false}
        stale == {decided: [{wikiPageReviewId: "R1", decision: "approve", comparedVersionName: "05"}], asked: 2, approve: false}
        leftOut == [true, true]
        other == {approve: false, told: false}
        late == {approve: false, told: false, html: "<p>other</p>"}
        boards == [[2, true, true], [1, false, true], [1, false, true]]
        refused == {approve: false, told: false}
    }
})

feature("the markdown text opens with the caret at its start and the page where it was, however long it is", {
    when() {
        return page.evaluate(async () => {
            const screen = vm.$refs.screen, {text, canUpdate} = screen.page
            screen.page.canUpdate = true
            screen.coeditOff = true
            screen.page.text = "A line of the page\n".repeat(400)
            window.scrollTo(0, 0)
            screen.startEdit()
            // the code editor, or the text area until it is here: each at the start
            const caret = (area) => area.tagName === "TEXTAREA" ? area.selectionStart : area.contains(getSelection().focusNode) && document.querySelector(".cm-line").contains(getSelection().focusNode) ? getSelection().focusOffset : -1
            const read = async () => {
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
                const area = document.getElementById("boss-knowledge-editor")
                return {focused: document.activeElement === area, caret: caret(area), scrolled: window.scrollY}
            }
            await settle()
            const area = await read()
            for (let at = 0; at < 200 && !document.querySelector(".cm-content"); at++) await new Promise(resolve => setTimeout(resolve, 25))
            const code = document.querySelector(".cm-content") && await read()
            screen.editing = false
            screen.coeditOff = false
            Object.assign(screen.page, {text, canUpdate})
            await settle()
            return {area, code}
        })
    },
    then({area, code}) {
        area == {focused: true, caret: 0, scrolled: 0}
        code == {focused: true, caret: 0, scrolled: 0}
    }
})
