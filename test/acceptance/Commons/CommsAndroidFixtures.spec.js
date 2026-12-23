// The users and rooms of mr-moqui's Android Comms walk (scripts/android-comms.sh, plans/Testing-Needed.md "Comms on a
// phone" on the emulator): a3.droid, the phone's user (also signed in on a browser as "the desktop"), a3.peer, the other
// person (a browser), a3.third, a second caller (a second browser), and a3.other, a second account in the app on the same
// server (invite links with two accounts). Each has the password below and no second factor; all four are in
// BOSS_USERS and BASIC_COMMS_USERS. The rooms, made by a3.peer with a3.droid in them: "A3 Plain", "A3 Second" and
// "A3 Third" (private, plain: a notification each, the offline catch-up's one per room), "A3 Sealed" (private and end-to-end
// encrypted) and "A3 Invite" (private, plain, a3.droid not in it: its invite link). The passwords, the group memberships
// and a3.droid's place in each of its rooms are set on every run; a room is made only when missing.
// Not demo data: no production load reaches it. The server half of the walk:
//     moqui test ... mr-boss --acceptance --spec CommsAndroidFixtures --serve ...
const PASSWORD = "Copper-quartz-44!"
const USERS = [
    {username: "a3.droid", fullName: "Ann Droid"},
    {username: "a3.peer", fullName: "Pat Peer"},
    {username: "a3.third", fullName: "Tom Third"},
    {username: "a3.other", fullName: "Olly Other"}
]
const ROOMS = [
    {roomName: "A3 Plain", encrypted: false, droid: true},
    {roomName: "A3 Second", encrypted: false, droid: true},
    {roomName: "A3 Third", encrypted: false, droid: true},
    {roomName: "A3 Sealed", encrypted: true, droid: true},
    {roomName: "A3 Invite", encrypted: false, droid: false}
]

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
            {username, newPassword: PASSWORD, newPasswordVerify: PASSWORD, userFullName: fullName, emailAddress: username + "@a3.example.invalid"}).userId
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

spec({
    setupSpec() {
        const ids = Object.fromEntries(USERS.map((user) => [user.username, ensureUser(user.username, user.fullName)]))
        ec.user.internalLoginUser("a3.peer")
        try {
            for (const room of ROOMS) {
                const members = [ids["a3.third"]].concat(room.droid ? [ids["a3.droid"]] : [])
                const existing = sys(() => one("moqui.chat.ChatRoom", {roomName: room.roomName}))
                if (existing == null) {
                    sys(() => call("org.moqui.chat.ChatServices.create#Room", {roomTypeEnumId: "CrtPrivate", roomName: room.roomName,
                        memberUserIdList: members, encrypted: room.encrypted}))
                    continue
                }
                // a3.droid in it again when a run took them out and the database was kept
                for (const userId of members) {
                    const rows = sys(() => ec.entity.find("moqui.chat.ChatRoomMember").condition({chatRoomId: existing.chatRoomId, userId}).list())
                    if (!rows.some((row) => row.leftDate == null)) sys(() => call("org.moqui.chat.ChatServices.add#Member", {chatRoomId: existing.chatRoomId, userId}))
                }
                // and out of "A3 Invite" again when a run joined it by its link
                if (!room.droid) {
                    const rows = sys(() => ec.entity.find("moqui.chat.ChatRoomMember").condition({chatRoomId: existing.chatRoomId, userId: ids["a3.droid"]}).list())
                    if (rows.some((row) => row.leftDate == null)) {
                        sys(() => call("org.moqui.chat.ChatServices.remove#Member", {chatRoomId: existing.chatRoomId, userId: ids["a3.droid"]}))
                    }
                }
            }
        } finally {
            ec.user.logoutUser()
        }
    }
})

feature("the Android Comms walk's users sign in by password and share their rooms", {
    when() {
        return sys(() => {
            const users = USERS.map((user) => one("moqui.security.UserAccount", {username: user.username}))
            const droid = users[0]
            const rooms = ROOMS.map((room) => one("moqui.chat.ChatRoom", {roomName: room.roomName}))
            const droidIn = rooms.map((room) => room != null && ec.entity.find("moqui.chat.ChatRoomMember")
                .condition({chatRoomId: room.chatRoomId, userId: droid.userId}).list().some((row) => row.leftDate == null))
            return {users, rooms, droidIn}
        })
    },
    then({users, rooms, droidIn}) {
        users.every((user) => user != null && user.disabled == "N")
        rooms.every((room) => room != null)
        droidIn.join(",") == ROOMS.map((room) => String(room.droid)).join(",")
    }
})
