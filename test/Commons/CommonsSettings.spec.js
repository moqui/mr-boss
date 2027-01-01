// Commons Home's setup card and the Commons settings (screen/Commons/Home.xml, screen/Commons/Settings/*;
// impl-drawers-commons.md M2): NotificationSettings lists the topics by inbox and saves john.doe's in-app, email and daily
// digest choice (NotificationTopicUser.digest); Home lists the recent pages and files; Preferences saves the appearance and a key binding into the KEYMAP preference
// and resets it; the setup card's Done and Dismiss are kept in COMMONS_SETUP; Account changes only the signed-in user, and
// its photo (the face image of the user's own party) is uploaded, replaced and removed, and shown by m-avatar in Chatter.
// Run: ./moq test mr-boss --spec CommonsSettings
const webroot = "component://webroot/screen/webroot.xml"
const commonsRoot = "component://mr-boss/test/screens/CommonsRoot.xml"
const commons = "component://mr-boss/screen/Commons.xml"

function render(path, parameters) {
    const root = path === "Home" ? commonsRoot : webroot
    const str = ec.screen.makeTest().rootScreen(root).renderMode("qvt").withStaticData().render(`apps/Commons/${path}`, Object.assign({ lastStandalone: "true" }, parameters || {}), null)
    const output = String(str.output || "")
    ec.message.clearErrors()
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
const one = (entityName, fields) => sys(() => ec.entity.find(entityName).condition(fields).one())
const faces = (partyId) => sys(() => Array.from(ec.entity.find("mantle.party.PartyContent").condition("partyId", partyId)
        .condition("partyContentTypeEnumId", "PcntFaceImage").list()))
function get(path, parameters) {
    const str = ec.screen.makeTest().rootScreen(commons).render(path, parameters || {}, null)
    const output = String(str.output || "")
    ec.message.clearErrors()
    let json = null
    try { json = JSON.parse(output) } catch (err) { json = null }
    return { status: str.status, output, json: json || {} }
}
// a user's photo by user id, at the address of every app's avatars (screen-extend/webroot apps.xml)
function photoOf(userId) {
    const {status, output} = ec.screen.makeTest().rootScreen(webroot).render("apps/userPhoto", {userId}, null)
    ec.message.clearErrors()
    return {status, output: String(output || "")}
}
function as(username, run) {
    login(username)
    try { return run() } finally { login("john.doe") }
}

spec({
    setupSpec() { login("john.doe") },
})

feature("NotificationSettings lists the topics by inbox, the providers' private ones too", {
    when() { return render("Settings/Notifications") },
    then({ status, errors, output, broken }) {
        status == 200
        errors == ""
        !broken
        output.includes("Notifications inbox")
        output.includes("Updates inbox")
        // ChatterMention is private, a Commons notification-topic provider
        // the Notifications inbox's topics before the Updates inbox's (each list in its own form-list, read in screen order)
        output.indexOf("Mentioned on a Record") >= 0
        output.indexOf("Mentioned on a Record") < output.indexOf("Activity on a Followed Record")
        output.includes("Daily digest")
    },
})

feature("NotificationSettings saves the daily digest of a topic for john.doe", {
    when() {
        const saved = post("Settings/Notifications/storeTopic", { topic: "WorkEffortReminder", receiveNotifications: "Y", digest: "Y" })
        const row = one("moqui.security.user.NotificationTopicUser", { topic: "WorkEffortReminder", userId: "EX_JOHN_DOE" })
        const rows = sys(() => call("ironstone.commons.CommonsServices.get#NotificationTopicRows", { providerTopics: ["WorkEffortReminder"] }))
        return { saved, row, shown: rows.notificationsRows.find((topic) => topic.topic === "WorkEffortReminder") }
    },
    then({ saved, row, shown }) {
        saved.errors == ""
        row.digest == "Y"
        row.receiveNotifications == "Y"
        row.emailNotifications == "N"
        shown.digest == "Y"
    },
})

feature("the notification topics are described in the user's language", {
    when() {
        const words = { original: one("moqui.security.user.NotificationTopic", { topic: "WorkEffortReminder" }).description, locale: "xx", localized: "xx reminder" }
        sys(() => ec.entity.makeValue("moqui.basic.LocalizedMessage").setAll(words).createOrUpdate())
        const before = ec.user.locale
        const shown = () => sys(() => call("ironstone.commons.CommonsServices.get#NotificationTopicRows", { providerTopics: ["WorkEffortReminder"] }))
                .notificationsRows.find((topic) => topic.topic === "WorkEffortReminder").description
        try {
            const english = shown()
            ec.user.setLocale("xx")
            return { words, english, other: shown() }
        } finally {
            ec.user.setLocale(before)
            sys(() => ec.entity.find("moqui.basic.LocalizedMessage").condition({ original: words.original, locale: "xx" }).deleteAll())
        }
    },
    then({ words, english, other }) {
        english == words.original
        other == "xx reminder"
    },
})

feature("What one's pages report is chosen up to what the server collects, and is one's own", {
    when() {
        const KEY = "telemetry.client.level"
        const read = () => JSON.parse(ec.screen.makeTest().rootScreen(webroot).render("apps/Commons/Settings/Preferences/actions", {}, null).output || "{}").reportChoice
        const nothing = read()
        return withConf("telemetry/client@level", "error", () => {
            try {
                const first = read()
                const above = post("Settings/Preferences/saveReports", { level: "interaction" })
                const kept = ec.user.getPreference(KEY)
                const off = post("Settings/Preferences/saveReports", { level: "off" })
                return { nothing, first, above, kept, off, chosen: ec.user.getPreference(KEY), after: read() }
            } finally {
                sys(() => ec.entity.find("moqui.security.UserPreference").condition({ userId: "EX_JOHN_DOE", preferenceKey: KEY }).deleteAll())
            }
        })
    },
    then({ nothing, first, above, kept, off, chosen, after }) {
        // a server that collects nothing has nothing to choose
        nothing.levelList.length == 0
        first.level == "error"
        first.levelList.map((row) => row.level).join() == "error,crash,off"
        above.errors != ""
        !kept
        off.errors == ""
        chosen == "off"
        after.level == "off"
    },
})

feature("Preferences shows the keys of the shell and of the apps, saves an override in KEYMAP and resets it", {
    when() {
        const before = withConf("telemetry/client@level", "error", () => render("Settings/Preferences"))
        const saved = post("Settings/Preferences/setKey", { scope: "global", id: "g c", keys: "g x", defaultKeys: "g c" })
        const keymap = ec.user.getPreference("KEYMAP")
        const after = render("Settings/Preferences")
        // the keymap rows as the server-static page reads them (its form-list's data)
        const keyRows = JSON.parse(ec.screen.makeTest().rootScreen(webroot).render("apps/Commons/Settings/Preferences/actions/Keymap", {}, null).output || "{}").keyRows || []
        const changed = keyRows.find((row) => row.scope === "global" && row.id === "g c") || {}
        const reset = post("Settings/Preferences/resetKey", { scope: "global", id: "g c" })
        return { before, saved, keymap, after, changed, reset, cleared: ec.user.getPreference("KEYMAP") }
    },
    then({ before, saved, keymap, after, changed, reset, cleared }) {
        before.status == 200
        before.errors == ""
        before.output.includes("Search and go to (the palette)")
        before.output.includes("Contacts")
        // the Calendar box, whose defaults CalendarSettings saves
        before.output.includes("Week starts on")
        // the framework's box of what one's pages report, shown while the server offers a choice
        before.output.includes("Reports of errors and use")
        // The static template binds this hidden field and posts the one cached /apps action from every shell, so the
        // prepared value (withStaticData appends each value on a line of its own) is what tells the Material shell apart.
        before.output.includes("appearanceUiPrefix")
        before.output.includes('action: "/apps/Commons/Settings/Preferences/saveAppearance"')
        before.output.includes("\nqapps\n")
        saved.errors == ""
        JSON.parse(keymap).global["g c"] == "g x"
        after.status == 200
        // the row now has the override and offers Reset to g c
        changed.overridden
        changed.keys == "g x"
        changed.defaultKeys == "g c"
        reset.errors == ""
        !cleared
    },
})

feature("Preferences saves the appearance and answers a page load", {
    when() {
        const appearancePost = (mode, json, appearanceUiPrefix) => {
            let test = ec.screen.makeTest().rootScreen(webroot).renderMode(mode)
            if (json) test = test.header("Accept", "application/json")
            const str = test.render("apps/Commons/Settings/Preferences/saveAppearance",
                {darkMode: "Y", density: "compact", startApp: "Commons", appearanceUiPrefix}, "post")
            let body = {}
            try { body = JSON.parse(str.output) } catch (err) { /* a native redirect has no JSON body */ }
            const errors = str.errorMessages.join(" | ")
            ec.message.clearErrors()
            return {status: str.status, errors, json: body, location: str.header("Location")}
        }
        const saved = appearancePost("qvt", true, "qapps"), terminal = appearancePost("tui", true, "apps"),
            standard = appearancePost("html", false, "apps"), legacy = appearancePost("qvt", true),
            untrusted = appearancePost("qvt", true, "https://example.invalid/")
        return { saved, terminal, standard, legacy, untrusted, dark: ec.user.getPreference("QUASAR_DARK"), left: ec.user.getPreference("QUASAR_LEFT_OPEN"),
            density: ec.user.getPreference("SHELL_DENSITY"), start: ec.user.getPreference("SHELL_START_APP") }
    },
    then({ saved, terminal, standard, legacy, untrusted, dark, left, density, start }) {
        saved.errors == ""
        saved.json.redirectUrl == "/qapps/Commons/Settings/Preferences"
        terminal.errors == ""
        terminal.json.redirectUrl == "/apps/Commons/Settings/Preferences"
        legacy.errors == ""
        legacy.json.redirectUrl == "/qapps/Commons/Settings/Preferences"
        untrusted.errors == ""
        untrusted.json.redirectUrl == "/qapps/Commons/Settings/Preferences"
        standard.errors == ""
        standard.status == 302
        standard.location == "/apps/Commons/Settings/Preferences"
        dark == "true"
        left == "false"
        density == "compact"
        start == "Commons"
    },
})

// Home's tui twins (R:C2-3, its one tui render): the setup card a list with Done and Dismiss on each row, Open Today a link
// to the Today screen, and the shortcuts the terminal's + key, not labels that do nothing
feature("in the terminal Home's setup card is a list, Open Today a link and the shortcuts name the + key", {
    when() {
        const str = ec.screen.makeTest().rootScreen(commonsRoot).renderMode("tui").render("apps/Commons/Home", { lastStandalone: "-2" }, null)
        const output = String(str.output || "")
        ec.message.clearErrors()
        const walk = (node) => !node || typeof node !== "object" ? [] : [node].concat(...(Array.isArray(node) ? node
            : (node.c || []).concat(...(node.rows || []).map((row) => row.cells || []))).map(walk))
        const nodes = walk(JSON.parse(output))
        const setup = nodes.find((node) => node.t === "formList" && node.name === "SetupItemList") || { rows: [] }
        return { status: str.status, broken: /Error rendering|Exception in render/.test(output), setupRows: setup.rows.map((row) => walk(row.cells)),
            texts: nodes.filter((node) => node.t === "text").map((node) => node.text), links: nodes.filter((node) => node.t === "link") }
    },
    then({ status, broken, setupRows, texts, links }) {
        status == 200
        !broken
        setupRows.some((cells) => cells.some((node) => node.t === "link" && node.open && node.text === "Add a mail account")
            && cells.some((node) => node.text === "Done" && node.method === "post" && node.url.includes("/Home/setSetup"))
            && cells.some((node) => node.text === "Dismiss" && node.url.includes("state=dismissed")))
        links.some((node) => node.text === "Open Today" && node.url.endsWith("/Panel/Today"))
        texts.includes("Press + for a new task, event, note, contact or email.")
        !texts.includes("Open Today")
        !texts.includes("New task")
    },
})

feature("the setup card keeps Done and Dismiss, and goes when every item is; Home lists the recent pages and files", {
    when() {
        // a page john.doe opened lately (the Knowledge screen's page transition) and a file he changed
        get("Knowledge/page", { wikiSpaceId: "BOSSKB", pagePath: "Office" })
        const driveId = sys(() => call("org.moqui.resource.FileServices.ensure#PersonalDrive", {})).driveId
        sys(() => call("org.moqui.resource.FileServices.save#Text", { driveId, path: "Settings spec notes.md", text: "For Home's recent files\n" }))
        ec.message.clearErrors()
        // by the grant of Commons, as Home counts them: past the filters (sys) his household's chores are among them
        ec.artifactExecution.push(commons, "AT_XML_SCREEN", "AUTHZA_VIEW", true)
        let taskCounts
        try { taskCounts = call("ironstone.commons.TaskServices.find#TaskRows", {pageSize: 1}).counts } finally { ec.artifactExecution.pop() }
        const first = render("Home")
        post("Home/setSetup", { item: "mailAccount", state: "done" })
        const done = render("Home")
        post("Home/setSetup", { item: "all", state: "dismissed" })
        const dismissed = render("Home")
        return { first, done, dismissed, taskCounts, states: JSON.parse(ec.user.getPreference("COMMONS_SETUP")) }
    },
    then({ first, done, dismissed, taskCounts, states }) {
        first.status == 200
        first.errors == ""
        first.output.includes("Add a mail account")
        first.output.includes('title="Tasks today" value="' + ec.l10n.format(taskCounts.today, "#,##0") + '"')
        first.output.includes('title="Overdue tasks" value="' + ec.l10n.format(taskCounts.overdue, "#,##0") + '"')
        first.output.match(/href="[^"]*\/Tasks(?:\/List)?\?list=today"/) != null
        first.output.match(/href="[^"]*\/Tasks(?:\/List)?\?list=overdue"/) != null
        first.output.includes("Requests assigned")
        first.output.includes("Recent pages")
        first.output.includes("Office")
        first.output.includes("Recent files")
        first.output.includes("Settings spec notes.md")
        !done.output.includes("Add a mail account")
        done.output.includes("Import contacts")
        !dismissed.output.includes("Get started")
        states.mailAccount == "done"
        states.importContacts == "dismissed"
    },
})

let accountFactorId = null
let accountNameBefore = null
feature("Account changes the signed-in user only, whatever user the request names", {
    when() {
        // the form posts every field of the account, its email address too (left out, the account would lose it)
        const before = one("moqui.security.UserAccount", { userId: "EX_JOHN_DOE" })
        accountNameBefore = before.userFullName
        const email = before.emailAddress
        const saved = post("Settings/Account/updateAccount", { userId: "ORG_ZIZI_JD", partyId: "ORG_ZIZI_JD", firstName: "Johnny", lastName: "Doe",
            emailAddress: email, timeZone: "US/Central" })
        const factor = sys(() => call("org.moqui.impl.UserServices.create#UserAuthcFactorTotp", {
            userId: "EX_JOHN_DOE", thruDate: Date.now() + 347 * 86400000 }))
        accountFactorId = factor.factorId
        // a code sent from that factor is a sign-in step, not a factor of its own: it has its own expiry date to look for
        const sentCode = sys(() => call("org.moqui.impl.UserServices.create#SingleUseAuthcFactor", {
            userId: "EX_JOHN_DOE", fromFactorId: accountFactorId, thruDate: Date.now() + 3 * 86400000 }))
        const sentCodeDate = ec.l10n.format(new Date(Number(String(one("moqui.security.UserAuthcFactor", { factorId: sentCode.factorId }).thruDate))), "yyyy-MM-dd")
        const factorRow = one("moqui.security.UserAuthcFactor", { factorId: accountFactorId })
        const factorDates = [factorRow.fromDate, factorRow.thruDate].map((value) => ec.l10n.format(new Date(Number(String(value))), "yyyy-MM-dd"))
        const page = render("Settings/Account")
        const factorSecretAbsent = !!factor.factorOption && !page.output.includes(factor.factorOption)
        // A failure must not put even a disposable fixture secret into the test report.
        if (factor.factorOption) page.output = page.output.split(factor.factorOption).join("[redacted fixture secret]")
        return { saved, email, john: one("mantle.party.Person", { partyId: "EX_JOHN_DOE" }), joe: one("mantle.party.Person", { partyId: "ORG_ZIZI_JD" }),
            account: one("moqui.security.UserAccount", { userId: "EX_JOHN_DOE" }), page, factorSecretAbsent, factorDates, sentCodeDate }
    },
    then({ saved, email, john, joe, account, page, factorSecretAbsent, factorDates, sentCodeDate }) {
        saved.errors == ""
        john.firstName == "Johnny"
        joe.firstName == "Joe"
        email != null
        account.emailAddress == email
        page.status == 200
        page.errors == ""
        page.output.includes("Two-factor sign-in")
        page.output.includes("Where you are signed in")
        factorSecretAbsent == true
        factorDates.every(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && page.output.includes(date)) == true
        !page.output.includes(sentCodeDate)
    },
    cleanup() {
        sys(() => {
            if (accountFactorId) {
                ec.entity.find("moqui.security.UserAuthcFactor").condition("fromFactorId", accountFactorId).deleteAll()
                ec.entity.find("moqui.security.UserAuthcFactor").condition("factorId", accountFactorId).deleteAll()
            }
            call("update#mantle.party.Person", { partyId: "EX_JOHN_DOE", firstName: "John" })
            if (accountNameBefore != null) call("org.moqui.impl.UserServices.update#UserAccount", { userId: "EX_JOHN_DOE", userFullName: accountNameBefore })
        })
        accountFactorId = null
        accountNameBefore = null
    },
})

feature(
    "Account photo: john.doe's own face image, whatever party the request names; replaced by a new one, an SVG named as a PNG refused, removed; shown in Chatter",
    {
        when() {
            const png = "\u0089PNG\r\n\u001a\n fake image bytes for the spec"
            const joeBefore = faces("ORG_ZIZI_JD").length
            const first = post("Settings/Account/uploadPhoto", {
                partyId: "ORG_ZIZI_JD",
                contentFile: uploadedFile("john.png", png, "image/png", true)
            })
            const firstRows = faces("EX_JOHN_DOE")
            const second = post("Settings/Account/uploadPhoto", {
                contentFile: uploadedFile("john2.jpg", "\u00ff\u00d8\u00ff fake image bytes for the spec", "image/jpeg", true)
            })
            const secondRows = faces("EX_JOHN_DOE")
            const disguised = post("Settings/Account/uploadPhoto", {
                contentFile: uploadedFile("page.png", "<svg/>", "image/svg+xml")
            })
            const page = render("Settings/Account")
            const photo = get("Settings/Account/myPhoto")
            const byUser = photoOf("EX_JOHN_DOE")
            const noUser = photoOf("no-such-user")
            // another user's id is that user's photo, not the viewer's: Joe Developer has none
            const joeId = sys(() =>
                ec.entity.find("moqui.security.UserAccount").condition("username", "joe.developer").one()
            ).userId
            const otherUser = photoOf(joeId)
            // Chatter: a note by john.doe has his face image, which the panel's avatar transition serves
            const request = {recordEntity: "mantle.request.Request", recordId: "BOSS_DEMO_REQUEST"}
            const noteId = post("Chatter/logNote", Object.assign({body: "<p>With my photo.</p>"}, request)).json
                .communicationEventId
            const entry = (get("Chatter/timeline", request).json.entryList || []).find(item => item.key === `ce-${noteId}`) || {}
            const avatar = get("Chatter/avatar", {partyId: "EX_JOHN_DOE"})
            // Joe Developer removes his photo, not john.doe's
            const joeRemove = as("joe.developer", () => post("Settings/Account/removePhoto", {partyId: "EX_JOHN_DOE"}))
            const afterJoe = faces("EX_JOHN_DOE").length
            const removed = post("Settings/Account/removePhoto", {})
            const noPhoto = get("Settings/Account/myPhoto")
            const noByUser = photoOf("EX_JOHN_DOE")
            const pageAfter = render("Settings/Account")
            sys(() =>
                call(
                    "ironstone.shared.ChatterServices.delete#Entry",
                    Object.assign({communicationEventId: noteId, recordEntityName: request.recordEntity}, request)
                )
            )
            return {
                joeBefore,
                first,
                firstRows,
                second,
                secondRows,
                disguised,
                page,
                photo,
                byUser,
                noUser,
                otherUser,
                entry,
                avatar,
                joeRemove,
                afterJoe,
                removed,
                noPhoto,
                noByUser,
                pageAfter,
                joeAfter: faces("ORG_ZIZI_JD").length,
                johnAfter: faces("EX_JOHN_DOE").length
            }
        },
        then({
            joeBefore,
            first,
            firstRows,
            second,
            secondRows,
            disguised,
            page,
            photo,
            byUser,
            noUser,
            otherUser,
            entry,
            avatar,
            joeRemove,
            afterJoe,
            removed,
            noPhoto,
            noByUser,
            pageAfter,
            joeAfter,
            johnAfter
        }) {
            first.errors == ""
            firstRows.length == 1
            firstRows[0].description == "john.png"
            second.errors == ""
            secondRows.length == 1
            secondRows[0].description == "john2.jpg"
            disguised.errors.includes("Choose an image file")
            page.status == 200
            !page.broken
            page.output.includes("Change photo")
            page.output.includes("myPhoto?v=" + secondRows[0].partyContentId)
            page.output.includes("Remove photo")
            photo.status == 200
            byUser.status == 200
            noUser.status == 404
            otherUser.status == 404
            entry.authorImage
            avatar.status == 200
            joeRemove.errors == ""
            afterJoe == 1
            removed.errors == ""
            noPhoto.status == 404
            noByUser.status == 404
            pageAfter.output.includes("Add a photo")
            !pageAfter.output.includes("Remove photo")
            joeAfter == joeBefore
            johnAfter == 0
        }
    }
)

feature("the settings index links every settings page", {
    when() { return render("Settings") },
    then({ status, errors, output }) {
        status == 200
        errors == ""
        output.includes("Notification settings")
        output.includes("Comms settings")
        output.includes("Outside links")
    },
})

// impl-admin P4 (owner contract, F17): "Where you are signed in" reads the framework's one session definition, self-scoped
// (org.moqui.admin.IdentityServices.find#Sessions), and signs another session of mine out (revoke#Sessions), never another
// user's
feature("Where you are signed in lists my sessions and signs another one out, not another user's", {
    when() {
        const joeId = sys(() => ec.entity.find("moqui.security.UserAccount").condition("username", "joe.developer").one()).userId
        const browser = (key, userId, fromDate = ec.user.nowTimestamp, clientIpAddress = "198.51.100.7") => sys(() => {
            call("create#moqui.server.Visit", { visitId: key, userId, fromDate,
                initialUserAgent: "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0", clientIpAddress })
            call("create#moqui.server.HttpSession", { sessionId: key + "_S", userId, visitId: key })
        })
        browser("CMS_SIGNIN_JOHN", "EX_JOHN_DOE")
        browser("CMS_SIGNIN_JOE", joeId)
        // a live session begun 60 days ago is listed too, to be ended (SEC-BOS-141)
        browser("CMS_SIGNIN_OLD", "EX_JOHN_DOE", new Date(Number(String(ec.user.nowTimestamp)) - 60 * 86400000), "198.51.100.61")
        const page = render("Settings/Account")
        const mine = post("Settings/Account/signOutSession", { sessionKey: "CMS_SIGNIN_JOHN" })
        const theirs = post("Settings/Account/signOutSession", { sessionKey: "CMS_SIGNIN_JOE" })
        return { page, mine, theirs, johnSession: one("moqui.server.HttpSession", { sessionId: "CMS_SIGNIN_JOHN_S" }),
            joeSession: one("moqui.server.HttpSession", { sessionId: "CMS_SIGNIN_JOE_S" }) }
    },
    then({ page, mine, theirs, johnSession, joeSession }) {
        page.status == 200 && page.errors == "" && !page.broken
        page.output.includes("Firefox on Linux") && page.output.includes("Sign out")
        page.output.includes("198.51.100.61")
        !page.output.includes("Mozilla/5.0")
        mine.errors == "" && johnSession == null
        theirs.errors == "" && joeSession != null
    },
    cleanup() {
        sys(() => {
            for (const key of ["CMS_SIGNIN_JOHN", "CMS_SIGNIN_JOE", "CMS_SIGNIN_OLD"]) {
                ec.entity.find("moqui.server.HttpSession").condition("visitId", key).deleteAll()
                ec.entity.find("moqui.server.Visit").condition("visitId", key).deleteAll()
            }
        })
    },
})

// Sign out everywhere and end my keys and app passwords (SEC-WEB-06; org.moqui.admin.IdentityServices.revoke#OwnAccess):
// refused without a sign-in in the last five minutes, then it ends the user's own login keys and app passwords; so is
// signing out one session of the list above
feature("v5.0.0-7.5.2: signing out one session, or everywhere with my keys and app passwords, needs a recent sign-in", {
    when() {
        const run = String(Date.now()).slice(-7)
        const username = "cms.everywhere." + run
        const userId = sys(() => {
            const partyId = call("mantle.party.PartyServices.create#Person", { firstName: "Everywhere", lastName: run }).partyId
            return call("mantle.party.PartyServices.create#PartyUserAccount", { partyId, username, emailAddress: username + "@example.com",
                newPassword: "Lantern-quartz-41!", newPasswordVerify: "Lantern-quartz-41!" }).userId
        })
        sys(() => {
            call("create#moqui.security.UserLoginKey", { loginKey: "CMS_EVERYWHERE_KEY_" + run, userId, fromDate: ec.user.nowTimestamp })
            call("create#moqui.security.UserAppPassword", { appPasswordId: "CMS_EVERYWHERE_APP_" + run, userId, name: "Phone mail",
                passwordHash: "cms-" + run, createdDate: ec.user.nowTimestamp })
            // Commons is opened by BOSS_USERS
            call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_USERS", userId, fromDate: ec.user.nowTimestamp })
            call("create#moqui.server.Visit", { visitId: "CMS_EVERYWHERE_V_" + run, userId, fromDate: ec.user.nowTimestamp })
            call("create#moqui.server.HttpSession", { sessionId: "CMS_EVERYWHERE_S_" + run, userId, visitId: "CMS_EVERYWHERE_V_" + run })
        })
        const other = () => one("moqui.server.HttpSession", { sessionId: "CMS_EVERYWHERE_S_" + run })
        const endOther = () => post("Settings/Account/signOutSession", { sessionKey: "CMS_EVERYWHERE_V_" + run })
        const key = () => one("moqui.security.UserLoginKey", { loginKey: "CMS_EVERYWHERE_KEY_" + run })
        const app = () => one("moqui.security.UserAppPassword", { appPasswordId: "CMS_EVERYWHERE_APP_" + run })
        ec.user.internalLoginUser(username)
        try {
            const staleOne = endOther()
            const keptOther = other() != null
            const stale = post("Settings/Account/signOutEverywhere", {})
            const keptKey = key().thruDate == null
            const keptApp = app().revokedDate == null
            sys(() => ec.service.sync().name("org.moqui.sso.RecentAuthServices.reauthenticate#User").parameters({ password: "Lantern-quartz-41!" }).call())
            const doneOne = endOther()
            const otherAfter = other()
            ec.message.clearAll()
            const done = post("Settings/Account/signOutEverywhere", {})
            const told = String(ec.message.messagesString || "")
            return { staleOne, keptOther, doneOne, otherAfter, stale, keptKey, keptApp, done, told, keyAfter: key(), appAfter: app() }
        } finally {
            login("john.doe")
        }
    },
    then({ staleOne, keptOther, doneOne, otherAfter, stale, keptKey, keptApp, done, told, keyAfter, appAfter }) {
        staleOne.errors.includes("Confirm it is you") && keptOther
        doneOne.errors == "" && otherAfter == null
        stale.errors.includes("Confirm it is you") && keptKey && keptApp
        done.errors == "" && told.includes("Signed out everywhere; your keys, app passwords and mesh radios are ended")
        keyAfter.thruDate != null
        appAfter.revokedDate != null
    },
})

// Big-Reviews1 6.10 (Joins C2-6): Outside links lists the links in effect the user made, with All those whose issuing permission
// they hold, another user's too, and Revoke ends one; a user who may not issue such a link is refused the revoke, by Mantle's
// own check. The screen is rendered once (qvt); the other lists are find#AccessCapabilities' answers, its own rule
// (mr-mantle AccountingPortals), with the users' permissions
feature("Outside links lists the pay link finance.ar made and ends it; All respects the issuer's organization scope; joe may not", {
    allowMessageErrors: true,
    when() {
        const issued = as("finance.ar", () => sys(() => call("mantle.party.ExternalAccessServices.create#AccessCapability", {
            recordType: "Invoice", recordId: "BOSS_ACCT_AR_FINALIZED", scopes: "InvoicePay" })))
        // An ordinary issuer is limited to their organization. An unscoped Accounting admin can issue across organizations.
        const foreign = sys(() => call("create#mantle.party.ExternalAccessCapability", { organizationPartyId: "ORG_ZIZI_SERVICES",
            partyId: "ORG_ACME", recordType: "Invoice", recordId: "BOSS_SPEC_FOREIGN_INVOICE", scopes: "InvoicePay",
            tokenHash: "spec-foreign-" + ec.user.nowTimestamp, issuerKind: "organization", fromDate: ec.user.nowTimestamp,
            thruDate: new Date(Number(ec.user.nowTimestamp) + 86400000), createdByUserId: "BOSS_ACCT_ADMIN" }))
        const listed = (username, all) => as(username, () => sys(() => Array.from(call("mantle.party.ExternalAccessServices.find#AccessCapabilities",
            { all }).capabilityList || []).map((row) => row.capabilityId)))
        const page = as("finance.ar", () => render("Settings/OutsideLinks"))
        const adminOwn = listed("finance.admin", false)
        const adminAll = listed("finance.admin", true)
        const issuerAll = listed("finance.ar", true)
        const joeAll = listed("joe.developer", true)
        const joe = as("joe.developer", () => post("Settings/OutsideLinks/revokeLink", { capabilityId: issued.capabilityId }))
        const revoked = as("finance.ar", () => post("Settings/OutsideLinks/revokeLink", { capabilityId: issued.capabilityId }))
        const row = one("mantle.party.ExternalAccessCapability", { externalAccessCapabilityId: issued.capabilityId })
        const after = listed("finance.ar", false)
        return { issued, foreign, page, adminOwn, adminAll, issuerAll, joeAll, joe, revoked, row, after }
    },
    then({ issued, foreign, page, adminOwn, adminAll, issuerAll, joeAll, joe, revoked, row, after }) {
        page.status == 200 && page.errors == "" && !page.broken
        page.output.includes("Invoice BOSS_ACCT_AR_FINALIZED")
        page.output.includes("Pay the invoice")
        page.output.includes("Revoke")
        !page.output.includes(issued.token)
        !adminOwn.includes(issued.capabilityId)
        adminAll.includes(issued.capabilityId)
        adminAll.includes(foreign.externalAccessCapabilityId)
        issuerAll.includes(issued.capabilityId)
        !issuerAll.includes(foreign.externalAccessCapabilityId)
        !joeAll.includes(issued.capabilityId)
        joe.errors.includes("PERMISSION_DENIED")
        revoked.errors == ""
        row.revokedDate != null
        row.revokedByUserId == "BOSS_ACCT_AR"
        !after.includes(issued.capabilityId)
    },
})
