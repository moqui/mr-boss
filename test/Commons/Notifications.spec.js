// NotificationsPanel and the Notifications center (screen/Commons/Panel/Notifications.xml, screen/Commons/Notifications.xml;
// impl-drawers-commons.md M2 as changed Oct 19): john.doe's demo notifications (service/ironstone/commons/DemoServices.xml) in the
// Notifications inbox with the approval waiting, and in the automatic Updates inbox; the reason chips; opening a row marks it
// read and answers its record's screen; mark all read leaves the approval waiting; approve and refuse (with the reason the
// demo topic requires) go through the framework's services to the demo topic's, which note the decision on the record. An app's
// empty Approvals (Purchasing's) names the approval waiting in another app and links to the center.
// Run: ./moq test mr-boss --spec Notifications
const webroot = "component://webroot/screen/webroot.xml"
const commons = "component://mr-boss/screen/Commons.xml"
// the Updates toggle with its unread count
const updatesToggle = new RegExp("Updates \u00b7 [0-9]+")

function render(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render(`apps/Commons/${path}`, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    return { status: str.status, errors: str.errorMessages.join(" | "), output, broken: /Error rendering|Exception in render/.test(output) }
}
function post(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(commons).render(path, parameters || {}, "post")
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, text: String(str.output || "").substring(0, 300) }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const viewedOf = (id) => sys(() => ec.entity.find("moqui.security.user.NotificationMessageUser").condition({ notificationMessageId: id, userId: "EX_JOHN_DOE" }).one()).viewedDate
const notes = () => sys(() => ec.entity.find("mantle.request.RequestCommEvent").condition("requestId", "BOSS_DEMO_REQUEST").list())
    .map((row) => sys(() => ec.entity.find("mantle.party.communication.CommunicationEvent").condition("communicationEventId", row.communicationEventId).one()).body)

const knowledge = "ironstone.commons.KnowledgeServices."
const asJoe = (run) => { login("joe.developer"); try { return sys(run) } finally { login("john.doe") } }
// a page review of Joe's that waits on John while the lists are rendered, until the center is
let wikiPageReviewId
const reviewRow = () => sys(() => ec.entity.find("moqui.resource.wiki.WikiPageReview").condition({ wikiPageReviewId }).one())
/** The forms of a browser's page that post to a transition, with the text of what posts them. */
const formsTo = (output, transition) => (output.match(/<m-form [\s\S]*?<\/m-form>/g) || []).filter((form) => form.includes(`/${transition}"`))

spec({
    setupSpec() {
        login("john.doe")
        sys(() => call("ironstone.commons.DemoServices.load#CommonsDemo", {}))
        const wikiPageId = sys(() => ec.entity.find("moqui.resource.wiki.WikiPage").condition({ wikiSpaceId: "BOSSKB", pagePath: "Policies" }).one()).wikiPageId
        wikiPageReviewId = asJoe(() => call(knowledge + "request#Review", { wikiPageId, reviewerUserIds: "EX_JOHN_DOE" })).wikiPageReviewId
        // of the app the center below is asked for
        sys(() => call("update#moqui.security.user.NotificationMessage", { notificationMessageId: reviewRow().notificationMessageId, appName: "Commons" }))
    },
    cleanupSpec() {
        if (reviewRow().statusId === "WprRequested") asJoe(() => call(knowledge + "cancel#Review", { wikiPageReviewId }))
    },
})

feature("the Notifications tab lists the approval waiting, the unread and the earlier, without the Updates", {
    when() {
        // the unread mentions the chip counts: the demo's two, and in a full run any another component's spec has left
        // for john.doe on this database
        const unread = sys(() => call("org.moqui.ui.NotificationServices.get#UserNotifications", { viewed: "N", inboxEnumId: "NinNotifications", pageSize: 1 }))
        // Earlier is what was read in the last 7 days, whenever it was sent: a reminder sent three weeks ago and read an hour ago
        const weeksAgo = new Date(Date.now() - 21 * 86400000), hourAgo = new Date(Date.now() - 3600000)
        sys(() => {
            call("store#moqui.security.user.NotificationMessage", { notificationMessageId: "BOSS_TEST_NM_EARLIER", topic: "WorkEffortReminder",
                reasonEnumId: "NrReminder", appName: "Commons", titleText: "Reminder sent weeks ago, read today", sentDate: weeksAgo })
            call("store#moqui.security.user.NotificationMessageUser", { notificationMessageId: "BOSS_TEST_NM_EARLIER", userId: "EX_JOHN_DOE",
                sentDate: weeksAgo, viewedDate: hourAgo })
        })
        return Object.assign(render("Panel/Notifications"), { mentions: (unread.reasonCounts || {}).NrMention || 0 })
    },
    then({ status, errors, output, broken, mentions }) {
        output.indexOf("Earlier") >= 0 && output.indexOf("Earlier") < output.indexOf("Reminder sent weeks ago, read today")
        status == 200
        errors == ""
        !broken
        output.includes("Approvals waiting")
        output.includes("Approve the shared calendar subscription: USD 120.00 a year")
        output.indexOf("Approvals waiting") < output.indexOf("Unread")
        output.includes("Joe Developer mentioned you on Request BOSS_DEMO_REQUEST")
        output.includes("Reminder: Compare the calendar options for the team")
        // read yesterday: under Earlier
        output.indexOf("Earlier") >= 0 && output.indexOf("Earlier") < output.indexOf("Joe Developer invited you to Weekly team meeting")
        // the reason chips and the Updates count on the toggle
        mentions >= 2
        output.includes("Mention \u00b7 " + mentions)
        updatesToggle.test(output)
        // an update is not in the Notifications inbox
        !output.includes("added the meeting room calendar")
        output.includes("Notification settings")
        // the reminder's row offers its snooze (Easy-Wins C2-4)
        output.includes("sym_o_snooze")
        // a page review opens its page, which shows its change, in place of being approved here
        output.includes("Joe Developer asked you to review Policies")
        formsTo(output, "approve").length == 1
        formsTo(output, "openNotification").filter((form) => form.includes("See the change")).length == 1
    },
})

// the terminal's rows (the titles' tui twins, ACC-UI-040; DC-UI-042; the panel's lists, R:C2-3): in the tray's panel and in the center (an app's Approvals
// mounts it), a title is a post to openRead, which reads the row and opens its record; the center's is its rows' open link,
// which Enter posts (row-open-field), and the panel's (a link of its own there) reads the row as the center's does. A page review has
// See the change in place of Approve, in every client, as its page has it beside the change; Approve selected and a post refuse it
feature("in the terminal a notification's and an approval's title reads it and opens its record, in the panel and the center", {
    when() {
        // a node and what it holds: its children, and a list's rows' cells
        const walk = (node) => !node || typeof node !== "object" ? [] : [node].concat(...(Array.isArray(node) ? node
            : (node.c || []).concat(...(node.rows || []).map((row) => row.cells || []))).map(walk))
        const titles = (path, parameters) => {
            const str = ec.screen.makeTest().rootScreen(commons).renderMode("tui").render(path, Object.assign({ lastStandalone: "-2" }, parameters), null)
            const output = String(str.output || "")
            const nodes = walk(JSON.parse(output))
            const links = nodes.filter((node) => node.t === "link")
            const linkOf = (text) => links.find((node) => String(node.text || "").startsWith(text)) || {}
            ec.message.clearErrors()
            return {
                status: str.status, broken: /Error rendering|Exception in render/.test(output),
                mention: linkOf("Joe Developer mentioned you on Request BOSS_DEMO_REQUEST"),
                approval: linkOf("Approve the shared calendar subscription"),
                review: linkOf("Joe Developer asked you to review Policies"),
                posts: links.filter((node) => String(node.url || "").includes("openNotification")).length,
                // the panel's approvals and notifications are lists in the terminal (R:C2-3), a row's decisions and Mark read on it
                lists: nodes.filter((node) => node.t === "formList").map((node) => node.name),
                change: links.filter((node) => node.text === "See the change").map((node) => node.url),
                approve: links.filter((node) => node.text === "Approve" && String(node.url || "").includes("/approve")).length,
                markRead: links.filter((node) => node.text === "Mark read" && String(node.url || "").includes("/markRead")).length
            }
        }
        const mention = sys(() =>
            Array.from(ec.entity.find("moqui.security.user.NotificationMessageByUser").condition("userId", "EX_JOHN_DOE").list()).find(row =>
                String(row.titleText || "").startsWith("Joe Developer mentioned you on Request BOSS_DEMO_REQUEST")
            )
        )
        const id = mention.notificationMessageId
        sys(() => {
            const row = ec.entity.find("moqui.security.user.NotificationMessageUser").condition({notificationMessageId: id, userId: "EX_JOHN_DOE"}).one()
            row.viewedDate = null
            row.update()
        })
        const panel = titles("Panel/Notifications", {})
        const center = titles("Notifications", { appName: "Commons" })
        ec.message.clearAll()
        ec.screen.makeTest().rootScreen(commons).render("Notifications/approveSelected", { notificationMessageId: reviewRow().notificationMessageId }, "post")
        const told = Array.from(ec.message.messageInfos || []).map((info) => String(info.message))
        ec.message.clearAll()
        const one = post("Panel/Notifications/approve", { notificationMessageId: reviewRow().notificationMessageId })
        const statusId = reviewRow().statusId
        // the panel's title as the terminal posts it
        const opened = ec.screen.makeTest().rootScreen(webroot).render("apps/Commons/Panel/Notifications/openRead", {notificationMessageId: id}, "post")
        const location = String(opened.header("Location") || "")
        const errors = opened.errorMessages.join(" | ")
        ec.message.clearErrors()
        return { panel, center, told, one, statusId, location, errors, viewed: viewedOf(id) }
    },
    then({ panel, center, told, one, statusId, location, errors, viewed }) {
        panel.status == 200
        !panel.broken
        panel.mention.url.includes("/Panel/Notifications/openRead")
        panel.mention.method == "post"
        panel.approval.url.includes("/openRead")
        panel.approval.method == "post"
        panel.posts == 0
        panel.lists.includes("ApprovalTuiList")
        panel.lists.includes("NotificationTuiList")
        panel.approve == 1
        panel.review.url.includes("/Panel/Notifications/openRead")
        panel.change.length == 1 && panel.change[0].includes("/Panel/Notifications/openRead")
        center.change.length == 1 && center.change[0].includes("/Notifications/openRead")
        one.status == 400 && one.text.includes("Open the page to approve it")
        center.approve == 1
        center.review.url.includes("/Notifications/openRead")
        told == ["Not approved: Joe Developer asked you to review Policies. Open the page to approve it: its change is shown there"]
        statusId == "WprRequested"
        panel.markRead > 0
        center.status == 200
        !center.broken
        center.mention.url.includes("/Notifications/openRead")
        center.mention.method == "post"
        center.mention.open == true
        center.approval.url.includes("/openRead")
        center.approval.open == true
        center.posts == 0
        errors == ""
        location.includes("/apps/Commons/Requests/RequestDetail?requestId=BOSS_DEMO_REQUEST")
        viewed != null
    },
})

// Standard's center (DC-UI-042): the title posts openRead, as the browser's title posts openNotification, which reads the row
// and opens its record under /apps
feature("in Standard a notification's title opens its record and reads it", {
    when() {
        const mention = sys(() =>
            Array.from(ec.entity.find("moqui.security.user.NotificationMessageByUser").condition("userId", "EX_JOHN_DOE").list()).find(row =>
                String(row.titleText || "").startsWith("Joe Developer mentioned you on Request BOSS_DEMO_REQUEST")
            )
        )
        const id = mention.notificationMessageId
        sys(() => {
            const row = ec.entity.find("moqui.security.user.NotificationMessageUser").condition({notificationMessageId: id, userId: "EX_JOHN_DOE"}).one()
            row.viewedDate = null
            row.update()
        })
        const page = ec.screen.makeTest().rootScreen(commons).renderMode("html").render("Notifications", {appName: "Commons", lastStandalone: "-2"}, null)
        const output = String(page.output || "")
        ec.message.clearErrors()
        const opened = ec.screen.makeTest().rootScreen(webroot).render("apps/Commons/Notifications/openRead", {notificationMessageId: id}, "post")
        const location = String(opened.header("Location") || "")
        const errors = opened.errorMessages.join(" | ")
        ec.message.clearErrors()
        return {id, output, location, errors, viewed: viewedOf(id)}
    },
    then({id, output, location, errors, viewed}) {
        !/Error rendering|Exception in render/.test(output)
        (output.match(/<form[^>]*Notifications\/approve"/g) || []).length == 1
        output.includes("See the change")
        output.includes("/Notifications/openRead")
        output.includes('name="notificationMessageId" value="' + id + '"')
        errors == ""
        location.includes("/apps/Commons/Requests/RequestDetail?requestId=BOSS_DEMO_REQUEST")
        !location.includes("/qapps/")
        viewed != null
    }
})

// with the Commons app chip: in a run of every component the Mantle specs before this one leave many newer record updates
feature("the Updates toggle lists the automatic inbox, with no approvals", {
    when() { return render("Panel/Notifications", { inboxEnumId: "NinUpdates", appName: "Commons" }) },
    then({ status, errors, output }) {
        status == 200
        errors == ""
        output.includes("Joe Developer on Request BOSS_DEMO_REQUEST: added the meeting room calendar to the list")
        output.includes("Bob Developer accepted Weekly team meeting")
        !output.includes("Approvals waiting")
        !output.includes("Joe Developer mentioned you on Request")
    },
})

feature("a reason chip narrows the tab to its reason", {
    when() { return render("Panel/Notifications", { reasonEnumId: "NrReminder" }) },
    then({ status, output }) {
        status == 200
        output.includes("Reminder: Compare the calendar options for the team")
        !output.includes("Joe Developer mentioned you on Request")
    },
})

// with the Commons app chip, as the Updates toggle: the Mantle specs before this one leave newer notices past the first page
feature("the center lists both inboxes in its rail, the approvals first, their topic in the user's language, and renders the Updates inbox", {
    when() {
        const words = { original: "Purchase Approval (demo)", locale: "xx" }, before = ec.user.locale
        sys(() => ec.entity.makeValue("moqui.basic.LocalizedMessage").setAll({ ...words, localized: "xx approval" }).createOrUpdate())
        let notifications
        try {
            ec.user.setLocale("xx")
            notifications = render("Notifications", { appName: "Commons" })
        } finally {
            ec.user.setLocale(before)
            sys(() => ec.entity.find("moqui.basic.LocalizedMessage").condition(words).deleteAll())
        }
        asJoe(() => call(knowledge + "cancel#Review", { wikiPageReviewId }))
        return { notifications, updates: render("Notifications", { inboxEnumId: "NinUpdates", appName: "Commons" }) }
    },
    then({ notifications, updates }) {
        notifications.output.includes("xx approval")
        notifications.status == 200
        notifications.errors == ""
        !notifications.broken
        notifications.output.includes("Inboxes")
        notifications.output.includes("Approve the shared calendar subscription")
        notifications.output.indexOf("Approvals waiting") < notifications.output.indexOf("Joe Developer mentioned you on Request")
        notifications.output.includes("Unread by reason")
        // the page review has its page's link in place of Approve
        (notifications.output.match(/<m-form [^>]*Notifications\/approve"/g) || []).length == 1
        (notifications.output.match(/See the change/g) || []).length == 1
        updates.status == 200
        updates.errors == ""
        updates.output.includes("added the meeting room calendar")
        !updates.output.includes("Approvals waiting")
    },
})

// an app's Approvals (the center mounted with the app's topics) with none of its own while the demo approval waits in Commons says
// so and links to all approvals (TUI review 2026-11-16: it said only "Nothing waiting on you")
feature("an app's empty Approvals says an approval waits in other apps and links to the Notifications center", {
    when() {
        const str = ec.screen.makeTest().rootScreen(webroot).renderMode("qvt").withStaticData().render("apps/Purchasing/Approvals", { lastStandalone: "true" }, null)
        const output = String(str.output || "")
        ec.message.clearErrors()
        return { status: str.status, errors: str.errorMessages.join(" | "), output }
    },
    then({ status, errors, output }) {
        status == 200
        errors == ""
        /Nothing waiting on you here; (one approval waits|[0-9]+ approvals wait) in other apps\./.test(output)
        // the two boxes say what each holds there: the requests decided here, and every other notification of the app's kinds
        output.includes("Approve here") && output.includes("Other notifications of these kinds")
        !output.includes("Approvals waiting")
        output.includes('<m-link href="/apps/Commons/Notifications')
        output.includes("Open all approvals")
    },
})

feature("opening a notification marks it read and answers its record's screen; an approval opened still waits", {
    when() {
        const opened = post("Panel/Notifications/openNotification", { notificationMessageId: "BOSS_DEMO_NM_MENTION" })
        const looked = post("Panel/Notifications/openNotification", { notificationMessageId: "BOSS_DEMO_NM_APPROVAL" })
        return { opened, viewed: viewedOf("BOSS_DEMO_NM_MENTION"), looked, waiting: viewedOf("BOSS_DEMO_NM_APPROVAL") }
    },
    then({ opened, viewed, looked, waiting }) {
        opened.errors == ""
        opened.json.screenUrl == "/qapps/Commons/Requests/RequestDetail?requestId=BOSS_DEMO_REQUEST"
        viewed != null
        looked.errors == "" && !!looked.json.screenUrl
        waiting == null
    },
})

feature("another user's notification is not listed, opened or approved", {
    allowMessageErrors: true,
    when() {
        sys(() => {
            call("store#moqui.security.user.NotificationMessage", { notificationMessageId: "BOSS_TEST_NM_OTHER", topic: "BossDemoApproval",
                reasonEnumId: "NrApproval", titleText: "Approve Joe's own purchase", sentDate: ec.user.nowTimestamp,
                recordEntityName: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST", messageJson: '{"summary": "Joe only"}' })
            call("store#moqui.security.user.NotificationMessageUser", { notificationMessageId: "BOSS_TEST_NM_OTHER", userId: "ORG_ZIZI_JD",
                sentDate: ec.user.nowTimestamp })
        })
        return { opened: post("Panel/Notifications/openNotification", { notificationMessageId: "BOSS_TEST_NM_OTHER" }),
            approved: post("Panel/Notifications/approve", { notificationMessageId: "BOSS_TEST_NM_OTHER" }),
            panel: render("Panel/Notifications"), center: render("Notifications"),
            viewed: sys(() => ec.entity.find("moqui.security.user.NotificationMessageUser").condition({ notificationMessageId: "BOSS_TEST_NM_OTHER", userId: "ORG_ZIZI_JD" }).one()).viewedDate }
    },
    then({ opened, approved, panel, center, viewed }) {
        opened.status == 400
        opened.text.includes("not found")
        approved.status == 400
        approved.text.includes("not addressed to you")
        !panel.output.includes("Approve Joe's own purchase")
        !center.output.includes("Approve Joe's own purchase")
        viewed == null
    },
})

feature("Mark all read of the Notifications inbox leaves the approval waiting and the Updates unread", {
    when() {
        const marked = post("Panel/Notifications/markAllRead", { inboxEnumId: "NinNotifications" })
        return { marked, reminder: viewedOf("BOSS_DEMO_NM_REMINDER"), approval: viewedOf("BOSS_DEMO_NM_APPROVAL"), update: viewedOf("BOSS_DEMO_NM_FOLLOW") }
    },
    then({ marked, reminder, approval, update }) {
        marked.errors == ""
        marked.json.viewedCount >= 1
        reminder != null
        approval == null
        update == null
    },
})

feature("Refuse without a reason is refused, as the demo topic requires one", {
    allowMessageErrors: true,
    when() { return { refused: post("Panel/Notifications/refuse", { notificationMessageId: "BOSS_DEMO_NM_APPROVAL" }), approval: viewedOf("BOSS_DEMO_NM_APPROVAL") } },
    then({ refused, approval }) {
        refused.status == 400
        refused.text.includes("reason")
        approval == null
    },
})

feature("Approve in the tab calls the demo topic's approve service, which notes it on the request", {
    when() {
        const approved = post("Panel/Notifications/approve", { notificationMessageId: "BOSS_DEMO_NM_APPROVAL" })
        return { approved, approval: viewedOf("BOSS_DEMO_NM_APPROVAL"), notes: notes(), panel: render("Panel/Notifications", { appName: "Commons" }) }
    },
    then({ approved, approval, notes, panel }) {
        approved.errors == ""
        approved.json.messageInfos[0].message == "Approved"
        approval != null
        notes.some((body) => body == "Approved: Shared calendar subscription for the team")
        !panel.output.includes("Approvals waiting")
    },
})

feature("a topic whose approval asks for a recent sign-in: Approve selected asks once before it approves any, then names each one refused with why; the pages ask in a browser and in the terminal", {
    when() {
        const ids = ["BOSS_TEST_NM_ASK_A", "BOSS_TEST_NM_ASK_B"], topic = "BossDemoApproval", gone = "BOSS_TEST_NM_ASK_GONE"
        const asks = (value) => sys(() => call("update#moqui.security.user.NotificationTopic", { topic, approveRecentAuth: value }))
        const page = (mode) => {
            const out = ec.screen.makeTest().rootScreen(commons).renderMode(mode).render("Notifications", { appName: "Commons", lastStandalone: "-2" }, null)
            ec.message.clearErrors()
            return String(out.output || "")
        }
        const panel = () => {
            const out = ec.screen.makeTest().rootScreen(commons).renderMode("tui").render("Panel/Notifications", {}, null)
            ec.message.clearErrors()
            return String(out.output || "")
        }
        sys(() => {
            for (const notificationMessageId of ids) {
                call("store#moqui.security.user.NotificationMessage", { notificationMessageId, topic, reasonEnumId: "NrApproval", appName: "Commons",
                    titleText: "Asked " + notificationMessageId.slice(-1), sentDate: ec.user.nowTimestamp, recordEntityName: "mantle.request.Request",
                    recordId: "BOSS_DEMO_REQUEST", messageJson: JSON.stringify({ summary: "Asked", amount: 1 }) })
                call("store#moqui.security.user.NotificationMessageUser", { notificationMessageId, userId: "EX_JOHN_DOE", sentDate: ec.user.nowTimestamp,
                    viewedDate: null })
            }
        })
        const waiting = () => ids.filter((id) => viewedOf(id) == null).length
        const approve = () => {
            const out = ec.screen.makeTest().rootScreen(commons).render("Notifications/approveSelected", { notificationMessageId: ids.concat(gone).join(",") }, "post")
            const told = Array.from(ec.message.messageInfos || []).map((info) => String(info.message))
            const errors = out.errorMessages.join(" | ")
            ec.message.clearAll()
            return { errors, told, header: out.header("X-Moqui-Reauth"), waiting: waiting() }
        }
        try {
            asks("Y")
            signedInAgo(6)
            const refused = approve(), browser = page("qvt"), standard = page("html"), terminal = page("tui"), tray = panel()
            login("john.doe")
            const taken = approve()
            return { refused, browser, standard, terminal, tray, taken }
        } finally {
            login("john.doe")
            asks(null)
        }
    },
    then({ refused, browser, standard, terminal, tray, taken }) {
        refused.errors.includes("Confirm it is you") && refused.waiting == 2 && refused.header == "required"
        // Standard has no selection; there and in the browser each row's Approve asks too
        /<m-form name="ApproveSelectedForm"[^>]* recent-auth/.test(browser) && /<m-form action="\/Notifications\/approve"[^>]* recent-auth/.test(browser)
        /<form[^>]*Notifications\/approve"[^>]* data-recent-auth/.test(standard)
        terminal.includes("needs a sign-in of the last five minutes") && tray.includes("needs a sign-in of the last five minutes")
        taken.errors == "" && taken.waiting == 0
        taken.told.includes("2 approved")
        taken.told.some((text) => text.startsWith("Not approved: BOSS_TEST_NM_ASK_GONE. ") && text.includes("not addressed to you"))
    },
})

feature("Refuse with a reason in the center notes the decision and its reason", {
    when() {
        // a second approval, from the demo again
        sys(() => call("ironstone.commons.DemoServices.load#CommonsDemo", {}))
        const refused = post("Notifications/refuse", { notificationMessageId: "BOSS_DEMO_NM_APPROVAL", reason: "Not this year" })
        return { refused, notes: notes() }
    },
    then({ refused, notes }) {
        refused.errors == ""
        notes.some((body) => body == "Refused: Shared calendar subscription for the team (Not this year)")
    },
})

// Big-Reviews1 6.2 (Joins D-9, A2-04, A2-03): a private topic is listed in Settings › Notifications only when an app root declares
// it, so each topic an approval kind or a BOSS service sends is declared under its app; the topics that ask for a decision, and
// those of work overdue or due soon, are in the daily digest by default (Q17); and the topics that had no email form have one.
// Read from the app roots' files and the seeded topics: no render.
const apps = [
    "Accounting",
    "Admin",
    "Commerce",
    "Commons",
    "Comms",
    "CustomerService",
    "Insights",
    "Maintenance",
    "Manufacturing",
    "Marketing",
    "People",
    "Products",
    "Projects",
    "Purchasing",
    "Sales",
    "Warehouse"
]
// the topics this pass declared, each under the app that sends it
const declaredUnder = {
    Accounting: ["BillApproval", "InvoiceApproval", "BillHoldRelease", "BudgetOverride", "BudgetRevisionApproval", "BudgetRevisionEnded", "PaymentApproval", "PaymentRunApproval", "PaymentValidation", "PaymentValidationRefused", "PeriodClose"],
    Purchasing: ["PurchaseOrderApproval", "PurchaseRequestApproval", "PurchaseAwardApproval", "PurchaseSupplierApproval", "PurchaseApprovalRefused"],
    Projects: ["MilestoneApproval", "MilestoneDecision"],
    Marketing: ["MarketingPageReview", "MarketingPageReviewEnded"],
    Sales: ["OrderHighPriority", "SalesQuoteDecision"],
    People: ["PeoplePayrollConfigApproval", "PeopleKioskBadgeDisabled", "PeopleKioskRefusals", "PeopleTermEnding"],
    Commons: ["PeopleMyKioskBadgeDisabled", "DuplicateScan", "VaultMember", "ReportAlert", "LocationShared", "LocationSharedXmpp", "LocationAudienceJoined", "LocationOngoingReminder"],
    Comms: ["ChatReminder", "ChatRoomInvite", "ChatJoinRequest", "ChatJoinDecision", "ChatScheduleFailed", "ChatTextMember", "EmailMailboxFull"],
    Admin: ["IdentityOperatorRequest", "PeopleKioskRefusals"],
    Products: ["CatalogImportResult"],
    Insights: ["InsightsBusinessAlert"],
    CustomerService: ["WarrantyExceptionApproval"]
}
// the private topics that no app here declares: no user is offered to turn them off, but for a household's and Media's, which HOME declares
const undeclared = {
    "sign-in, the account's details and recovery": ["AccountSignIn", "AccountSecurity", "FactorRecovery", "VaultRecovery"],
    "administration of the instance": ["DatabaseJob", "DatabaseLoadWrap", "EdgeContentRefused", "EdgeMemberTakeover", "EdgePairingPaused", "EntityExportIncomplete", "ExportEntityDataSnapshot", "GeoDataImport", "GeoDataRefresh", "ImportEntityDataSnapshot", "InstanceLinkAddress", "InstanceRotationFailed", "InstanceRotationWaiting", "InstanceUnsealApproval", "InstanceUnsealRefused", "KeyRotation", "MapOverlayTiles", "MapPackageBuild", "MeshAdminFailures", "MeshAdminUnlock", "OvertureImport", "ServiceJobError", "WebServletError"],
    "a household's, of mr-home's Household": ["HouseholdJoined", "HouseholdAccessChanged", "HouseholdInvitation"],
    "a household's, of mr-home's Media, Today and Home Lab": ["MediaSourceProblem", "MediaFolderStopped", "MediaLibraryManager", "MediaShared", "MediaOfferStopped"],
    "a household's, of mr-home's Today": ["WorkHelpAsked", "WorkHelpAnswered"],
    "a household's, of mr-home's Home & Auto": ["HouseholdProblemReported", "HouseholdRepairGiven", "HouseholdCareDue"],
    "never sent, and the demo's": ["ProcessTimePeriodPay", "BossDemoApproval"]
}
// in the digest by default besides the approval kinds' topics: the other decisions, and work overdue or due soon
const digestTopics = [
    "AllocationRequest",
    "MilestoneApproval",
    "PaymentValidation",
    "TimesheetApproval",
    "WorkProcessApproval",
    "BillApproval",
    "InvoiceApproval",
    "BillHoldRelease",
    "PaymentRunApproval",
    "BudgetOverride",
    "BudgetRevisionApproval",
    "BomRelease",
    "RoutingRelease",
    "CreditHoldRelease",
    "MaintenanceDue",
    "PurchaseLateReceipt",
    "WarehouseCountsDue",
    "TimesheetMissing",
    "QualificationExpiring",
    "ProductPriceExpiring",
    "SupportCaseSlaWarning",
    "SupportCaseSlaBreach",
    "SubscriptionChargedAfterCancel"
]
// given an email form by this pass (NewMail and the never-sent ProcessTimePeriodPay are left without)
const emailTopics = [
    "BillApproval",
    "InvoiceApproval",
    "BillHoldRelease",
    "BomRelease",
    "BudgetOverride",
    "BudgetRevisionApproval",
    "CreditHoldRelease",
    "DuplicateScan",
    "IdentityOperatorRequest",
    "PaymentApproval",
    "PaymentFoundLate",
    "PaymentRunApproval",
    "PaymentValidation",
    "PeriodClose",
    "ProductionAmendment",
    "ProductionCostReview",
    "ProductionLossApproval",
    "ProductionOverproduction",
    "ProductionQualityBlock",
    "ProductionRelease",
    "ProductionScheduleChange",
    "ProductionScheduleOverride",
    "ProductionShortage",
    "ProductionStagedRelease",
    "ProductionSubstitution",
    "PurchaseLateReceipt",
    "PurchaseMatchException",
    "PurchaseSupplierResponse",
    "QualityInspectionDecision",
    "RecurringInvoiceFailed",
    "RoutingRelease",
    "SubscriptionChargedAfterCancel",
    "WarehouseCountsDue",
    "WarehouseReceiptException",
    "WarehouseShortPick",
    "CatalogImportResult",
    "ProductPriceChanged",
    "ProductPriceExpiring",
    "InsightsBusinessAlert"
]

feature("the topics the apps send are declared under them, with the digest by default for decisions and work due", {
    when() {
        const declared = {}
        for (const app of apps) {
            const text = String(ec.resource.getLocationText(`component://mr-boss/screen/${app}.xml`, false)).replace(
                /<!--[\s\S]*?-->/g,
                ""
            )
            declared[app] = Array.from(text.matchAll(/<notification-topic\s+topic="([^"]+)"/g)).map(match => match[1])
        }
        const all = new Set(Object.values(declared).flat())
        const topics = new Map(
            sys(() => Array.from(ec.entity.find("moqui.security.user.NotificationTopic").list())).map(row => [row.topic, row])
        )
        const kindTopics = Array.from(
            new Set(
                sys(() => Array.from(ec.entity.find("mantle.approval.ApprovalKind").list()))
                    .map(row => row.topic)
                    .filter(topic => topic)
            )
        )
        return {
            unknown: Array.from(all).filter(topic => !topics.has(topic)),
            kindsUndeclared: kindTopics.filter(topic => !all.has(topic)),
            misplaced: Object.entries(declaredUnder).flatMap(([app, list]) =>
                list.filter(topic => !declared[app].includes(topic)).map(topic => `${app}:${topic}`)
            ),
            noDigest: kindTopics.concat(digestTopics).filter(topic => topics.get(topic)?.digestDefault !== "Y"),
            kindCount: kindTopics.length,
            noEmail: emailTopics.filter(topic => !topics.get(topic)?.emailTemplateId),
            privateUndeclared: Array.from(topics.values())
                .filter(row => row.isPrivate === "Y" && !all.has(row.topic) && !Object.values(undeclared).flat().includes(row.topic))
                .map(row => row.topic),
            keptOutDeclared: Object.values(undeclared).flat().filter(topic => all.has(topic))
        }
    },
    then({unknown, kindsUndeclared, misplaced, noDigest, kindCount, noEmail, privateUndeclared, keptOutDeclared}) {
        unknown == []
        kindsUndeclared == []
        misplaced == []
        kindCount >= 25
        noDigest == []
        noEmail == []
        privateUndeclared == []
        keptOutDeclared == []
    }
})

feature("a reminder snoozes from the panel, only the user's own", {
    allowMessageErrors: true,
    when() {
        const partyId = sys(() => ec.entity.find("moqui.security.UserAccount").condition("userId", "EX_JOHN_DOE").one()).partyId
        const notice = (id, userId) => {
            call("store#moqui.security.user.NotificationMessage", {
                notificationMessageId: id,
                topic: "WorkEffortReminder",
                reasonEnumId: "NrReminder",
                appName: "Commons",
                titleText: "Reminder: snooze check",
                sentDate: ec.user.nowTimestamp,
                recordEntityName: "mantle.work.effort.WorkEffort",
                recordId: "BOSS_DEMO_TODAY_DUE",
                messageJson: '{"workEffortId": "BOSS_DEMO_TODAY_DUE", "reminderSeqId": "BT1"}'
            })
            call("store#moqui.security.user.NotificationMessageUser", {
                notificationMessageId: id,
                userId: userId,
                sentDate: ec.user.nowTimestamp
            })
        }
        sys(() => {
            call("store#mantle.work.effort.WorkEffortReminder", {
                workEffortId: "BOSS_DEMO_TODAY_DUE",
                partyId: partyId,
                reminderSeqId: "BT1",
                offsetMinutes: 0,
                methodEnumId: "WermNotification",
                sentDate: ec.user.nowTimestamp,
                snoozedThruDate: null
            })
            notice("BOSS_TEST_NM_SNOOZE", "EX_JOHN_DOE")
            notice("BOSS_TEST_NM_SNOOZE_OTHER", "ORG_ZIZI_JD")
        })
        const other = post("Panel/Notifications/snooze", {notificationMessageId: "BOSS_TEST_NM_SNOOZE_OTHER", snoozeMinutes: 60})
        const afterOther = sys(() =>
            ec.entity
                .find("mantle.work.effort.WorkEffortReminder")
                .condition({workEffortId: "BOSS_DEMO_TODAY_DUE", partyId, reminderSeqId: "BT1"})
                .one()
        ).snoozedThruDate
        const before = Date.now()
        const own = post("Panel/Notifications/snooze", {notificationMessageId: "BOSS_TEST_NM_SNOOZE", snoozeMinutes: 60})
        const thru = sys(() =>
            ec.entity
                .find("mantle.work.effort.WorkEffortReminder")
                .condition({workEffortId: "BOSS_DEMO_TODAY_DUE", partyId, reminderSeqId: "BT1"})
                .one()
        ).snoozedThruDate
        const thruMs = thru == null ? 0 : /^-?\d+$/.test(String(thru)) ? Number(String(thru)) : Date.parse(String(thru))
        return {other, afterOther, own, minutes: Math.round((thruMs - before) / 60000), viewed: viewedOf("BOSS_TEST_NM_SNOOZE")}
    },
    then({other, afterOther, own, minutes, viewed}) {
        other.status == 400
        other.text.includes("not found")
        afterOther == null
        own.errors == ""
        own.json.messageInfos[0].message.startsWith("Snoozed until")
        minutes == 60
        viewed != null
    }
})
