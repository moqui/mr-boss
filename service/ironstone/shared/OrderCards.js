// The order page's New card (Shared/OrderDetail/NewCard): its transitions, and the pages of the window where the card is typed. Who may
// add a card, for whom and at which gateway is Mantle's (SalesOrderCards.js), and what becomes of it (CardEntries.js).
//
// - The window's pages are whole documents of their own: no BOSS shell, menu, Assist or measuring script is beside the card. Each has
//   a Content-Security-Policy for what it does alone, and is kept nowhere.
// - A gateway with a page of its own has the window sent there; one with fields has its script here (OrderCardWindow.js), on a page
//   that is cut off from the page that opened it and may call this server's storeCard alone.
// hemp: mr-boss:outline/OrderRecord
const lib = ec.resource.script("component://mr-mantle/service/mantle/ledger/EntityLib.js")
const {attempt} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderDialogs.js")
const {appOf} = ec.resource.script("component://mr-boss/service/ironstone/shared/OrderPageApps.js")
const {textOrNull: text} = ec.resource.script("component://framework/service/org/moqui/ScriptLib.js")
const {addressOf, policyOrigin, WEB} = ec.resource.script("component://mr-mantle/service/mantle/other/WebAddress.js")
const L = message => ec.l10n.localize(message)
const S = "mantle.order.SalesOrderServices."
const C = "mantle.account.CardEntryServices."

const rootOf = url => String(url || "").replace(/\/+$/, "")
// The address the user has this server open at, and one of this screen's own.
const siteUrl = () => rootOf(ec.web.getWebappRootUrl(true, null))
function pathOf(name) {
    const {path} = sri.buildUrl(name)
    return "/" + (addressOf(path, WEB)?.tail ?? path).replace(/^\/+/, "")
}
// One of this screen's addresses for a page's policy: where the browser has this server open, which the conf may not name (a second name,
// a port), beside the conf's own for a proxy that gives this server another.
const own = name =>
    [policyOrigin(ec.web.requestUrl, WEB), siteUrl()]
        .filter((site, at, sites) => site && sites.indexOf(site) === at)
        .map(site => site + pathOf(name))
        .join(" ")
// The order at this server's https address, for an app or a page opened without https; empty when it has none.
function browserUrl(orderId) {
    const root = rootOf(ec.web.getWebappRootUrl("webroot", null, true, true))
    const page = pathOf("..").replace(/^\/apps\//, "/qapps/")
    return root.startsWith("https://") ? root + page + "?orderId=" + encodeURIComponent(orderId) : ""
}

const answers = {
    options(p) {
        const {out, message} = attempt(S + "get#SalesOrderCardOptions", {
            orderId: p.orderId,
            orderPartSeqId: text(p.orderPartSeqId),
            siteUrl: siteUrl()
        })
        // an order that is not the user's to change has no new card, and the dialog around this says why
        if (!out) return {reasonText: message}
        const {ready, gatewayName, reasonCode, reasonText, adminText, payerOptions} = out
        return {
            ready,
            gatewayName,
            reasonText,
            adminText,
            payerOptions,
            browserUrl: browserUrl(p.orderId),
            openInBrowser: reasonCode === "NOT_HTTPS"
        }
    },
    open: p =>
        attempt(S + "open#SalesOrderCardEntry", {
            orderId: p.orderId,
            orderPartSeqId: text(p.orderPartSeqId),
            partyId: text(p.partyId),
            keepCard: text(p.keepCard),
            siteUrl: siteUrl()
        }),
    status: p => attempt(C + "status#CardEntry", {paymentCardEntryId: p.paymentCardEntryId, windowState: text(p.windowState)}),
    store: p =>
        attempt(C + "store#CardEntry", {paymentCardEntryId: p.paymentCardEntryId, paymentToken: lib.json(p.paymentToken, {})})
}
// A transition's answer as JSON: what the service answered, or message, why not.
function answer(name, p) {
    const available = !!appOf(p.appRoot)
    const got = available ? answers[name](p) : {message: L("This is not available")}
    ec.web.sendJsonResponse(got.out || (got.code || !available ? {message: got.message} : got))
}

// ===== the window's pages =====
const html = value => WebUtilities.encodeHtml(String(value ?? ""))
const hidden = fields =>
    Object.entries(fields)
        .filter(([, value]) => value != null)
        .map(([name, value]) => `<input type="hidden" name="${html(name)}" value="${html(value)}">`)
        .join("")
// The system's own colors and fonts: the page has nothing of the theme, whose files would be let in with it.
const style = `:root{color-scheme:light dark;font:16px/1.5 system-ui,sans-serif}body{margin:0 auto;padding:16px;max-width:30rem}
h1{font-size:1.25rem;font-weight:600;margin:0 0 .5rem}button{font:inherit;padding:.5rem 1rem;margin:.25rem .5rem .25rem 0}
#card-fields{min-height:12rem}[hidden]{display:none!important}`
// Sends one page of the window. config is what OrderCardWindow.js reads of it; policy adds to a page that may do nothing but run that
// script, and opener is its Cross-Origin-Opener-Policy: unsafe-none has the page that opened it see the window close.
function send({title, body = "", config, policy = [], opener = "unsafe-none"}) {
    const nonce = ec.user.randomString(24)
    const {response} = ec.web
    const headers = {
        "Content-Security-Policy": ["default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'"]
            .concat(policy.map(part => part.replace("{nonce}", "'nonce-" + nonce + "'")))
            .join("; "),
        "Cross-Origin-Opener-Policy": opener,
        "Cache-Control": "no-store",
        "Referrer-Policy": "strict-origin"
    }
    for (const [name, value] of Object.entries(headers)) response.setHeader(name, value)
    const words = {
        saved: L("The card is saved. You can close this window."),
        saving: L("Saving the card"),
        unknown: L("The payment gateway has not answered yet. You can close this window: the card is added as soon as it does."),
        failed: L("The card was not saved. Try again."),
        blocked: L("The payment gateway's form could not be shown. Close this window and tell your administrator.")
    }
    const script = ec.resource.getLocationText("component://mr-boss/service/ironstone/shared/OrderCardWindow.js", false)
    const data = JSON.stringify(Object.assign({words}, config)).replace(/</g, "\\u003c")
    ec.web.sendTextResponse(
        `<!DOCTYPE html>
<html lang="${html(ec.user.locale.toLanguageTag?.() || "en")}"><head><meta charset="utf-8"><title>${html(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><style nonce="${nonce}">${style}</style></head>
<body><h1>${html(title)}</h1>${body}
<p id="card-said" role="status"></p><p><button type="button" id="card-close" hidden>${html(L("Close this window"))}</button></p>
<script type="application/json" id="card-config">${data}</script>
<script nonce="${nonce}">${script}</script></body></html>`,
        "text/html",
        null
    )
}
const styled = ["script-src {nonce}", "style-src {nonce}"]
const titleOf = out => L("New card") + ": " + out.cardOwnerName

// The gateway's own page, which the window is sent to with what the gateway asks for; the script presses the button.
function sendToGateway(entryId, out) {
    const url = String(out.pageUrl)
    // what may stand in the policy: a site of the gateway, over https
    const site = policyOrigin(url)
    if (!site) throw new Error("The card page of " + out.gatewayName + " has no https address")
    send({
        title: titleOf(out),
        body: `<form id="card-go" method="post" action="${html(url)}">${hidden(out.pageFields)}<button>${html(
            L("Go to") + " " + out.gatewayName
        )}</button></form>`,
        config: {entryId, page: "go"},
        policy: styled.concat("form-action " + site)
    })
}
const testCards = () => [
    ["visa", L("Visa ending") + " 1111"],
    ["mastercard", L("Mastercard ending") + " 4444"]
]
const testButtons = choices =>
    choices.map(([value, label]) => `<button name="choice" value="${html(value)}">${html(label)}</button>`).join("")
const testNote = () => `<p>${html(L("This is a test gateway: choose a card in place of typing one."))}</p>`
// The test gateway's own page.
function sendTestPage(entryId, p, out) {
    send({
        title: titleOf(out),
        body: `${testNote()}<form method="post" action="testCard">${hidden({
            paymentCardEntryId: entryId,
            moquiSessionToken: ec.web.sessionToken
        })}${testButtons(testCards())}</form>`,
        config: {entryId, page: "shown"},
        policy: styled.concat("form-action " + own("testCard"))
    })
}
// The gateway's fields, by its script (fieldsName of OrderCardWindow.js). The page is made anew for another try, with what the gateway
// gives for one.
function sendFields(entryId, out) {
    const sites = Array.from(out.hosts || []).map(host => policyOrigin(host))
    if (!sites.every(Boolean)) throw new Error("The card fields of " + out.gatewayName + " have no https address")
    const test = out.fieldsName === "test"
    const choices = testCards().concat([
        ["refused", L("A card that is refused")],
        ["expired", L("Time runs out")],
        ["lost", L("The answer is lost")]
    ])
    const again = hidden({paymentCardEntryId: entryId, moquiSessionToken: ec.web.sessionToken})
    send({
        title: titleOf(out),
        body: `${test ? testNote() : ""}<form id="card-form"><div id="card-fields">${test ? testButtons(choices) : ""}</div>
${test ? "" : `<button>${html(L("Save card"))}</button>`}</form>
<form id="card-again" method="post" action="cardWindow" hidden>${again}<button>${html(L("Try again"))}</button></form>`,
        config: {
            entryId,
            page: "fields",
            fieldsName: out.fieldsName,
            fieldValues: out.fieldValues,
            storeUrl: "storeCard",
            sessionToken: ec.web.sessionToken
        },
        policy: [
            ["script-src {nonce}", ...sites].join(" "),
            // the gateway's script writes styles of its own
            sites.length ? "style-src 'unsafe-inline'" : "style-src {nonce}",
            ["connect-src " + own("storeCard"), ...sites].join(" "),
            "form-action " + own("cardWindow"),
            ...(sites.length ? ["frame-src " + sites.join(" ")] : [])
        ],
        opener: "same-origin"
    })
}
const sendOver = (entryId, said, closes) =>
    send({title: L("New card"), config: {entryId, page: "back", said, closes}, policy: styled})

const pages = {
    window(p) {
        const entryId = String(p.paymentCardEntryId || "")
        const {out, message} = attempt(C + "page#CardEntry", {
            paymentCardEntryId: entryId,
            siteUrl: siteUrl(),
            returnUrl: siteUrl() + pathOf("cardBack") + "?paymentCardEntryId=" + encodeURIComponent(entryId)
        })
        if (!out) sendOver(entryId, message, false)
        else if (out.kind === "fields") sendFields(entryId, out)
        else if (out.fieldsName === "test") sendTestPage(entryId, p, out)
        else sendToGateway(entryId, out)
    },
    test(p) {
        const entryId = String(p.paymentCardEntryId || "")
        const {out, message} = attempt("mantle.account.PaymentTestServices.add#EnteredTestCard", {
            paymentCardEntryId: entryId,
            choice: p.choice
        })
        sendOver(entryId, out ? L("You can close this window.") : message, !!out)
    },
    // An address like this one can be made by any page, so only one with the value of the entry's own page says that the card is done.
    back(p) {
        const entryId = String(p.paymentCardEntryId || "")
        const {out, message} = attempt(C + "check#CardEntryReturn", {paymentCardEntryId: entryId, returnKey: text(p.returnKey)})
        if (out) sendOver(entryId, L("You can close this window."), true)
        else send({title: L("New card"), config: {entryId, page: "said", said: message}, policy: styled})
    }
}
// A transition's answer as a page of the window.
const page = (name, p) => pages[name](p)

;({answer, page})
