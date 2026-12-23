// The users of mr-moqui's Android phone APK walk (scripts/android-phone.sh, plans/Testing-Needed.md "Phone role and
// carrier calls", "SIM texts", "SIM sync" and "Screening and Recents" on the emulator): a4.phone, the phone's user (also
// signed in on a browser as "the desktop", where its synced SIM rooms show and a text is written for the phone to send),
// with the password below and no second factor, in BOSS_USERS and BASIC_COMMS_USERS. Its Blocked list is set on every
// run to the number and the prefix the walk texts and calls from (BLOCKED), and Silence unknown callers is off; the walk
// adds one more number from the desktop, which this takes off again. Its SIM bridges (Texts on the server) are disabled
// on every run, so a run starts with the sync off and turns it on itself.
// Not demo data: no production load reaches it. The server half of the walk:
//     moqui test ... mr-boss --acceptance --spec PhoneAndroidFixtures --serve ...
const PASSWORD = "Cinder-quartz-46!"
const USERNAME = "a4.phone"
const BLOCKED = ["+16505550199", "+1650555077*"]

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
            {username, newPassword: PASSWORD, newPasswordVerify: PASSWORD, userFullName: fullName, emailAddress: username + "@a4.example.invalid"}).userId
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
        const userId = ensureUser(USERNAME, "Ann Phone")
        ec.user.internalLoginUser(USERNAME)
        try {
            // the Blocked list as BLOCKED: what an earlier run added from the desktop taken off
            const screening = sys(() => call("org.moqui.call.CallHandlingServices.get#PhoneScreening", {})) || {}
            for (const entry of screening.blockedList || []) {
                if (!BLOCKED.includes(entry.phoneNumber)) sys(() => call("org.moqui.call.CallHandlingServices.unblock#PhoneNumber", {phoneNumber: entry.phoneNumber}))
            }
            for (const phoneNumber of BLOCKED) sys(() => call("org.moqui.call.CallHandlingServices.block#PhoneNumber", {phoneNumber}))
            sys(() => call("org.moqui.call.CallHandlingServices.update#CallHandlingSetting", {silenceUnknown: false}))
            // an earlier run's SIM bridges disabled: this run's install turns the sync on again
            const bridges = sys(() => ec.entity.find("moqui.chat.ChatBridge").condition({ownerUserId: userId, typeEnumId: "CbtSim"}).list())
            for (const bridge of bridges) {
                if (bridge.statusId === "CbsDisabled") continue
                bridge.set("statusId", "CbsDisabled")
                sys(() => bridge.update())
            }
        } finally {
            ec.user.logoutUser()
        }
    }
})

feature("the Android phone walk's user signs in by password, with its Blocked list and no SIM bridge on", {
    when() {
        return sys(() => {
            const account = one("moqui.security.UserAccount", {username: USERNAME})
            ec.user.internalLoginUser(USERNAME)
            try {
                const screening = call("org.moqui.call.CallHandlingServices.get#PhoneScreening", {}) || {}
                const bridges = ec.entity.find("moqui.chat.ChatBridge").condition({ownerUserId: account.userId, typeEnumId: "CbtSim"}).list()
                return {account, blocked: (screening.blockedList || []).map((entry) => entry.phoneNumber).sort(), silenceUnknown: screening.silenceUnknown,
                    live: bridges.filter((bridge) => bridge.statusId !== "CbsDisabled").length}
            } finally {
                ec.user.logoutUser()
            }
        })
    },
    then({account, blocked, silenceUnknown, live}) {
        account != null && account.disabled == "N"
        blocked.join(",") == BLOCKED.slice().sort().join(",")
        silenceUnknown == false
        live == 0
    }
})
