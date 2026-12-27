/* This software is in the public domain under CC0 1.0 Universal plus a Grant of Patent License. */
// For a walk in the live client: the page's dialogs and menus open and close at once from here on, so its actions wait for what they do
// and not for a transition of 300 ms, after which a dialog also takes the focus to its first field. A page loaded anew has them again:
// page.evaluate(files.read("test/client/pages/NoTransitions.js")) after each goto. Vue keeps a copy of a component's props once one is
// made, which the shell's menus are by then, so the default is set in the copy too.
(() => {
    const kept = moqui.webrootVue.$.appContext.propsCache
    for (const one of Object.values(Quasar)) {
        if (!one || !one.props || !one.props.transitionDuration) continue
        one.props.transitionDuration.default = 0
        const copy = kept.get(one)
        if (copy) copy[0].transitionDuration.default = 0
    }
    return true
})()
