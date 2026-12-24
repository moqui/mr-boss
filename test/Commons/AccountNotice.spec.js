// What a BOSS user is told about their sign-in (the framework's AccountNotice.js, docs/security/Account-Notices.md of
// mr-moqui): the notice and its mail open Commons Settings Account, where they change it; the notification settings offer the
// reminders of what ends soon, which a user may turn off, and not the notices of a changed detail, which nobody can.
// In-process proof of OWASP ASVS 5.0.0 v5.0.0-6.3.7 and 6.4.5 for this server's own people (docs/ASVS-Matrix.md).
// Run: ./moq test mr-boss --spec AccountNotice
const RELAY = "BOSS_ANOT_RELAY"
const userId = "BOSS_ANOT"
const PAGE = "/qapps/Commons/Settings/Account"
const capture = ec.factory.getTool("MailCapture")

function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try { return run() } finally { if (!wasDisabled) ec.artifactExecution.enableAuthz() }
}
const call = (name, parameters) => {
    const out = ec.service.sync().name(name).parameters(parameters).disableAuthz().call()
    if (ec.message.hasError()) throw new Error(ec.message.getErrorsString())
    return out
}
const mailFrom = (fromAddress, emailServerId) => sys(() => {
    const template = ec.entity.find("moqui.basic.email.EmailTemplate").condition("emailTemplateId", "ACCOUNT_NOTICE").one()
    template.setAll({ fromAddress, emailServerId, webHostName: fromAddress ? "boss.example.test" : "" })
    template.update()
})

spec({
    setupSpec() {
        login("john.doe")
        capture.enable()
        // the mails that specs before this one had kept
        capture.clear()
        sys(() => {
            call("create#moqui.basic.email.EmailServer", { emailServerId: RELAY, smtpHost: "relay.example.test" })
            mailFrom("accounts@example.test", RELAY)
            call("create#moqui.security.UserAccount", { userId, username: "boss.anot", emailAddress: "boss.anot@example.test", disabled: "N",
                currentPassword: "not-a-hash", passwordSetDate: Date.now() - 30 * 86400000 })
            call("create#moqui.security.UserGroupMember", { userGroupId: "BOSS_COMMONS_ADMIN", userId, fromDate: 0 })
        })
    },
    cleanupSpec() {
        capture.reset()
        login("john.doe")
        mailFrom("", "SYSTEM")
    },
})

feature("a user's notice opens Commons Settings Account, and only the reminders are theirs to turn off", {
    when() {
        sys(() => {
            const account = ec.entity.find("moqui.security.UserAccount").condition("userId", userId).one()
            account.set("emailAddress", "boss.moved@example.test")
            account.update()
        })
        ec.factory.waitWorkerPoolEmpty(50)
        const mails = Array.from(capture.getMessages()).map((mail) => ({ to: Array.from(mail.toList).join(","), subject: mail.subject, text: mail.bodyText }))
        const row = sys(() => Array.from(ec.entity.find("moqui.security.user.NotificationMessageByUser").condition({ userId, topic: "AccountSecurity" }).list()))[0]
        const provided = Array.from(ec.resource.getLocationText("component://mr-boss/screen/Commons.xml", false).matchAll(/<notification-topic topic="(\w+)"/g), (match) => match[1])
        const topics = sys(() => call("ironstone.commons.CommonsServices.get#NotificationTopicRows", { providerTopics: provided })).notificationsRows
        return { mails, link: row?.linkText, topics: Array.from(topics).filter((topic) => /^Account(Security|Reminder)$/.test(topic.topic)) }
    },
    then({ mails, link, topics }) {
        mails.map((mail) => mail.to).sort() == ["boss.anot@example.test", "boss.moved@example.test"]
        mails[0].subject == "The email address of your account was changed"
        mails[0].text.includes("https://boss.example.test" + PAGE)
        mails[0].text.includes("https://boss.example.test/Login")
        link == PAGE
        topics.map((topic) => topic.topic) == ["AccountReminder"]
        topics[0].hasEmail == true
    }
})
