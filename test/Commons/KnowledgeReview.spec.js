// Knowledge review (screen/Commons/Knowledge.xml and its subscreen Review, service/ironstone/commons/KnowledgeServices.xml over
// org.moqui.resource.WikiServices request, decide, cancel and find#WikiPageReviews; impl-drawers-commons.md M9, R23; design §10
// Review): a version asked for review from the page, approved only on the page beside its change (which publishes it), sent back for
// changes with the reason there, from the tray's Notifications tab or from the Review list, cancelled by the one who asked; the requester told
// on WikiPageReviewDecision with a link that opens the page on its review. On the knowledge demo (data/demo/20FilesKnowledgeAndMail.xml):
// joe.developer edits the Team handbook, bob.developer reads it, john.doe administers it. Every review this spec asks of
// john.doe is decided here, so his tray keeps the M2 demo's one approval for the specs after this one.
// Run: ./moq test mr-boss --spec KnowledgeReview
const commons = "component://mr-boss/screen/Commons.xml"
const NOTIFY = "org.moqui.ui.NotificationServices"

function call_(path, parameters, method) {
    const str = ec.screen.makeTest().rootScreen(commons).render(path, parameters || {}, method || null)
    let json = null
    try { json = JSON.parse(str.output) } catch (err) { json = null }
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), json: json || {}, output: String(str.output || "") }
}
const get = (name, parameters) => call_(`Knowledge/${name}`, parameters, null)
const post = (name, parameters) => call_(`Knowledge/${name}`, parameters, "post")
const render = (path, parameters) => {
    const str = ec.screen.makeTest().rootScreen(commons).renderMode("qvt").withStaticData().render(path, Object.assign({ lastStandalone: "-2" }, parameters || {}), null)
    ec.message.clearErrors()
    return { status: str.status, errors: str.errorMessages.join(" | "), output: String(str.output || "") }
}
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}
const pageId = (space, path) => sys(() => ec.entity.find("moqui.resource.wiki.WikiPage").condition("wikiSpaceId", space).condition("pagePath", path || null).one())?.wikiPageId
const pageRow = (id) => sys(() => ec.entity.find("moqui.resource.wiki.WikiPage").condition("wikiPageId", id).one())
const review = (id) => sys(() => ec.entity.find("moqui.resource.wiki.WikiPageReview").condition("wikiPageReviewId", id).one())
const approvals = () => Array.from(sys(() => call(`${NOTIFY}.get#UserNotifications`, { approvals: true })).notificationList || [])
const approvalFor = (reviewId) => approvals().find((row) => row.recordId === reviewId)
const decisions = () => Array.from(sys(() => call(`${NOTIFY}.get#UserNotifications`, { topic: "WikiPageReviewDecision" })).notificationList || [])
const save = (id, text, note) => post("savePage", { wikiPageId: id, pageText: text, versionNote: note || "" })
const today = () => ec.l10n.format(ec.user.nowTimestamp, "yyyy-MM-dd")
const made = {}

spec({
    setupSpec() { login("john.doe") },
    cleanup() { login("john.doe") },
})

feature("the demo's review waits on john.doe in To do and on the page, and opens on its compare from the published version", {
    when() {
        const toDo = get("page", { wikiSpaceId: "BOSSKB", pagePath: "Release process" }).json.page.reviews
        const found = sys(() => call("ironstone.commons.KnowledgeServices.find#Reviews", { filter: "toDo" })).reviewList
        const demo = found.find((row) => row.wikiPageReviewId === "BOSS_DEMO_WPR_RELEASE")
        const diff = get("diff", { wikiPageId: demo.wikiPageId, fromVersionName: demo.baseVersionName, toVersionName: demo.versionName })
        return { toDo, demo, diff, list: render("Knowledge/Review") }
    },
    then({ toDo, demo, diff, list }) {
        toDo.map((row) => row.wikiPageReviewId) == ["BOSS_DEMO_WPR_RELEASE"]
        demo.canDecide
        demo.baseVersionName == "02"
        demo.versionName == "03"
        demo.requestedByName == "Joe Developer"
        demo.dueText.length > 0
        diff.json.fromShort == "02"
        diff.json.toShort == "03"
        diff.json.stats.insertions >= 2
        diff.json.html.includes("Watch the error log")
        list.status == 200
        list.output.includes("Release process")
        list.output.includes("To do")
        // the list approves nothing: it opens the page on the review's change
        list.output.includes("See the change")
        list.output.includes("Knowledge/Review/requestChanges")
        !list.output.includes("Approve") && !list.output.includes("decideReview")
    },
})

feature("joe.developer asks bob.developer to review a version; Bob cannot approve it unseen, and beside its change does, which publishes it; Joe is told with a link to the page's review", {
    when() {
        made.travel = pageId("BOSSKB", "Policies/Travel")
        const before = pageRow(made.travel).publishedVersionName
        const requested = as("joe.developer", () => {
            save(made.travel, "# Travel\n\nTake the train when it is under four hours. Book flights a month ahead.\n", "Book flights ahead")
            return post("requestReview", { wikiPageId: made.travel, reviewerUserIds: "ORG_ZIZI_BD", dueDate: today(), note: "Check the booking rule" })
        })
        made.travelReview = requested.json.wikiPageReviewId
        const bob = as("bob.developer", () => {
            const toDo = sys(() => call("ironstone.commons.KnowledgeServices.find#Reviews", { filter: "toDo" })).reviewList
            const tray = approvalFor(made.travelReview)
            const unseen = [call_("Panel/Notifications/approve", { notificationMessageId: tray.notificationMessageId }, "post"),
                post("decideReview", { wikiPageReviewId: made.travelReview, decision: "approve" })].map((out) => out.errors)
            const waiting = { status: review(made.travelReview).statusId, published: pageRow(made.travel).publishedVersionName, tray: approvalFor(made.travelReview) != null }
            const { comparedVersionName } = get("diff", { wikiPageId: made.travel, wikiPageReviewId: made.travelReview }).json
            const approved = post("decideReview", { wikiPageReviewId: made.travelReview, decision: "approve", comparedVersionName })
            return { toDo, tray, unseen, waiting, approved, after: approvalFor(made.travelReview) }
        })
        const joe = as("joe.developer", () => {
            const told = decisions().find((row) => row.recordId === made.travelReview)
            const rows = sys(() => call("ironstone.commons.CommonsServices.decorate#Notifications", { notificationList: [told] })).rows
            return { told, row: rows[0] }
        })
        return { requested, bob, joe, review: review(made.travelReview), page: pageRow(made.travel), before }
    },
    then({ requested, bob, joe, review, page, before }) {
        requested.errors == ""
        requested.json.messageInfos[0].message == "Review requested"
        bob.toDo.some((row) => row.wikiPageReviewId === made.travelReview && row.canDecide && row.pageName === "Travel")
        bob.tray.canApprove
        bob.tray.refuseReasonRequired
        bob.tray.titleText == "Joe Developer asked you to review Travel"
        bob.tray.linkText == `/qapps/Commons/Knowledge?wikiPageId=${made.travel}&review=open`
        bob.tray.approveAtLink
        bob.unseen[0].includes("Open the page to approve it: its change is shown there")
        bob.unseen[1].includes("Look at what the version changes before you approve it")
        bob.waiting == { status: "WprRequested", published: before, tray: true }
        bob.approved.errors == ""
        bob.after == null
        review.statusId == "WprApproved"
        review.decidedByUserId == "ORG_ZIZI_BD"
        page.publishedVersionName == review.versionName
        joe.told.titleText == "Bob Developer approved Travel"
        joe.row.openUrl == `/qapps/Commons/Knowledge?wikiPageId=${made.travel}&review=${made.travelReview}`
    },
})

feature("joe.developer asks john.doe; John refuses from the tray with what to change; Joe is told, and John's tray is back to the demo's one approval", {
    when() {
        const onboarding = pageId("BOSSKB", "Onboarding")
        const before = approvals().length
        const requested = as("joe.developer", () => post("requestReview", { wikiPageId: onboarding, reviewerUserIds: "EX_JOHN_DOE", note: "Please read" }))
        const waiting = approvals().length
        const tray = approvalFor(requested.json.wikiPageReviewId)
        const noReason = call_("Panel/Notifications/refuse", { notificationMessageId: tray.notificationMessageId }, "post")
        const refused = call_("Panel/Notifications/refuse", { notificationMessageId: tray.notificationMessageId, reason: "Add the Wi-Fi network" }, "post")
        const told = as("joe.developer", () => decisions().find((row) => row.recordId === requested.json.wikiPageReviewId))
        return { before, waiting, after: approvals().length, noReason, refused, told, review: review(requested.json.wikiPageReviewId) }
    },
    then({ before, waiting, after, noReason, refused, told, review }) {
        waiting == before + 1
        noReason.errors.length > 0
        refused.errors == ""
        after == before
        review.statusId == "WprChangesRequested"
        review.decisionNote == "Add the Wi-Fi network"
        told.titleText == "John Doe asked for changes to Onboarding"
        told.message.decisionNote == "Add the Wi-Fi network"
    },
})

feature("a review that is asked for without a link, as for an article drafted from a discussion, opens the page too, also after a load of the framework's seed data", {
    when() {
        // the topic as the framework's seed data has it, which an upgrade loads again
        const topic = MNode.parse("component://framework/entity/ResourceEntities.xml").descendants("moqui.security.user.NotificationTopic")
            .find((row) => row.attribute("topic") === "WikiPageReview")
        const loaded = sys(() => ec.entity.makeDataLoader().xmlText(`<entity-facade-xml type="seed">${topic}</entity-facade-xml>`).load())
        const wikiPageId = pageId("BOSSKB", "Onboarding")
        const id = as("joe.developer", () => sys(() => call("org.moqui.resource.WikiServices.request#WikiPageReview", { wikiPageId, reviewerUserId: "EX_JOHN_DOE" })))
            .wikiPageReviewId
        const tray = approvalFor(id)
        const cancelled = as("joe.developer", () => post("cancelReview", { wikiPageReviewId: id }))
        return { wikiPageId, loaded, tray, cancelled }
    },
    then({ wikiPageId, loaded, tray, cancelled }) {
        loaded == 1
        tray.linkText == `/qapps/Commons/Knowledge?wikiPageId=${wikiPageId}&review=open`
        cancelled.errors == ""
    },
})

feature("on the page: the review is the reviewer's to decide, and a note is not reviewed", {
    when() {
        const expenses = pageId("BOSSKB", "Policies/Expenses")
        const requested = as("joe.developer", () => post("requestReview", { wikiPageId: expenses, reviewerUserIds: "ORG_ZIZI_BD" }))
        const id = requested.json.wikiPageReviewId
        const notMine = as("joe.developer", () => post("decideReview", { wikiPageReviewId: id, decision: "approve" }))
        const bob = as("bob.developer", () => ({ view: get("page", { wikiPageId: expenses }).json.page,
            compared: get("diff", { wikiPageId: expenses, wikiPageReviewId: id }),
            changes: post("decideReview", { wikiPageReviewId: id, decision: "changes", decisionNote: "Say which meals count" }) }))
        const note = as("joe.developer", () => post("requestReview", { wikiPageId: pageId("NOTES_ORG_ZIZI_JD", "Conference talk draft") }))
        return { requested, notMine, bob, note, review: review(id), page: pageRow(expenses) }
    },
    then({ requested, notMine, bob, note, review, page }) {
        requested.errors == ""
        notMine.errors.includes("This review is not yours to decide")
        bob.view.reviews.length == 1
        bob.view.reviews[0].canDecide
        // the page's first version, with none published, is shown whole: it is approved beside that alone
        bob.compared.errors == ""
        [bob.compared.json.fromShort, bob.compared.json.toVersionName] == [null, review.versionName]
        bob.compared.json.html.includes("moqui-diff")
        bob.compared.json.stats.insertions > 0 && bob.compared.json.stats.deletions == 0
        bob.compared.json.basedText == `Version ${bob.compared.json.toShort}, the first of this page`
        bob.changes.errors == ""
        bob.changes.json.messageInfos[0].message == "Changes requested"
        review.statusId == "WprChangesRequested"
        page.publishedVersionName == null
        // a note is not reviewed
        note.errors.includes("A note is not reviewed")
    },
})

// what the pictures of a compare draw: the width of each one's shapes, the background left out; null without a picture
const drawn = (compared) => Array.from(compared.json.boardList || []).map((board) => {
    const [kind, data] = String(board.previewUrl || "").split(",")
    if (kind !== "data:image/svg+xml;base64") return null
    return Array.from(String.fromCharCode(...StringUtilities.base64Decode(data)).matchAll(/<g [^>]*><rect width="(\d+)"/g)).map((found) => Number(found[1]))
})
const draw = (id, width) => sys(() => call("org.moqui.resource.WikiServices.update#WikiPage", { wikiSpaceId: "BOSSKB", wikiPageId: id, pageName: pageRow(id).pagePath,
    pageText: JSON.stringify({ type: "excalidraw", version: 2, appState: {}, files: {},
        elements: [{ id: "a", type: "rectangle", x: 0, y: 0, width, height: 40, version: width, versionNonce: 1 }] }) })).versionName

feature("a whiteboard's review shows the pictures of its versions, each drawn from what that version holds, and none of its scene as text", {
    when() {
        const id = post("createBoard", { wikiSpaceId: "BOSSKB", pageName: "Review board" }).json.wikiPageId
        const first = get("page", { wikiPageId: id }).json.page.currentVersionName
        const saved = draw(id, 90)
        const requested = post("requestReview", { wikiPageId: id, reviewerUserIds: "ORG_ZIZI_BD" })
        const bob = as("bob.developer", () => ({ compared: get("diff", { wikiPageId: id, wikiPageReviewId: requested.json.wikiPageReviewId }),
            approved: post("decideReview", { wikiPageReviewId: requested.json.wikiPageReviewId, decision: "approve", comparedVersionName: "none" }) }))
        const published = pageRow(id).publishedVersionName
        // a copy has the files of the board it was made from, and versions of its own that start at 01 again
        draw(id, 70)
        made.boardCopy = post("duplicatePage", { wikiPageId: id, toWikiSpaceId: "BOSSKB", toPageName: "Review board copy" }).json.wikiPageId
        const ofCopy = post("requestReview", { wikiPageId: made.boardCopy, reviewerUserIds: "ORG_ZIZI_BD" })
        const copy = as("bob.developer", () => get("diff", { wikiPageId: made.boardCopy, wikiPageReviewId: ofCopy.json.wikiPageReviewId }))
        // a version that is no board has no picture, and the other one keeps its own
        sys(() => call("org.moqui.resource.WikiServices.get#WikiPageInfo", { wikiPageId: id }).pageReference.putText("no board"))
        const broken = get("diff", { wikiPageId: id })
        return { first, saved, requested, bob, published, copy, broken, removed: post("deletePage", { wikiPageId: id }) }
    },
    then({ first, saved, requested, bob, published, copy, broken, removed }) {
        requested.errors == ""
        bob.compared.errors == ""
        bob.compared.json.boardList.map((board) => board.versionName) == [first, saved]
        drawn(bob.compared) == [[], [90]]
        [bob.compared.json.html, bob.compared.json.stats] == ["", {}]
        !bob.compared.output.includes("rectangle")
        bob.approved.errors == ""
        published == saved
        copy.json.boardList.map((board) => board.versionName) == ["01"]
        drawn(copy) == [[70]]
        broken.errors == ""
        drawn(broken) == [[70], null]
        removed.errors == ""
    },
})

feature("the picture of a whiteboard's version says what it leaves out: pages embedded in it, links and pictures that are not drawn", {
    when() {
        const compare = (elements, files) => {
            const id = post("createBoard", { wikiSpaceId: "BOSSKB", pageName: "Left out" }).json.wikiPageId
            const errors = sys(() => call("org.moqui.resource.WikiServices.update#WikiPage", { wikiSpaceId: "BOSSKB", wikiPageId: id, pageName: "Left out",
                pageText: JSON.stringify({ type: "excalidraw", version: 2, appState: {}, files: files || {},
                    elements: elements.map((one, at) => ({ id: "e" + at, x: at * 50, y: 0, width: 40, height: 40, version: 1, versionNonce: 1, ...one })) }) }))
            const board = Array.from(get("diff", { wikiPageId: id }).json.boardList || []).pop()
            post("deletePage", { wikiPageId: id })
            return { errors, text: board.notShownText, svg: String.fromCharCode(...StringUtilities.base64Decode(board.previewUrl.split(",")[1])) }
        }
        return {
            hidden: compare([{ type: "embeddable", link: "https://example.org/embedded" }, { type: "image", fileId: "f" }, { type: "ellipse", link: "https://example.org/linked" }],
                { f: { attachmentName: "drawing.svg", mimeType: "image/svg+xml" } }),
            plain: compare([{ type: "rectangle", opacity: 20 }, { type: "text", text: "Seen" }, { type: "frame", name: "The plan" }]),
        }
    },
    then({ hidden, plain }) {
        hidden.text == "The picture leaves out: embedded pages (1, https://example.org/embedded), links (1, https://example.org/linked), pictures (1). Open the board to see them."
        !hidden.svg.includes("example.org")
        plain.text == ""
        // as faint as on the board, and with the name of the frame, which it shows as well
        plain.svg.includes('opacity="0.2"') && plain.svg.includes(">The plan<")
    },
})

feature("a whiteboard moved to a git space has the pictures of its versions there, whose names are new", {
    requires: ["git"],
    when() {
        draw(made.boardCopy, 50)
        const moved = post("movePage", { wikiPageId: made.boardCopy, toWikiSpaceId: "BOSSENG", toParentPath: "" })
        const compared = get("diff", { wikiPageId: made.boardCopy })
        return { moved, compared, removed: post("deletePage", { wikiPageId: made.boardCopy }) }
    },
    then({ moved, compared, removed }) {
        moved.json.replayed
        compared.json.boardList.every((board) => board.versionName.length == 40)
        drawn(compared) == [[70], [50]]
        removed.errors == ""
    },
})

feature("the one who asked cancels; a review for anyone who may edit goes to the space's administrators; the Review list by filter and status", {
    when() {
        const policies = pageId("BOSSKB", "Policies")
        const asked = as("joe.developer", () => post("requestReview", { wikiPageId: policies, reviewerUserIds: "ORG_ZIZI_BD", note: "A first look" }))
        const bobTray = as("bob.developer", () => approvalFor(asked.json.wikiPageReviewId) != null)
        const bobCancel = as("bob.developer", () => post("cancelReview", { wikiPageReviewId: asked.json.wikiPageReviewId }))
        const cancelled = as("joe.developer", () => call_("Knowledge/Review/cancelReview", { wikiPageReviewId: asked.json.wikiPageReviewId, filter: "requested" }, "post"))
        const bobTrayAfter = as("bob.developer", () => approvalFor(asked.json.wikiPageReviewId) != null)
        // for anyone: the space's administrator (john.doe) is told, and decides it; a reader may not
        const anyone = as("joe.developer", () => post("requestReview", { wikiPageId: pageId("BOSSKB", "Office") }))
        const johnTray = approvalFor(anyone.json.wikiPageReviewId) != null
        const bobView = as("bob.developer", () => get("page", { wikiPageId: pageId("BOSSKB", "Office") }).json.page.reviews)
        const approved = post("decideReview", { wikiPageReviewId: anyone.json.wikiPageReviewId, decision: "approve", comparedVersionName: "none" })
        const johnTrayAfter = approvalFor(anyone.json.wikiPageReviewId) != null
        // another version is published while a review of Office waits: the list names that one, not the one of when it was asked for
        const officeId = pageId("BOSSKB", "Office")
        as("joe.developer", () => save(officeId, "# Office\n\nOpen from eight.\n"))
        const waiting = as("joe.developer", () => post("requestReview", { wikiPageId: officeId, reviewerUserIds: "ORG_ZIZI_BD" })).json.wikiPageReviewId
        const later = as("joe.developer", () => save(officeId, "# Office\n\nOpen from nine.\n")).json.currentVersionName
        const publishedLater = post("publishVersion", { wikiPageId: officeId, versionName: later })
        const requestedList = as("joe.developer", () => render("Knowledge/Review", { filter: "requested", status: "any" }))
        const openList = as("joe.developer", () => render("Knowledge/Review", { filter: "requested" }))
        const waitingReview = review(waiting)
        // the page's compare of it is against that one too, and says what an approval takes away
        const compare = () => as("bob.developer", () => get("diff", { wikiPageId: officeId, wikiPageReviewId: waiting }))
        const compared = compare()
        as("joe.developer", () => post("cancelReview", { wikiPageReviewId: waiting }))
        const decided = compare()
        return { compared, decided, later, publishedLater, waitingReview, asked, bobTray, bobCancel, cancelled, bobTrayAfter, anyone, johnTray, bobView, approved, johnTrayAfter, requestedList,
            openList, cancelledReview: review(asked.json.wikiPageReviewId), anyoneReview: review(anyone.json.wikiPageReviewId), office: pageRow(pageId("BOSSKB", "Office")) }
    },
    then({ compared, decided, later, publishedLater, waitingReview, asked, bobTray, bobCancel, cancelled, bobTrayAfter, anyone, johnTray, bobView, approved, johnTrayAfter, requestedList,
            openList, cancelledReview, anyoneReview, office }) {
        asked.errors == ""
        bobTray
        bobCancel.errors.includes("Only the one who asked for a review cancels it")
        cancelled.errors == ""
        cancelledReview.statusId == "WprCancelled"
        !bobTrayAfter
        anyone.errors == ""
        anyoneReview.reviewerUserId == null
        johnTray
        bobView.length == 1
        !bobView[0].canDecide
        approved.errors == ""
        anyoneReview.statusId == "WprApproved"
        office.publishedVersionName != null
        !johnTrayAfter
        requestedList.status == 200
        requestedList.output.includes("Cancelled")
        requestedList.output.includes("Changes Requested")
        requestedList.output.includes("Approved")
        requestedList.output.includes("Release process")
        !openList.output.includes("Cancelled")
        publishedLater.errors == ""
        waitingReview.baseVersionName != later
        [compared.json.fromVersionName, compared.json.toVersionName] == [later, waitingReview.versionName]
        compared.json.html.includes("moqui-diff")
        compared.json.basedText == `Version ${later} was published since this was asked for: approving puts version ${waitingReview.versionName} in its place.`
        decided.json.html == null && decided.errors.includes("This review was decided already")
        openList.output.includes(`${waitingReview.versionName} (published ${later})`)
        openList.output.includes("Release process")
    },
})
