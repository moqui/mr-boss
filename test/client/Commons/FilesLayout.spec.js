// The real Files view fills its page even when space is reserved without resizing the browser.
// Run ./moq test-client mr-boss --offline --spec FilesLayout
spec({server: false, timeout: 15})

feature("Files follows the page bottom and the edge of the reserved area in the same window", {
    expect() {
        const page = browser.newPage({viewport: {width: 1080, height: 1920}})
        page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
            <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head><body>
            <header id="top" style="height:51px"></header>
            <main class="q-page m-layout-page q-pa-sm"><div id="app"></div></main></body></html>`)
        for (const src of ["/libs/vue/vue.global.prod.js", "/libs/quasar/quasar.umd.prod.js", "/js/MoquiLib.js", "/js/WebrootVue.qvt.js"]) page.addScript(src)
        page.evaluate(async () => {
            const text = await (await fetch("/files/component/mr-boss/screen/Commons/Files.qvue")).text()
            const part = tag => text.slice(text.indexOf("<" + tag + ">") + tag.length + 2, text.lastIndexOf("</" + tag + ">"))
            const module = {}
            new Function("module", part("script"))(module)
            moqui.request = async () => ({json: {}})
            const app = Vue.createApp({
                data() { return {basePath: "/apps", linkBasePath: "/qapps", currentPathList: ["Commons", "Files"], currentParameters: {}} },
                methods: {addSubscreen() {}},
                template: "<files-screen/>"
            })
            app.use(Quasar)
            Object.entries(moqui.qvt.components).forEach(([name, component]) => app.component(name, component))
            app.component("files-screen", Object.assign(module.exports, {template: part("template")}))
            app.mount("#app")
            return true
        })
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
