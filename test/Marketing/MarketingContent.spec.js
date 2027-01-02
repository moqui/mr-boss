// Marketing's content (impl-marketing P14; design-marketing §8 BlogPostDetail, LandingPages): BlogPostDetail's one qvt render of
// Retail's demo roses post for its author, with all of its checks on that render (the header and its publication, the body's
// published version and Knowledge, the category, the campaign use, Link to campaign offered); and the shared page screens' Marketing
// registration, checked on the registry and the context and choices services with no render of Shared/Pages: Marketing's landing pages
// app, its capabilities from Marketing's context, its route to PageDetail, the sites of its organizations, and the demo landing page
// read through the site page services as a Marketing reader and refused to another organization's author; and the review of that page:
// approved only on it, beside what its version changes against the one on the site, in a browser and a terminal (PageReview's one
// render in each); and a blog post's, which is a review of its wiki page, where Knowledge is mounted under Content. The rules are Mantle's
// (test/marketing/MarketingContent, test/public/SitePages); the scenario is the acceptance MarketingContentWalk.
// Run: ./moq test mr-boss --spec MarketingContent
const lib = ec.resource.script("component://mr-boss/test/Marketing/MarketingSpecLib.js")
const {ids, users, asUser, invoke, page, system, webPage} = lib

spec({})

feature("BlogPostDetail shows a published post's header, body, category and campaign use to its author", {
    when() {
        return {detail: asUser(users.author, () => page("Content/BlogPostDetail", {wikiBlogId: ids.blogPostId}))}
    },
    then({detail}) {
        detail.status == 200 && detail.errors.length == 0
        !detail.output.includes("Error rendering") && !detail.output.includes("Exception in render")
        detail.output.includes("Pruning roses in early spring") && detail.output.includes("Garden blog")
        detail.output.includes("Published")
        // the body: its published version, written in Knowledge
        detail.output.includes("Published version") && detail.output.includes("Write in Knowledge")
        // its category and its campaign use (the spring campaign, as a newsletter article)
        detail.output.includes("Garden news") &&
            detail.output.includes("Spring garden launch") &&
            detail.output.includes("Newsletter article")
        // the author edits it and links it to a campaign
        detail.output.includes("LinkPostDialog") && detail.output.includes("AddCategory") && detail.output.includes("BlogPost")
    }
})

feature("a campaign links a wiki page of a space the author reads, chosen by its path, as its content", {
    when() {
        const options = (user, term) =>
            asUser(user, () =>
                invoke("ironstone.marketing.ContextServices.get#Choices", {
                    appRoot: "Marketing",
                    choice: "contentSources",
                    contentKindEnumId: "CckWikiPage",
                    marketingCampaignId: ids.runningCampaignId,
                    term
                })
            ).options
        const offered = options(users.author, "")
        const path = offered[0].label.split(" · ")[0]
        const linked = asUser(users.author, () =>
            system(() =>
                invoke("mantle.marketing.MarketingContentServices.store#CampaignContent", {
                    action: "add",
                    marketingCampaignId: ids.runningCampaignId,
                    contentKindEnumId: "CckWikiPage",
                    sourceId: offered[0].value,
                    useText: "Background"
                })
            )
        )
        const link = system(() =>
            ec.entity
                .find("mantle.marketing.campaign.CampaignContent")
                .condition("campaignContentId", linked.campaignContentId)
                .one()
        )
        return {offered, named: options(users.author, path), path, link}
    },
    then({offered, named, path, link}) {
        offered.length > 0
        named.length > 0 && named.every(option => option.label.toLowerCase().includes(path.toLowerCase()))
        link.wikiPageId == offered[0].value
    }
})

feature("the shared page screens' Marketing registration: its app, capabilities, sites and the demo landing page in scope", {
    when() {
        const registry = ec.resource.script("component://mr-boss/service/ironstone/shared/PageApps.js")
        const author = asUser(users.author, () => registry.context("Marketing"))
        const reader = asUser(users.reader, () => registry.context("Marketing"))
        const sites = asUser(users.author, () =>
            invoke("ironstone.marketing.ContextServices.get#Choices", {appRoot: "Marketing", choice: "sites"})
        )
        const as = (user, service, parameters) => asUser(user, () => system(() => invoke(service, parameters)))
        const pages = as(users.reader, "mantle.public.ThemeServices.find#SitePages", {app: "marketing"})
        const other = asUser(users.otherAuthor, () =>
            system(() =>
                lib.refusal("mantle.public.ThemeServices.store#SitePage", {sitePageId: ids.landingPageId, title: "Changed"})
            )
        )
        return {registry, author, reader, sites, pages, other}
    },
    then({registry, author, reader, sites, pages, other}) {
        registry.apps.Marketing.pageApp === "marketing" && registry.apps.Commerce.pageApp === "shop"
        author.pageApp === "marketing" && author.storePages === false
        author.can.themeEdit === true && author.can.publish === true
        reader.can.themeEdit === false && reader.can.publish === false
        author.detailUrl === author.sharedLinks["Content/PageDetail"] && !!author.detailUrl
        sites.options.some(option => option.value === "ZIZI_SHOP")
        pages.pages.some(p => p.sitePageId === ids.landingPageId && p.routeText === "/marketing/pages/spring-garden")
        other.includes("RECORD_UNAVAILABLE")
    }
})

feature("a landing page's review is decided beside its change against the version on the site, in a browser and a terminal, and by no list", {
    when() {
        const C = "mantle.marketing.CampaignServices."
        const as = (user, service, parameters) => asUser(user, () => system(() => invoke(service, parameters)))
        const store = pageText => as(users.author, "mantle.public.ThemeServices.store#SitePage", {sitePageId: ids.landingPageId, pageText})
        const review = user => as(user, "mantle.marketing.MarketingContentServices.get#PageReview", {sitePageId: ids.landingPageId})
        const wikiPageId = system(() => ec.entity.find("mantle.public.PublicSitePage").condition("publicSitePageId", ids.landingPageId).one()).wikiPageId
        const before = as(users.author, "ironstone.commons.KnowledgeServices.get#PageView", {wikiPageId}).page.text
        store(before + "\n\nHalf price {{ 6 * 7 }} <b>today</b>.\n")
        const {review: at} = review(users.author)
        as(users.author, C + "request#MarketingApproval", {targetKind: "page", targetId: ids.landingPageId, targetRevision: at.revision})
        // as PageDetail's See the change loads it
        const dialog = {sitePageId: ids.landingPageId, lastStandalone: "1"}
        const browser = asUser(users.approver, () => page("Content/PageDetail/PageReview", dialog))
        const terminal = asUser(users.approver, () => page("Content/PageDetail/PageReview", dialog, "tui"))
        const notice = asUser(users.approver, () =>
            system(() => Array.from(invoke("org.moqui.ui.NotificationServices.get#UserNotifications", {approvals: true, topic: "MarketingPageReview"}).notificationList))
        ).find(row => row.recordId === ids.landingPageId)
        const unseen = asUser(users.approver, () =>
            system(() => lib.refusal("org.moqui.ui.NotificationServices.approve#NotificationMessage", {notificationMessageId: notice.notificationMessageId}))
        )
        const waiting = review(users.approver).review.pending
        const decide = parameters => asUser(users.approver, () => page("Content/PageDetail/decidePageReview",
            Object.assign({sitePageId: ids.landingPageId, targetRevision: at.revision, decision: "approve"}, parameters)))
        const uncompared = decide({})
        const decided = decide({comparedVersionName: at.comparedVersionName})
        // the approvals of Marketing name what waits, as this one is approved on its page
        const approvals = asUser(users.approver, () => webPage("Campaigns/Approvals", {}))
        const after = review(users.author).review
        store(before)
        // the id of the dialog that shows the change, which the notice's link names
        const dialogId = ec.resource.getLocationText("component://mr-boss/screen/Shared/PageDetail.xml", false)
            .match(/<dynamic-dialog id="(\w+)"[^>]*transition="PageReview"/)?.[1]
        return {at, browser, terminal, notice, unseen, waiting, uncompared, decided, approvals, after, dialogId}
    },
    then({at, browser, terminal, notice, unseen, waiting, uncompared, decided, approvals, after, dialogId}) {
        uncompared.errors.join().includes("Look at what the version changes before you approve it")
        browser.output.includes(at.comparedVersionName)
        approvals.output.includes("Approvals waiting") && !approvals.output.includes("Approve here")
        browser.status == 200 && browser.errors.length == 0
        browser.output.includes(`to ${at.versionShort}: +`)
        // the page's text is shown as text, and is no template of the browser's
        /<div v-pre [^>]*><table class="moqui-diff"/.test(browser.output)
        browser.output.includes("Half price &#123;&#123; 6 * 7 }} &lt;b&gt;today&lt;/b&gt;.")
        browser.output.includes('name="ApproveReview"') && browser.output.includes('name="RefuseReview"')
        terminal.status == 200 && terminal.errors.length == 0
        terminal.output.includes("+Half price {{ 6 * 7 }} <b>today</b>.")
        terminal.output.includes('"name":"code"') && terminal.output.includes("decidePageReview")
        // the wiki's own Restore and Publish are not there
        ![browser, terminal].some(one => /restoreVersion|publishVersion/.test(one.output))
        notice.approveAtLink == true && notice.linkText.endsWith(`/Marketing/Content/PageDetail?sitePageId=${ids.landingPageId}&_openDialog=${dialogId}`)
        unseen.includes("Open the page to approve it")
        waiting === true
        decided.errors.length == 0
        after.approved === true && after.versionName == at.versionName
    }
})

feature("a blog post's review is its wiki page's: its compare and its decision are where Marketing mounts Knowledge", {
    when() {
        const wikiPageId = system(() => ec.entity.find("moqui.resource.wiki.WikiBlog").condition("wikiBlogId", ids.blogPostId).one()).wikiPageId
        const K = "ironstone.commons.KnowledgeServices."
        const review = asUser(users.author, () => system(() => invoke(K + "request#Review", {wikiPageId, reviewerUserIds: "EX_JOHN_DOE"}))).wikiPageReviewId
        const as = (path, parameters) => asUser("john.doe", () => page(path, parameters))
        const shown = JSON.parse(as("Content/Knowledge/diff", {wikiPageId, wikiPageReviewId: review}).output)
        const unseen = as("Content/Knowledge/decideReview", {wikiPageReviewId: review, decision: "approve"})
        const inTerminal = asUser("john.doe", () => system(() => invoke(K + "get#PageCompare", {wikiPageId, wikiPageReviewId: review}))).pageChange
        const approved = as("Content/KnowledgeTui/decideReview",
            {wikiPageReviewId: review, decision: "approve", comparedVersionName: inTerminal.review.comparedVersionName})
        const statusId = system(() => ec.entity.find("moqui.resource.wiki.WikiPageReview").condition("wikiPageReviewId", review).one()).statusId
        return {shown, unseen, inTerminal, approved, statusId}
    },
    then({shown, unseen, inTerminal, approved, statusId}) {
        shown.html.includes("moqui-diff") && !!shown.comparedVersionName
        unseen.errors.join().includes("Look at what the version changes before you approve it")
        inTerminal.text.length > 0 && inTerminal.review.canDecide && inTerminal.review.comparedVersionName == shown.comparedVersionName
        approved.errors.length == 0
        statusId == "WprApproved"
    }
})
