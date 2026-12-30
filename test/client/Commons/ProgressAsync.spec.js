// The progress of work in the background (screen/Commons/Contacts/ImportProgress.qvue: the imports, the duplicate scan and the
// period close): it asks its screen's state as soon as it listens and slowly after that, so a message it missed costs seconds,
// work that failed never shows as done, and the page is not read again while its user types in a field. No server: what the screens' state transitions answer is BackgroundProgress.
// Run: ./moq test-client mr-boss --offline --spec ProgressAsync
let page
spec({
    server: false,
    timeout: 15,
    setupSpec() {
        page = browser.newPage({viewport: {width: 900, height: 400}})
    }
})

feature("it asks once it listens, again after a while until the work has ended, and shows a failure as one", {
    expect() {
        page.setContent(`<!doctype html><html><body><input id="minScore"><div id="app"></div>
            <script src="/libs/vue/vue.global.prod.js"></script><script src="/libs/quasar/quasar.umd.prod.js"></script>
            <script src="/js/MoquiLib.js"></script><script src="/js/WebrootVue.qvt.js"></script><script>
            // the component's waits are kept for the spec to run; the shorter ones are the libraries' own
            window.waits = []; window.did = []; window.reloads = 0;
            const [realSet, realClear] = [window.setTimeout.bind(window), window.clearTimeout.bind(window)];
            window.setTimeout = (fn, ms, ...more) => { if (!(ms >= 500)) return realSet(fn, ms, ...more); const wait = Object.freeze({fn, ms}); waits.push(wait); return wait; };
            window.clearTimeout = (id) => { if (id && id.fn) waits = waits.filter(wait => wait !== id); else realClear(id); };
            window.runWait = () => { const wait = waits.shift(); if (!wait) return null; wait.fn(); return wait.ms; };
            window.settle = () => new Promise(resolve => realSet(resolve, 0)).then(() => Vue.nextTick());
            window.pending = [];
            moqui.request = (url, options) => { did.push('ask ' + url + ' ' + options.params.importId); return new Promise((resolve, reject) => pending.push({resolve, reject})); };
            window.answer = (json) => { pending.shift().resolve({json}); return settle(); };
            window.noAnswer = (status) => { pending.shift().reject({status}); return settle(); };
            const client = {
                registerListener(topic, fn) { did.push('listen ' + topic); window.tell = (message) => { fn({topic, message}); return Vue.nextTick(); }; return () => did.push('unlisten'); },
                onState(fn) { window.socket = fn; return () => { window.socket = null; }; }
            };
            fetch('/files/component/mr-boss/screen/Commons/Contacts/ImportProgress.qvue').then(response => response.text()).then(text => {
                const part = tag => text.slice(text.indexOf('<' + tag + '>') + tag.length + 2, text.lastIndexOf('<' + '/' + tag + '>'));
                const module = {}; new Function('module', part('script'))(module);
                const app = Vue.createApp({data() { return {show: true, currentLinkUrl: '', notificationClient: Vue.markRaw(client)}; }, methods: {reloadSubscreens() { reloads++; }},
                    provide: {mScreen: {path: '/qapps/X/CloseProgress', parameters: {importId: 'RUN', topic: 'PeriodClose', runningText: 'Closing', doneText: 'Closed', failedText: 'Not closed'}}},
                    template: '<work-progress ref="work" v-if="show"></work-progress>'});
                app.use(Quasar); app.component('work-progress', Object.assign(module.exports, {template: part('template')})); window.vm = app.mount('#app');
            });
            </script></body></html>`)
        page.waitFor(() => !!(window.vm && pending.length))
        const seen = page.evaluate(async () => {
            const shown = () => [
                document.querySelector(".col").innerText,
                Array.from(document.querySelectorAll(".q-icon"))
                    .map(icon => icon.className.match(/text-(positive|negative)/)?.[1])
                    .filter(Boolean)
                    .join()
            ]
            const out = {first: did.slice(), waits: []}
            await noAnswer(0)
            for (let at = 0; at < 4; at++) {
                out.waits.push(runWait())
                await answer({finished: false})
            }
            // the socket comes back: asked at once, in place of the wait
            socket("open")
            out.reopened = [pending.length, waits.length]
            out.running = shown()
            await answer({finished: false})
            // the page around it was drawn again in place: asked at once, with what it shows kept
            vm.$refs.work.shellRefresh()
            out.redrawn = [pending.length, waits.length]
            await answer({finished: true, failed: true})
            out.failed = shown()
            // the page is read again once the user has left the field they type in
            const typing = document.querySelector("#minScore")
            typing.focus()
            out.afterEnd = [pending.length, waits.length, runWait(), reloads]
            typing.blur()
            out.left = [waits.length, runWait(), reloads, waits.length]
            // the page drawn still shows it, though the work has ended: the page is read once more, slowly
            vm.$refs.work.shellRefresh()
            vm.$refs.work.shellRefresh()
            out.stillThere = [pending.length, waits.map(wait => wait.ms).join()]
            // the same page once more: the message comes first, then the answer that is no news
            vm.show = false
            await settle()
            vm.show = true
            await settle()
            await tell({progressKey: "OTHER", finished: true, failed: true})
            out.other = shown()
            await tell({progressKey: "RUN", finished: true, closed: true, failed: false})
            await answer({finished: true, failed: true})
            out.done = shown()
            // left before the answer, and refused: neither asks again
            waits = []
            vm.show = false
            await settle()
            vm.show = true
            await settle()
            vm.show = false
            await settle()
            await answer({finished: false})
            vm.show = true
            await settle()
            await noAnswer(403)
            out.over = [pending.length, waits.length, did.filter(one => one === "unlisten").length]
            return out
        })
        seen.first == ["listen PeriodClose", "ask /qapps/X/CloseProgress/state RUN"]
        seen.waits == [1000, 3000, 10000, 10000]
        seen.reopened == [1, 0]
        seen.running == ["Closing", ""]
        seen.redrawn == [1, 0]
        seen.failed == ["Not closed", "negative"]
        seen.afterEnd == [0, 1, 800, 0]
        seen.left == [1, 2000, 1, 0]
        seen.stillThere == [0, "10000"]
        seen.other == ["Closing", ""]
        seen.done == ["Closed", "positive"]
        seen.over == [0, 0, 3]
    }
})
