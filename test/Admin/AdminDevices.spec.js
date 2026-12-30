// Shared devices in Admin (impl-admin P18; design-admin §6 Devices, §14 shared-device registration; crosscut CX-DEVICE): the
// identity operator makes a display account in Users (NewDisplayAccount), the access administrator registers a device for it
// in Security › Devices for Insights' wall display, and Devices' one qvt render shows the device, its code this once and
// another organization's device only as a count; the code makes one browser the device, which is then refused everything
// outside its route group (Admin, Insights' other screens, its own account's pages), and revoking it in Devices refuses its
// next request; a device's record link (a notice on it: People's clocking kiosk refusals) opens Devices with that device, revoked
// or not, only for one who may read it there and whose groups open the screen (impl-people follow-up 4). The services' rules are
// Mantle's (party/SharedDevices) and the credential's the framework's
// (DeviceCredential, user::device::tests); who may register is AdminAccess's. What a registered display plays is Insights
// P11's (InsightsWallDisplay).
// Run: ./moq test mr-boss --spec Admin/AdminDevices
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {users, outsiders, ids, asUser, system, invoke, page} = lib
const S = "mantle.party.IdentityServices."
const DEVICE = "moqui.security.DeviceCredential"
const find = (entityName, conditions) => ec.entity.find(entityName).condition(conditions).disableAuthz()
const deviceNamed = name => system(() => find(DEVICE, {deviceName: name}).one())
const accountNamed = username => system(() => find("moqui.security.UserAccount", {username}).one())
// a request of a browser at the webroot: with the device cookie it is the device's, whoever is signed in on this thread
function request(path, parameters, method, cookie) {
    let test = ec.screen.makeTest().rootScreen("component://webroot/screen/webroot.xml")
    if (cookie) test = test.header("cookie", "moqui.device=" + cookie)
    const out = test.render(path, parameters || {}, method || "get")
    ec.message.clearErrors()
    return {status: out.status, errors: Array.from(out.errorMessages || []).join("\n"), setCookie: out.header("Set-Cookie")}
}
const outsideRouteGroup = out => out.errors.includes("This device opens only INSIGHTS_PLAYLISTS")
let display
let device
let cookie
let rendered

spec({
    stepwise: true,
    setupSpec() {
        login("john.doe")
        // a device another component's spec left under a name this one uses (Mantle's SharedDevices, when a run puts both
        // on one database) is not this spec's refusal to find
        ec.artifactExecution.disableAuthz()
        ec.entity.find(DEVICE).condition("deviceName", "like", "Spec %").deleteAll()
        ec.artifactExecution.enableAuthz()
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        ec.entity.find(DEVICE).condition("deviceName", "like", "Spec %").deleteAll()
        ec.artifactExecution.enableAuthz()
    }
})

feature("the identity operator makes a display account in Users and the access administrator registers a device for it", {
    when() {
        const account = {displayName: "Spec retail wall", displayOrganizationPartyId: ids.organizationId, displayBundleIdList: "BOSS_INSIGHTS_READ"}
        const out = {}
        // the access administrator opens no Users area; the identity operator makes the account
        asUser(users.access, () => page("Users/Users/createDisplayAccount", account, "html"))
        out.byAccess = accountNamed("display.spec.retail.wall")
        asUser(users.identity, () => page("Users/Users/createDisplayAccount", account, "html"))
        display = accountNamed("display.spec.retail.wall")
        // another organization's display account and its device, made by an instance administrator
        const other = system(() =>
            invoke(S + "create#DisplayAccount", {
                displayName: "Spec services wall",
                organizationPartyId: ids.otherOrganizationId,
                bundleGroupIdList: ["BOSS_INSIGHTS_READ"]
            })
        )
        system(() =>
            invoke(S + "register#SharedDevice", {
                deviceName: "Spec services lobby",
                routeGroupId: "INSIGHTS_PLAYLISTS",
                displayUserId: other.userId,
                parameterValue: "SpecPlaylist",
                issueCode: false
            })
        )
        // one of the access administrator's organization that shows the other one too
        const both = system(() =>
            invoke(S + "create#DisplayAccount", {
                displayName: "Spec shared wall",
                organizationPartyId: ids.organizationId,
                bundleGroupIdList: ["BOSS_INSIGHTS_READ"]
            })
        )
        system(() =>
            invoke("create#mantle.party.PartyRelationship", {
                relationshipTypeEnumId: "PrtMember",
                fromPartyId: both.partyId,
                toPartyId: ids.otherOrganizationId,
                fromDate: Date.now() - 86400000
            })
        )
        const registration = displayUserId => ({
            deviceName: "Spec plant wall",
            newRouteGroupId: "INSIGHTS_PLAYLISTS",
            newParameterValue: "SpecPlaylist",
            displayUserId
        })
        // the configuration administrator opens the Security area and holds no ADMIN_ACCESS_MANAGE; the access administrator
        // is refused Services' display account, and registers Retail's
        asUser(users.configure, () => page("Security/Devices/registerDevice", registration(display?.userId), "html"))
        out.byConfigure = deviceNamed("Spec plant wall")
        asUser(users.access, () => page("Security/Devices/registerDevice", registration(other.userId), "html"))
        out.forOther = deviceNamed("Spec plant wall")
        asUser(users.access, () => page("Security/Devices/registerDevice", registration(display?.userId), "html"))
        device = deviceNamed("Spec plant wall")
        return out
    },
    then({byAccess, byConfigure, forOther}) {
        byAccess == null
        display != null && display.displayAccount == "Y" && display.currentPassword == null && display.emailAddress == null
        byConfigure == null && forOther == null
        // the registration made the code, kept as its hash for the page after the redirect to show once
        device != null && device.registrationCodeHash != null && device.parameterValue == "SpecPlaylist"
        device.registeredByUserId != null && device.displayUserId == display.userId
    }
})

// a second device registered before the page opens does not lose the first one's code, and a HEAD of the page shows no code, so
// it spends none
feature("Devices shows each new device and its code this once, and another organization's device only as a count", {
    when() {
        const registration = {deviceName: "Spec hall wall", newRouteGroupId: "INSIGHTS_PLAYLISTS", newParameterValue: "SpecPlaylist"}
        asUser(users.access, () => page("Security/Devices/registerDevice", {...registration, displayUserId: display.userId}, "html"))
        const admin = ec.screen.makeTest().rootScreen("component://mr-boss/screen/Admin.xml").renderMode("qvt").withStaticData()
        const head = asUser(users.access, () => admin.render("Security/Devices", {lastStandalone: "-2"}, "head").status)
        rendered = asUser(users.access, () => page("Security/Devices"))
        return {
            rendered,
            head,
            left: ec.web?.sessionAttributes?.get("deviceCodesShown") ?? null,
            again: asUser(users.access, () => invoke(S + "reveal#SharedDeviceCode", {deviceId: device.deviceCredentialId})),
            stored: deviceNamed("Spec plant wall")
        }
    },
    then({rendered, head, left, again, stored}) {
        head == 200
        rendered.status == 200
        rendered.errors.length == 0
        rendered.output.includes("DeviceFind") && rendered.output.includes("DeviceList") && rendered.output.includes("RegisterDevice")
        rendered.output.includes("Spec plant wall") && rendered.output.includes("Insights wall display")
        rendered.output.includes("Spec retail wall") && rendered.output.includes("Waiting for its code")
        // the codes, shown at this load and never again
        const codes = rendered.output.match(/[a-z2-9]{4}(-[a-z2-9]{4}){4}/g) || []
        new Set(codes).size == 2
        rendered.output.includes("Registration code for Spec plant wall") && rendered.output.includes("Registration code for Spec hall wall")
        rendered.output.includes("shown only now") && left == null
        again.applied === false && again.reasonCode == "CODE_SHOWN"
        stored.registrationCodeHash != null && !codes.some(code => String(stored.registrationCodeHash).includes(code))
        // Services' device is counted, never named
        !rendered.output.includes("Spec services lobby") && !rendered.output.includes("Spec services wall")
        rendered.output.includes("1 other device(s) belong to organizations you do not administer")
        // a display that shows another's organization too is named, and not offered for a device
        rendered.output.includes("1 display account(s) also show an organization you do not administer") && rendered.output.includes("Spec shared wall")
        !rendered.output.includes("Spec shared wall — ")
    }
})

feature("the code makes one browser the device, which opens nothing outside its route group, until it is revoked in Devices", {
    when() {
        const shown = rendered.output.slice(rendered.output.indexOf("Registration code for Spec plant wall"))
        const code = (shown.match(/[a-z2-9]{4}(-[a-z2-9]{4}){4}/) || [""])[0]
        const out = {redeemed: request("Device/redeem", {code}, "post")}
        cookie = String(out.redeemed.setCookie || "")
            .split(";")[0]
            .replace("moqui.device=", "")
        // redeeming signs out whoever was signed in on the browser's session (this thread's, here)
        login("john.doe")
        out.data = request("apps/Insights/WallDisplay/data", {definitionId: "AnotherPlaylist"}, "get", cookie)
        out.admin = request("apps/Admin/Security/Devices", {}, "get", cookie)
        out.insightsHome = request("apps/Insights/Home", {}, "get", cookie)
        out.account = request("apps/Commons/Notifications", {}, "get", cookie)
        out.editor = request("apps/Insights/Playlists/createPlaylist", {playlistId: "SpecDevicePlaylist"}, "post", cookie)
        out.seen = deviceNamed("Spec plant wall")
        // a link in a row posts the row's group and state as well, and that the page has no group: the answer, for the page drawn in
        // place, has the state the list was limited to and is not limited to the device or its group
        out.answer = asUser(users.access, () =>
            page(
                "Security/Devices/revokeDevice",
                {
                    deviceId: device.deviceCredentialId,
                    routeGroupId: device.routeGroupId,
                    state: "active",
                    moquiPageValues: "deviceId=&routeGroupId="
                },
                "tui"
            )
        )
        out.revoked = deviceNamed("Spec plant wall")
        out.next = request("apps/Insights/WallDisplay/data", {}, "get", cookie)
        return out
    },
    then({redeemed, data, admin, insightsHome, account, editor, seen, answer, revoked, next}) {
        String(redeemed.setCookie).includes("HttpOnly") && cookie.startsWith(device.deviceCredentialId + ".")
        // its route group's transition is not refused it; everything else is, whatever its account may read
        // (admitted, and then decided as the display account, which holds the reader bundle alone and not the launcher's)
        !outsideRouteGroup(data) && data.errors.includes("User " + display.userId + " is not authorized")
        outsideRouteGroup(admin) && outsideRouteGroup(insightsHome) && outsideRouteGroup(account) && outsideRouteGroup(editor)
        seen.redeemedDate != null && seen.lastSeenDate != null
        revoked.revokedDate != null && revoked.revokedByUserId != null
        next.errors.includes("registration was revoked")
        answer.errors.length == 0 && answer.output.includes("Device revoked")
        JSON.parse(answer.output).screenParameters.state == "active"
        !/deviceId|routeGroupId/.test(Object.keys(JSON.parse(answer.output).screenParameters).join())
    }
})

feature("a device's record link opens Devices with it for the access administrator, and nowhere for one who may not open it there", {
    when() {
        // as Commons' notification lists resolve a notice's record, under the Commons root
        const link = (username, deviceId) =>
            asUser(username, () =>
                ec.artifactExecution.runAsUser("component://mr-boss/screen/Commons.xml", () =>
                    invoke("ironstone.commons.PaletteServices.get#RecordLink", {recordEntityName: DEVICE, id: deviceId})
                )
            ).url || null
        const other = deviceNamed("Spec services lobby")
        return {
            access: link(users.access, device.deviceCredentialId),
            // the reader holds no Security area; a BOSS user without Admin; another organization's device
            reader: link(users.reader, device.deviceCredentialId),
            outsider: link(outsiders.warehouseManager, device.deviceCredentialId),
            otherOrganization: link(users.access, other?.deviceCredentialId),
            // the link's list: the one device, revoked as it is
            listed: asUser(users.access, () =>
                invoke(S + "find#SharedDevices", {deviceId: device.deviceCredentialId, includeEnded: true})
            ).deviceList
        }
    },
    then({access, reader, outsider, otherOrganization, listed}) {
        access == "/qapps/Admin/Security/Devices?deviceId=" + encodeURIComponent(device.deviceCredentialId)
        reader == null && outsider == null && otherOrganization == null
        listed.length == 1 && listed[0].deviceId == device.deviceCredentialId && listed[0].state == "revoked"
    }
})
