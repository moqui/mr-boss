// The users of mr-moqui's Android MD6 walk (scripts/android-md6.sh, plans/Mobile-Desktop-Exit-Checks.md MD6 on the emulator):
// md6.droid, the phone's user, with a password and twelve single-use codes as a second factor (each of the walk's
// sign-ins in the app uses one), and md6.peer, the other person (a browser, the server's REST), both in BOSS_USERS and
// BASIC_COMMS_USERS, each with a hosted mail account whose sends the server keeps (email-client capture-sends, which the
// walk sets) so a mail is sent with no SMTP server; and their rooms: "MD6 Plain" and "MD6 Second" (private, made by
// md6.peer, so md6.peer may take md6.droid out of one), and "MD6 Sealed" (private and end-to-end encrypted). The codes,
// the passwords, the group memberships and md6.droid's place in each room (a room made with it in, or it put back when a
// run took it out) are set on every run; a room, its Inbox threads or a mail account is made only when missing.
// Not demo data: no production load reaches it. The server half of the walk (each of its two servers):
//     moqui test ... mr-boss --acceptance --spec MobileAndroidFixtures --serve ...
const PASSWORD = "Willow-quartz-45!"
const PHONE = "md6.droid"
const PEER = "md6.peer"
const CODES = Array.from({length: 12}, (_, i) => String(70610001 + i))
const ROOMS = [
    {roomName: "MD6 Plain", encrypted: false},
    {roomName: "MD6 Second", encrypted: false},
    {roomName: "MD6 Sealed", encrypted: true}
]
const MAIL = "org.moqui.mail.EmailClientServices."

const one = (entity, fields) => ec.entity.find(entity).condition(fields).one()
function sys(run) {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return run()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}

function ensureUser(username, fullName) {
    return sys(() => {
        const existing = one("moqui.security.UserAccount", {username})
        const userId = existing != null ? existing.userId : call("org.moqui.impl.UserServices.create#UserAccount",
            {username, newPassword: PASSWORD, newPasswordVerify: PASSWORD, userFullName: fullName, emailAddress: username + "@md6.example.invalid"}).userId
        const account = one("moqui.security.UserAccount", {userId})
        account.setFields({currentPassword: ec.user.hashPassword(PASSWORD), passwordHashType: "argon2", passwordSalt: "", passwordBase64: "N",
            requirePasswordChange: "N", disabled: "N", successiveFailedLogins: 0, disabledDateTime: null}, true, null, null)
        account.update()
        for (const userGroupId of ["BOSS_USERS", "BASIC_COMMS_USERS"]) {
            if (one("moqui.security.UserGroup", {userGroupId}) == null) continue
            if (one("moqui.security.UserGroupMember", {userId, userGroupId}) != null) continue
            const member = ec.entity.makeValue("moqui.security.UserGroupMember")
            member.setFields({userId, userGroupId, fromDate: ec.user.nowTimestamp}, true, null, null)
            member.create()
        }
        return userId
    })
}

// A hosted mail account of the user, made as the user when missing.
function ensureMail(username) {
    const address = username + "@md6.example.invalid"
    if (sys(() => one("moqui.basic.email.EmailAccount", {emailAddress: address})) != null) return
    ec.user.internalLoginUser(username)
    try {
        sys(() => call(MAIL + "create#EmailAccount", {accountKindEnumId: "EakHosted", emailAddress: address, accountName: "MD6 mail",
            smtpHost: "127.0.0.1", smtpPort: "1", smtpStartTls: "N"}))
    } finally {
        ec.user.logoutUser()
    }
}

spec({
    setupSpec() {
        const phoneId = ensureUser(PHONE, "MD6 Droid")
        ensureUser(PEER, "MD6 Peer")
        sys(() => {
            CODES.forEach((code, i) => {
                const factorId = "BOSS_MD6_DROID_" + (i + 1)
                const factor = one("moqui.security.UserAuthcFactor", {factorId}) || ec.entity.makeValue("moqui.security.UserAuthcFactor")
                factor.setFields({factorId, userId: phoneId, factorTypeEnumId: "UafSingleUse", factorOption: ec.user.singleUseCodeHash(code),
                    fromDate: ec.user.nowTimestamp, thruDate: null, needsValidation: "N"}, true, null, null)
                factor.createOrUpdate()
            })
        })
        ensureMail(PHONE)
        ensureMail(PEER)
        // two threads in md6.droid's Inbox from md6.peer, to read (and archive) offline
        sys(() => {
            const account = one("moqui.basic.email.EmailAccount", {emailAddress: PHONE + "@md6.example.invalid"})
            const inbox = one("moqui.basic.email.EmailFolder", {emailAccountId: account.emailAccountId, folderKindEnumId: "EfkInbox"})
            for (const [n, subject] of [[1, "MD6 thread one"], [2, "MD6 thread two"]]) {
                const emailMessageId = "MD6_MAIL_" + n
                if (one("moqui.basic.email.EmailMessage", {emailMessageId}) != null) continue
                const message = ec.entity.makeValue("moqui.basic.email.EmailMessage")
                message.setFields({emailMessageId, rootEmailMessageId: emailMessageId, emailAccountId: account.emailAccountId,
                    emailFolderId: inbox.emailFolderId, statusId: "ES_RECEIVED", fromAddress: PEER + "@md6.example.invalid", fromName: "MD6 Peer",
                    toAddresses: PHONE + "@md6.example.invalid", subject, body: "<p>" + subject + ": read this offline.</p>",
                    contentType: "text/html", snippet: subject + ": read this offline.", messageDate: ec.user.nowTimestamp,
                    receivedDate: ec.user.nowTimestamp, isRead: "N", messageId: "<md6-" + n + "@md6.example.invalid>"}, true, null, null)
                message.create()
            }
        })
        ec.user.internalLoginUser(PEER)
        try {
            for (const room of ROOMS) {
                const existing = sys(() => one("moqui.chat.ChatRoom", {roomName: room.roomName}))
                if (existing != null) {
                    // md6.droid in it again when a run took them out (MD5 check 5 does) and the database was kept
                    const member = sys(() => ec.entity.find("moqui.chat.ChatRoomMember").condition({chatRoomId: existing.chatRoomId, userId: phoneId}).list())
                    if (!member.some((row) => row.leftDate == null)) {
                        sys(() => call("org.moqui.chat.ChatServices.add#Member", {chatRoomId: existing.chatRoomId, userId: phoneId}))
                    }
                    continue
                }
                sys(() => call("org.moqui.chat.ChatServices.create#Room", {roomTypeEnumId: "CrtPrivate", roomName: room.roomName,
                    memberUserIdList: [phoneId], encrypted: room.encrypted}))
            }
        } finally {
            ec.user.logoutUser()
        }
    }
})

feature("the MD6 walk's users sign in, md6.droid with a code, and share their rooms; each has a mail account", {
    when() {
        return sys(() => {
            const phone = one("moqui.security.UserAccount", {username: PHONE})
            const peer = one("moqui.security.UserAccount", {username: PEER})
            const codes = ec.entity.find("moqui.security.UserAuthcFactor").condition({userId: phone.userId, factorTypeEnumId: "UafSingleUse"})
                .list().filter((factor) => factor.thruDate == null).length
            const rooms = ROOMS.map((room) => one("moqui.chat.ChatRoom", {roomName: room.roomName}))
            const members = rooms.map((room) => room == null ? null : ec.entity.find("moqui.chat.ChatRoomMember").condition({chatRoomId: room.chatRoomId, userId: phone.userId}).list().find((row) => row.leftDate == null) || null)
            const mail = [PHONE, PEER].map((username) => one("moqui.basic.email.EmailAccount", {emailAddress: username + "@md6.example.invalid"}))
            return {phone, peer, codes, rooms, members, mail}
        })
    },
    then({phone, peer, codes, rooms, members, mail}) {
        phone.disabled == "N"
        peer != null
        codes >= 12
        rooms.every((room) => room != null)
        members.every((member) => member != null)
        mail.every((account) => account != null)
    }
})
