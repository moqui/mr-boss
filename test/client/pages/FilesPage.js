/* This software is in the public domain under CC0 1.0 Universal plus a Grant of Patent License. */
// The real Files view mounted in a blank page that has the shell's scripts, with window.answers by transition name (else {}) and
// window.calls of what was asked: page.evaluate(files.read("test/client/pages/FilesPage.js")).
(async () => {
    const text = await (await fetch("/files/component/mr-boss/screen/Commons/Files.qvue")).text()
    const part = tag => text.slice(text.indexOf("<" + tag + ">") + tag.length + 2, text.lastIndexOf("</" + tag + ">"))
    const module = {}
    new Function("module", part("script"))(module)
    window.answers = {}
    window.calls = []
    moqui.request = async (url, options) => {
        const name = url.split("/").pop(), params = {...options?.params}
        calls.push({name, params})
        return {json: answers[name] ? await answers[name](params) : {}}
    }
    const app = Vue.createApp({
        data() { return {basePath: "/apps", linkBasePath: "/qapps", currentPathList: ["Commons", "Files"], currentParameters: {}} },
        methods: {addSubscreen() {}},
        template: '<files-screen ref="files"/>'
    })
    app.use(Quasar, {plugins: moqui.qvt.quasarPlugins(Quasar)})
    // where what loads later, as the code editor, is registered
    moqui.qvt.app = app
    Object.entries({...moqui.qvt.components, ...moqui.qvtComponents}).forEach(([name, component]) => app.component(name, component))
    app.component("files-screen", Object.assign(module.exports, {template: part("template")}))
    window.vm = moqui.webrootVue = app.mount("#app")
    return true
})()
