// The search of Rooms and equipment (screen/Commons/Calendar/Schedules.qvue; Big-Reviews1 1.11): the name typed, the type and the
// seats are the service's to narrow by, before its limit, so a room past the rows shown is found; the rows shown are the last
// search's, whichever answer comes last, each with its bookings, read 100 resources at a time. Book's picker asks the server too.
// No server: what the resources transition finds is Schedules' and MaintenanceScheduling's.
// Run: ./moq test-client mr-boss --offline --spec SchedulesSearch
let page
spec({
    server: false,
    timeout: 15,
    setupSpec() {
        page = browser.newPage({viewport: {width: 1280, height: 900}, settleAfterAction: false})
    }
})

feature("a room past the rows shown is found by name, type and seats, with its bookings, and the last search's rows stay", {
    when() {
        page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css"></head>
            <body><div id="app"></div><script src="/libs/vue/vue.global.prod.js"></script>
            <script src="/libs/quasar/quasar.umd.prod.js"></script><script src="/js/MoquiLib.js"></script>
            <script src="/js/WebrootVue.qvt.js"></script><script>
            window.calls = []; window.held = [];
            // the screen's waits after typing pass ten times as fast, in their order, and its dialogs and menus open at once
            const realSet = window.setTimeout.bind(window);
            window.setTimeout = (fn, ms, ...more) => realSet(fn, ms / 10, ...more);
            [Quasar.QDialog, Quasar.QMenu, Quasar.QSelect].forEach(one => { one.props.transitionDuration.default = 0; });
            const room = (n) => ({resourceType: 'room', resourceId: 'R' + n, key: 'room|R' + n, name: 'Room ' + n, typeLabel: 'Meeting room', policyText: 'Booked at once'});
            const zenith = Object.assign(room(999), {name: 'Zenith room', policyText: 'A booking waits for approval by Ann'});
            moqui.handleAjaxError = (err) => { throw err; };
            moqui.request = (url, options) => {
                const name = url.split('/').pop(), params = Object.assign({}, options && options.params);
                calls.push({name, params});
                if (name === 'bookings') return Promise.resolve({json: {bookingList: params.keys.split(',').map(key => ({resourceKey: key, key: key + '|E',
                    title: 'Meeting in ' + key, start: '2026-11-17 10:00', end: '2026-11-17 11:00'})), failedSources: []}});
                if (name === 'resourceOptions') return Promise.resolve({json: params.term ? [{value: zenith.key, label: zenith.name, policyText: zenith.policyText}] : []});
                const narrowed = params.text || Number(params.minCapacity) > 0;
                const answer = {json: {resourceList: narrowed ? [zenith] : Array.from({length: 101}, (none, n) => room(n + 1)), timeZone: 'UTC', todayText: '2026-11-17'}};
                if (params.text === 'slow') return new Promise(resolve => held.push(() => resolve({json: Object.assign({}, answer.json, {resourceList: [room(1)]})})));
                return Promise.resolve(answer);
            };
            fetch('/files/component/mr-boss/screen/Commons/Calendar/Schedules.qvue').then(response => response.text()).then(text => {
                const part = tag => text.slice(text.indexOf('<' + tag + '>') + tag.length + 2, text.lastIndexOf('<' + '/' + tag + '>'));
                const module = {}; new Function('module', part('script'))(module);
                window.app = Vue.createApp({data() { return {basePath: '/apps', linkBasePath: '/qapps', currentPathList: ['Commons', 'Calendar', 'Schedules'],
                        currentParameters: {type: 'room'}}; },
                    methods: {addSubscreen() {}, setUrl(url) { this.currentParameters = Object.fromEntries(new URLSearchParams(url.split('?')[1] || '')); }},
                    template: '<schedules-screen ref="screen"></schedules-screen>'});
                app.use(Quasar); Object.entries(moqui.qvt.components).forEach(([name, component]) => app.component(name, component));
                app.component('schedules-screen', Object.assign(module.exports, {template: part('template')})); window.vm = app.mount('#app');
            });
            </script></body></html>`)
        const asked = name => page.evaluate(name => calls.filter(call => call.name === name).map(call => call.params), name)
        const rows = () => page.evaluate(() => Array.from(document.querySelectorAll("[data-resource]")).map(node => node.dataset.resource))
        const waitForRows = count =>
            page.waitFor(
                count =>
                    document.querySelectorAll("[data-resource]").length === count &&
                    document.querySelectorAll("[data-resource] .bg-grey-5").length === count,
                {arg: count}
            )
        waitForRows(101)
        const first = {resources: asked("resources"), keys: asked("bookings").map(params => params.keys.split(",").length)}
        const find = page.locator("#boss-sched-filter")
        find.fill("slow")
        page.waitFor(() => held.length === 1)
        find.fill("zenith")
        waitForRows(1)
        page.evaluate(async () => {
            held.shift()()
            await new Promise(resolve => setTimeout(resolve, 0))
            await Vue.nextTick()
            return true
        })
        const found = {resources: asked("resources").pop(), rows: rows(), bookings: asked("bookings").pop()}
        find.fill("")
        waitForRows(101)
        page.locator("#boss-sched-capacity").fill("40")
        waitForRows(1)
        const seats = {resources: asked("resources").pop(), rows: rows()}
        page.locator("#boss-sched-capacity").fill("")
        waitForRows(101)
        // Book: a room that is not among the rows, by its name
        page.getByRole("button", {name: "Book", exact: true}).click()
        const picker = page.getByRole("dialog").getByLabel("Room or equipment", {exact: true})
        picker.click()
        picker.fill("zenith")
        page.getByRole("option", {name: "Zenith room"}).click()
        page.waitFor(() => document.querySelector(".q-dialog").innerText.includes("A booking waits for approval by Ann"))
        return {first, found, seats, picked: asked("resourceOptions").pop()}
    },
    then({first, found, seats, picked}) {
        first.resources.length == 1
        first.resources[0].type == "room"
        first.keys == [100, 1]
        found.resources.text == "zenith"
        found.resources.type == "room"
        found.rows == ["room|R999"]
        found.bookings.keys == "room|R999"
        Number(seats.resources.minCapacity) == 40
        seats.rows == ["room|R999"]
        picked.term == "zenith"
    }
})
