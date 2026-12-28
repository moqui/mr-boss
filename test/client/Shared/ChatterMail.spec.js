// A linked mail in a record's Chatter (screen/Shared/Chatter.qvue): shown as Mail shows one (m-html-view), the images of other
// hosts only once the reader asks, for its body and its quoted text together; a note's own image is in the page. The real
// component with answers of the test's own, so without a database.
// Run: ./target/release/moqui test-client mr-boss --offline --spec ChatterMail
let page
spec({
    server: false,
    timeout: 15,
    setupSpec() { page = browser.newPage({viewport: {width: 1280, height: 900}}) }
})

feature("a linked mail's images of other hosts are held back until the reader asks for them", {
    when() {
        page.setContent(`<!doctype html><html><head><script>window.asked = [];
            document.addEventListener("securitypolicyviolation", (event) => window.asked.push(event.blockedURI));</script>
            <meta http-equiv="Content-Security-Policy" content="img-src 'self' data: blob:">
            <link rel="stylesheet" href="/libs/quasar/quasar.prod.css"><link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head>
            <body><div id="app"></div><script src="/libs/vue/vue.global.prod.js"></script>
            <script src="/libs/quasar/quasar.umd.prod.js"></script><script src="/js/MoquiLib.js"></script>
            <script src="/js/WebrootVue.qvt.js"></script><script>
            const own = '/files/component/webroot/screen/webroot/images/pwa-icon-192.png';
            const entry = (values) => Object.assign({attachments: [], reactions: [], icon: 'sym_o_mail', color: 'info', authorName: 'Bob', dateText: 'today'}, values);
            const answers = {
                chatterData: {visible: true, record: {}, me: {}, filterList: [{value: 'all', label: 'All'}]},
                timeline: {entryList: [
                    entry({key: 'mail', kind: 'message', kindLabel: 'Email', communicationEventTypeId: 'Email',
                        bodyHtml: '<p>Hello</p><img src="https://far.example/body.png" alt="far">',
                        quotedHtml: '<p>Earlier</p><img src="https://far.example/quoted.png" alt="far">'}),
                    entry({key: 'note', kind: 'note', kindLabel: 'Note', communicationEventTypeId: 'Comment',
                        bodyHtml: '<p>Noted</p><img src="' + own + '" alt="own">'})]}
            };
            moqui.request = (url) => Promise.resolve({json: answers[url.split('/').pop()] || {}});
            fetch('/files/component/mr-boss/screen/Shared/Chatter.qvue').then(response => response.text()).then(text => {
                const part = tag => text.slice(text.indexOf('<' + tag + '>') + tag.length + 2, text.lastIndexOf('<' + '/' + tag + '>'));
                const module = {}; new Function('module', part('script'))(module);
                window.app = Vue.createApp({data() { return {basePath: '/apps', linkBasePath: '/qapps', appRootPath: '', currentAppName: 'Commons',
                        currentParameters: {}, currentLinkUrl: '', shellData: null}; },
                    provide() { return {mRecordPanel: {recordEntity: 'moqui.test.Record', recordId: 'R1', appRoot: 'Commons'}}; },
                    template: '<chatter-panel ref="panel"></chatter-panel>'});
                app.use(Quasar); Object.entries(moqui.qvt.components).forEach(([name, component]) => app.component(name, component));
                app.component('chatter-panel', Object.assign(module.exports, {template: part('template')})); window.vm = app.mount('#app');
            });
            </script></body></html>`)
        page.evaluate(() => {
            // what the page and its frames show, and what was asked of the other host
            window.shown = () => {
                const frames = Array.from(document.querySelectorAll("iframe.m-html-view-frame"), (frame) => frame.contentDocument)
                const sources = (root) => Array.from(root.querySelectorAll("img"), (image) => image.getAttribute("src")).filter((src) => src && !src.startsWith("data:"))
                return {frames: frames.map((doc) => doc.body.innerText.trim()), framed: frames.flatMap(sources), inPage: sources(document),
                    bars: document.querySelectorAll(".m-html-view-show").length, asked: window.asked.filter((uri) => uri.includes("far.example")).length}
            }
            window.ready = (count) => {
                const frames = Array.from(document.querySelectorAll("iframe.m-html-view-frame"))
                return frames.length === count && frames.every((frame) => frame.contentDocument && frame.contentDocument.getElementById("m-hv-root"))
            }
        })
        page.waitFor(() => window.ready(1) && document.querySelector(".m-html-view-show"))
        const first = page.evaluate(() => window.shown())
        const offered = page.evaluate(() => ({discuss: document.body.innerText.includes("Discuss"), timeline: document.body.innerText.includes("Bob")}))
        page.evaluate(() => { window.vm.$refs.panel.chatUrl = "/qapps/Comms/Chat"; return Vue.nextTick() })
        const withChat = page.evaluate(() => document.body.innerText.includes("Discuss"))
        page.getByText("Show quoted text").click()
        page.waitFor(() => window.ready(2) && document.querySelectorAll(".m-html-view-show").length === 2)
        const quoted = page.evaluate(() => window.shown())
        page.evaluate(() => { document.querySelector(".m-html-view-show").click() })
        page.waitFor(() => window.ready(2) && window.shown().framed.length === 2)
        const asked = page.evaluate(() => window.shown())
        page.close()
        return {first, quoted, asked, offered, withChat}
    },
    then({first, quoted, asked, offered, withChat}) {
        // the record's chat room only where the server gives the person's page of it
        offered.timeline == true && offered.discuss == false
        withChat == true
        first.frames.length == 1 && first.frames[0].includes("Hello")
        first.framed.length == 0 && first.bars == 1 && first.asked == 0
        // the note's image, of this site, is in the page
        first.inPage.length == 1 && first.inPage[0].endsWith("pwa-icon-192.png")
        quoted.frames[1].includes("Earlier")
        quoted.framed.length == 0 && quoted.asked == 0
        // one choice for the mail: its body's images and its quoted text's
        asked.framed.join() == "https://far.example/body.png,https://far.example/quoted.png"
        asked.bars == 0
    }
})
