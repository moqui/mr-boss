// ShareLocation (screen/Maintenance/WorkOrders/ShareLocation.qvue) where the customer was not told yet and the page goes: the share is
// stopped and no link is mailed, when the screen is left, as the page unloads, when no position comes for 30 seconds, and when the
// Android app's answer comes late. The real component with a made-up location, server and app; what the server does is
// MaintenanceShareLocation (test/Maintenance).
// Run: ./moq test-client mr-boss --offline --spec ShareLocation
spec({server: false, timeout: 15})

/** The screen with its share just made: window.calls has the posts by name with the share's id, and window.geo the watch to answer. app: the Android app's shell is there. */
function sharing(app) {
    const page = browser.newPage({viewport: {width: 800, height: 900}, settleAfterAction: false})
    page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css"></head><body><div id="app"></div></body></html>`)
    for (const src of ["/libs/vue/vue.global.prod.js", "/libs/quasar/quasar.umd.prod.js", "/js/MoquiLib.js", "/js/WebrootVue.qvt.js"]) page.addScript(src)
    page.evaluate(async app => {
        const text = await (await fetch("/files/component/mr-boss/screen/Maintenance/WorkOrders/ShareLocation.qvue")).text()
        const part = tag => text.slice(text.indexOf("<" + tag + ">") + tag.length + 2, text.lastIndexOf("</" + tag + ">"))
        const module = {}
        new Function("module", part("script"))(module)
        Object.assign(window, {calls: [], unloads: [], geo: {cleared: []}, waits: []})
        moqui.sessionToken = "TOKEN"
        moqui.notifyMessages = () => {}
        const answers = {
            info: {found: true, repair: true, name: "Repair", customerName: "Ada", plannedEnd: Date.now() + 7200000},
            share: {applied: true, shareId: "S1", linkSecret: "SECRET", thruDate: Date.now() + 3600000},
            reportClientLocation: {statusCode: 200}, sendLink: {applied: true, mailSent: true}, stop: {applied: true}
        }
        moqui.request = async (url, options) => {
            const name = url.split("?")[0].split("/").pop()
            if (name !== "info") calls.push([name, options.params.shareId || null])
            return {json: answers[name]}
        }
        // what goes as the page unloads
        window.fetch = (url, options) => { unloads.push({url, options}); return Promise.resolve(new Response("{}")) }
        Object.defineProperty(navigator, "geolocation", {value: {
            watchPosition(found, failed) { Object.assign(geo, {found, failed}); return 7 },
            clearWatch(id) { geo.cleared.push(id) }
        }})
        // the wait for a position is the test's to end
        const {setTimeout, clearTimeout} = window
        window.setTimeout = (run, ms, ...more) => ms === 30000 ? "wait" + waits.push(run) : setTimeout(run, ms, ...more)
        window.clearTimeout = id => { if (/^wait/.test(id)) waits[id.slice(4) - 1] = null; else clearTimeout(id) }
        if (app) window.moquiDesktop = {location: {allow: () => true, start: () => new Promise(resolve => { window.started = resolve }), stop: id => { calls.push(["app stop", id]); return true }}}
        window.settle = async () => { for (let i = 0; i < 3; i++) { await new Promise(resolve => setTimeout(resolve, 0)); await Vue.nextTick() } }
        const root = Vue.createApp({
            data: () => ({show: true}),
            provide: {mScreen: {path: "/apps/Maintenance/WorkOrders/ShareLocation", parameters: {workEffortId: "W1"}}},
            template: '<share-location v-if="show" ref="screen"/>'
        })
        root.use(Quasar)
        root.component("share-location", Object.assign(module.exports, {template: part("template")}))
        window.vm = root.mount("#app")
        await settle()
        document.querySelector("#ShareLocationGo").click()
        await settle()
        // all there is to see of the share, and whether its link is still held
        window.now = () => ({calls: calls.splice(0), cleared: geo.cleared.splice(0), shareId: vm.$refs.screen?.shareId, held: !!vm.$refs.screen?.pendingSecret, text: document.body.innerText})
        window.fix = {coords: {latitude: 40.5, longitude: -111.9, accuracy: 5}}
        return true
    }, app)
    return page
}
const WORDS = {
    left: "The page was left before the customer was told: the share was stopped",
    none: "Your location is not available: your location was not shared"
}

feature("leaving the screen stops a share the customer was not told of, and leaves one they were told of", {
    when() {
        const page = sharing(false)
        const made = page.evaluate(() => now())
        const left = page.evaluate(async () => {
            vm.show = false
            await settle()
            // a position that comes after
            geo.found(fix)
            await settle()
            return now()
        })
        page.close()
        const other = sharing(false)
        const told = other.evaluate(async () => { now(); geo.found(fix); await settle(); return now() })
        const leftTold = other.evaluate(async () => { vm.show = false; await settle(); dispatchEvent(new PageTransitionEvent("pagehide")); return {...now(), unloads: unloads.length} })
        other.close()
        return {made, left, told, leftTold}
    },
    then({made, left, told, leftTold}) {
        made.calls == [["share", null]]
        made.shareId == "S1"
        made.held == true
        left.calls == [["stop", "S1"]]
        left.cleared == [7]
        told.calls == [["reportClientLocation", "S1"], ["sendLink", "S1"]]
        told.held == false
        leftTold.calls == []
        leftTold.cleared == [7]
        leftTold.unloads == 0
    }
})

feature("a page that unloads stops the untold share with a request that outlives it, and says so when it is shown again", {
    when() {
        const page = sharing(false)
        const out = page.evaluate(async () => {
            now()
            const event = (type, persisted) => dispatchEvent(new PageTransitionEvent(type, {persisted}))
            event("pagehide", true)
            event("pagehide", true)
            const sent = unloads.map(({url, options}) => ({url, method: options.method, keepalive: options.keepalive, token: options.headers["X-CSRF-Token"], body: options.body}))
            // drawn anew from the server it is a page of its own
            event("pageshow", false)
            await settle()
            const anew = now()
            event("pageshow", true)
            await settle()
            const back = now()
            geo.found(fix)
            await settle()
            return {sent, anew, back, after: now()}
        })
        page.close()
        return out
    },
    then({sent, anew, back, after}) {
        sent == [{url: "/apps/Maintenance/WorkOrders/ShareLocation/stop", method: "POST", keepalive: true, token: "TOKEN", body: "workEffortId=W1&shareId=S1"}]
        anew.calls == []
        anew.shareId == "S1"
        back.shareId == null
        back.cleared == [7]
        back.text.includes(WORDS.left)
        after.calls == []
    }
})

feature("no position for 30 seconds stops the share, and one that comes in that time sends the link", {
    when() {
        const run = comes => {
            const page = sharing(false)
            const out = page.evaluate(async comes => {
                now()
                geo.failed({code: 2})
                geo.failed({code: 2})
                const waiting = {...now(), waits: waits.length}
                if (comes) geo.found(fix)
                await settle()
                // the 30 seconds are over
                if (waits[0]) waits[0]()
                await settle()
                return {waiting, then: now()}
            }, comes)
            page.close()
            return out
        }
        return {none: run(false), one: run(true)}
    },
    then({none, one}) {
        none.waiting.waits == 1
        none.waiting.calls == []
        none.waiting.shareId == "S1"
        none.then.calls == [["stop", "S1"]]
        none.then.cleared == [7]
        none.then.shareId == null
        none.then.text.includes(WORDS.none)
        one.then.calls == [["reportClientLocation", "S1"], ["sendLink", "S1"]]
        one.then.shareId == "S1"
    }
})

feature("the app's answer that comes after the page was left stops the app's service, and nobody is told", {
    when() {
        const run = leave => {
            const page = sharing(true)
            const out = page.evaluate(async leave => {
                now()
                if (leave === "screen") { vm.show = false; await settle() }
                if (leave === "page") dispatchEvent(new PageTransitionEvent("pagehide", {persisted: true}))
                const left = now()
                started("started")
                await settle()
                return {left: left.calls, unloads: unloads.length, late: now()}
            }, leave)
            page.close()
            return out
        }
        return {screen: run("screen"), page: run("page"), stays: run("")}
    },
    then({screen, page, stays}) {
        screen.left == [["stop", "S1"]]
        screen.late.calls == [["app stop", "S1"]]
        page.unloads == 1
        page.late.calls == [["app stop", "S1"]]
        stays.late.calls == [["sendLink", "S1"]]
        stays.late.held == false
    }
})
