// The link checks the app specs share. A screen path that names its app (//Sales/..., which a sharedLinks value is) resolves
// only in a render from the webroot, as the browser's is, not in one with the app's root file as the root (Practices-App-Dev
// §5), so a check that such a link resolves renders with webPage. Written as a plain URL (url-type="plain") the same path
// renders as href="//Sales/...", which the browser opens at a host named Sales (PPL-UI-001): hostHrefs finds those in any render.

// A screen of an app as the shell fetches it, rendered from the webroot (apps/<app>/<path>), with a widget's render error counted
// among the errors
function webPage(app, path, parameters = {}, mode = "qvt") {
    const renderer = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml").renderMode(mode)
    if (mode === "qvt") renderer.withStaticData()
    const result = renderer.render("apps/" + app + "/" + path, Object.assign({lastStandalone: "true"}, parameters), null)
    const output = String(result.output || "")
    const failed = output.match(/(Error rendering|Exception in render)[^\n<]*/g) || []
    const errors = Array.from(result.errorMessages || []).concat(failed)
    ec.message.clearErrors()
    return {status: result.status, output, errors}
}

// the tag of a rendered link whose href's path ends with the screen path given (from the app root in a render from the app's
// root, or from /apps or /qapps), with its href's &amp; decoded; "" when there is none. An href that starts with // (a screen
// path written as a plain URL, PPL-UI-001) is not a link to the screen. With {subscreens: true} the path may be followed by
// the default subscreens the resolver appends (Customer360/ServiceOverview), so a caller opts in to deeper paths. With
// {query: "renderMode=html-print"} one of the href's parameters must be that text, which tells a print link from the screen's
// other links to the same screen.
const escaped = text => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const linkTo = (output, path, options = {}) =>
    (String(output)
        .replace(/&amp;/g, "&")
        .match(
            new RegExp(
                '<[^<>]*href="(?:/[^/"?][^"?]*)?/' +
                    escaped(path) +
                    (options.subscreens ? "(?:/[^/\"?]+)*" : "") +
                    (options.query ? '\\?(?=(?:[^"]*&)?' + escaped(options.query) + '(?:&|"))[^"]*' : '(?:\\?[^"]*)?') +
                    '"[^<>]*>'
            )
        ) || [""])[0]

// the hrefs of a render that start with //, which a browser reads as a host
const hostHrefs = output => String(output).match(/href="\/\/[^"]*"/g) || []

// What a page says after a post to a transition, as its form posts it: the texts of the errors, else of the messages
function told(path, parameters = {}) {
    const result = ec.screen
        .makeTest()
        .rootScreen("component://webroot/screen/webroot.xml")
        .header("Accept", "application/json")
        .render(path, parameters, "post")
    ec.message.clearAll()
    const errors = Array.from(result.errorMessages || [])
    return errors.length ? errors : Array.from(result.jsonObject?.messageInfos || []).map(info => info.message)
}

;({webPage, linkTo, hostHrefs, told})
