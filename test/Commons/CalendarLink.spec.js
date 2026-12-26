// The link by which anyone reads a calendar, made in Settings › Calendars (screen/Commons/Settings/Calendars.xml storeLink, renewLink and
// endLink; ironstone.commons.CalendarServices get#, store# and end#CalendarLink; service/ironstone/commons/CalendarLink.js): the owner
// makes it, with what it shows, a password and a last day, changes it, gives it a new address and ends it, and a visitor reads
// what it says; no message holds its address. Whose it is: another manager of a person's calendar sees that it is there and ends
// it, and is refused its address and a change; who may only edit is refused all of it; whoever manages an organization's calendar
// makes its link; a calendar handed to a new owner has no link until they make one. What the page and an agent's render of it hold is
// CalendarSettings'; the public page PublishedCalendar's; the link's own rules Mantle's CalendarServices'. Standalone, with calendars
// and accounts of its own.
// Run: ./moq test mr-boss --spec CalendarLink
const commons = "component://mr-boss/screen/Commons.xml"
const C = "ironstone.commons.CalendarServices."
const run = String(Date.now()).slice(-7)
const calendars = {}
let organizationId
let userIds

const sys = action => {
    const wasDisabled = ec.artifactExecution.disableAuthz()
    try {
        return action()
    } finally {
        if (!wasDisabled) ec.artifactExecution.enableAuthz()
    }
}
function as(username, action) {
    ec.user.internalLoginUser(username)
    try {
        return action()
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}
// a form of the page sent: its errors and messages
function post(name, parameters) {
    const {errorMessages, output} = ec.screen
        .makeTest()
        .rootScreen(commons)
        .render("Settings/Calendars/" + name, parameters, "post")
    const messages = Array.from(ec.message.getMessageInfos?.() || []).map(info => info.message)
    ec.message.clearAll()
    return {errors: errorMessages.join(" | "), said: messages.join(" | ") + String(output || "")}
}
const settingsOf = calendarId =>
    sys(() => {
        const {mineList, sharedList} = call(C + "get#CalendarSettings", {})
        return Array.from(mineList)
            .concat(Array.from(sharedList))
            .find(calendar => calendar.calendarId === calendarId)
    })
const pathOf = calendarId => sys(() => call(C + "get#CalendarLink", {calendarId})).linkPath
// what a service refuses with, "" when it does not
const refusal = (service, parameters) =>
    sys(() => {
        try {
            ec.service.sync().name(C + service).parameters(parameters).requireNewTransaction(true).call()
            return ec.message.hasError() ? ec.message.getErrorsString() : ""
        } catch (error) {
            return String(error.message)
        } finally {
            ec.message.clearErrors()
        }
    })
// what a visitor who is not signed in reads at the link: its events' titles, or what it says instead
function visit(path, password = null) {
    logout()
    try {
        const token = path.replace("/cal/", "")
        const checked = call(C + "check#PublishedCalendarToken", {token, routeName: "cal"})
        if (!checked.valid) return "not found"
        if (checked.routeContext.expired) return "ended"
        const out = call(C + "get#PublishedCalendar", {token, password, start: "2031-03-01", end: "2031-03-31"})
        return out.needsPassword ? "password" : Array.from(out.eventList).map(event => event.title).join()
    } catch (error) {
        return "refused"
    } finally {
        ec.message.clearErrors()
        login("john.doe")
    }
}

spec({
    setupSpec() {
        login("john.doe")
        sys(() => {
            const make = (entityName, fields) => call("create#" + entityName, fields)
            const account = name => {
                const {partyId} = call("mantle.party.PartyServices.create#Person", {firstName: name, lastName: "Link " + run})
                const username = "cal.link." + name.toLowerCase() + "." + run
                const {userId} = call("mantle.party.PartyServices.create#PartyUserAccount", {
                    partyId,
                    username,
                    emailAddress: username + "@example.com"
                })
                make("moqui.security.UserGroupMember", {userGroupId: "BOSS_USERS", userId, fromDate: 0})
                return {partyId, userId, username}
            }
            const [manager, editor] = [account("Manager"), account("Editor")]
            organizationId = make("mantle.party.Party", {partyTypeEnumId: "PtyOrganization"}).partyId
            make("mantle.party.Organization", {partyId: organizationId, organizationName: "Link Club " + run})
            const calendar = (key, ownerPartyId, shares) => {
                const {calendarId} = make("mantle.work.calendar.Calendar", {
                    calendarName: "Link " + key + " " + run,
                    calendarKindEnumId: "CalkShared",
                    ownerPartyId,
                    createdDate: ec.user.nowTimestamp
                })
                for (const [who, permissionEnumId] of shares)
                    make("mantle.work.calendar.CalendarShare", {calendarId, userId: who.userId, permissionEnumId, fromDate: 0})
                calendars[key] = calendarId
            }
            calendar("own", ec.user.userAccount.partyId, [[manager, "CalpManage"], [editor, "CalpEdit"]])
            calendar("club", organizationId, [[manager, "CalpManage"], [editor, "CalpEdit"]])
            calendar("handed", ec.user.userAccount.partyId, [])
            make("mantle.party.PartyRelationship", {
                relationshipTypeEnumId: "PrtMember",
                fromPartyId: editor.partyId,
                toPartyId: organizationId,
                fromDate: 0
            })
            userIds = {manager: manager.userId, editor: editor.userId}
            calendars.manager = manager.username
            calendars.editor = editor.username
            call("mantle.work.EventServices.create#Event", {
                calendarId: calendars.own,
                workEffortName: "Choir practice",
                estimatedStartDate: Date.UTC(2031, 2, 12, 17),
                estimatedCompletionDate: Date.UTC(2031, 2, 12, 18)
            })
        })
    },
    cleanup() {
        ec.message.clearErrors()
        login("john.doe")
    }
})

feature("the owner makes a calendar's link, changes it, gives it a new address and ends it, and a visitor reads what it says", {
    when() {
        const calendarId = calendars.own
        const out = {before: settingsOf(calendarId).link}
        // nothing chosen shows the least
        const made = post("storeLink", {calendarId})
        const first = pathOf(calendarId)
        out.made = {errors: made.errors, said: made.said, token: first.replace("/cal/", ""), listed: settingsOf(calendarId)}
        out.busy = visit(first)
        const changed = post("storeLink", {calendarId, permissionEnumId: "CalpView", lastDay: "2031-12-31", linkPassword: "open sesame"})
        out.changed = [changed.errors, pathOf(calendarId) === first, visit(first), visit(first, "open sesame")].join("|")
        out.link = settingsOf(calendarId).link
        // the password stays when none is given
        post("storeLink", {calendarId, permissionEnumId: "CalpView", lastDay: "2031-12-31"})
        out.kept = visit(first)
        const renewed = post("renewLink", {calendarId})
        const second = pathOf(calendarId)
        out.renewed = [renewed.errors, second !== first, visit(first), visit(second, "open sesame"), renewed.said.includes("a new address") && !renewed.said.includes(second.replace("/cal/", ""))].join("|")
        out.stillTo = settingsOf(calendarId).link.lastDay
        post("storeLink", {calendarId, permissionEnumId: "CalpView", removePassword: "Y"})
        out.open = [visit(second), settingsOf(calendarId).link.lastDay].join("|")
        const over = post("storeLink", {calendarId, permissionEnumId: "CalpView", lastDay: "2020-01-01"})
        out.over = over.errors
        out.unchanged = visit(second)
        out.ended = [post("endLink", {calendarId}).errors, visit(second), settingsOf(calendarId).link].join("|")
        return out
    },
    then(out) {
        out.before == null
        out.made.errors === ""
        // it says the link is there, not where
        out.made.said.includes("The link is made") && !out.made.said.includes(out.made.token)
        out.made.listed.link.permissionEnumId === "CalpFreeBusy" && out.made.listed.mayPublish
        out.made.listed.sharedWithText.includes("anyone with its link")
        out.busy === "Busy"
        out.changed === "|true|password|Choir practice"
        out.link.hasPassword && out.link.lastDay === "2031-12-31"
        out.kept === "password"
        out.renewed === "|true|not found|Choir practice|true"
        out.stillTo === "2031-12-31"
        out.open === "Choir practice|"
        out.over.includes("That day is over")
        out.unchanged === "Choir practice"
        out.ended === "|ended|"
    }
})

feature("another manager of a person's calendar sees its link and ends it, without its address or a change; an editor has no part in it", {
    when() {
        const calendarId = calendars.own
        // one a program made
        sys(() => call("mantle.work.CalendarServices.share#Calendar", {calendarId, publish: true, permissionEnumId: "CalpView"}))
        const token = pathOf(calendarId).replace("/cal/", "")
        const asManager = as(calendars.manager, () => {
            const seen = settingsOf(calendarId)
            return {
                seen,
                hidden: !JSON.stringify(seen).includes(token),
                address: refusal("get#CalendarLink", {calendarId}),
                change: refusal("store#CalendarLink", {calendarId, permissionEnumId: "CalpView"})
            }
        })
        const asEditor = as(calendars.editor, () => ({
            link: settingsOf(calendarId).link,
            address: refusal("get#CalendarLink", {calendarId}),
            change: refusal("store#CalendarLink", {calendarId, permissionEnumId: "CalpView"}),
            end: refusal("end#CalendarLink", {calendarId})
        }))
        const ends = as(calendars.manager, () => sys(() => call(C + "end#CalendarLink", {calendarId})).ended)
        return {asManager, asEditor, ends, after: visit("/cal/" + token)}
    },
    then({asManager, asEditor, ends, after}) {
        asManager.seen.link.permissionEnumId === "CalpView" && !asManager.seen.mayPublish
        asManager.hidden
        asManager.address.includes("Only the owner of this calendar")
        asManager.change.includes("Only the owner of this calendar")
        asEditor.link == null
        ;[asEditor.address, asEditor.change, asEditor.end].every(message => message.includes("You need permission to manage"))
        ends === true
        after === "ended"
    }
})

feature("whoever manages an organization's calendar makes its link, as the organization itself signs in to nothing", {
    when() {
        const calendarId = calendars.club
        return as(calendars.manager, () => {
            const made = sys(() => call(C + "store#CalendarLink", {calendarId, permissionEnumId: "CalpView"})).made
            return {made, path: pathOf(calendarId), may: settingsOf(calendarId).mayPublish}
        })
    },
    then({made, path, may}) {
        made === true && may
        /^\/cal\/[A-Za-z0-9_-]{40}$/.test(path)
    }
})

feature("a calendar handed to a new owner has no link in their Settings, and they can make one", {
    when() {
        // a person's own calendar, and one an organization owns, whose manager made a link above
        const handOn = (calendarId, username, toUserId) => {
            const make = () => sys(() => call(C + "store#CalendarLink", {calendarId, permissionEnumId: "CalpView"}))
            const from = as(username, () => {
                make()
                const linked = !!settingsOf(calendarId).link
                const out = sys(() =>
                    call("mantle.work.CalendarServices.transfer#CalendarOwner", {calendarId, fromUserId: ec.user.userId, toUserId})
                )
                return {linked, transferred: out.transferred, note: out.note}
            })
            const newOwner = toUserId === userIds.manager ? calendars.manager : calendars.editor
            const to = as(newOwner, () => {
                const before = settingsOf(calendarId)
                make()
                return {link: before.link, may: before.mayPublish, made: !!settingsOf(calendarId).link}
            })
            return {from, to}
        }
        const own = handOn(calendars.handed, "john.doe", userIds.manager)
        const club = handOn(calendars.club, calendars.manager, userIds.editor)
        return {own, club}
    },
    then({own, club}) {
        own.from.linked && own.from.transferred
        own.from.note.includes("The new owner can make a new one")
        own.to.link == null && own.to.may && own.to.made
        club.from.linked && club.from.transferred
        club.to.link == null && club.to.may && club.to.made
    }
})
