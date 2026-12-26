// The link of a calendar by which anyone reads it without signing in (/cal/<token>), as Settings › Calendars makes, changes and ends it
// (ironstone.commons.CalendarServices get#, store# and end#CalendarLink), over mantle.work.CalendarServices.share#Calendar and
// unshare#Calendar with publish, which ask for manage permission and keep one link for a calendar.
// The link's address is its secret, so it goes to the calendar's owner alone: the person whose calendar it is, or, as an organization
// signs in to nothing, whoever manages an organization's calendar. They alone make or change a link here, as nobody else could give
// its address to anyone. Another manager of a person's calendar sees that a link is there and what it shows, and may end it. The
// address is in no message, log line or notification, and no agent's render of the page has it.
const M = "mantle.work.CalendarServices."
const L = text => ec.l10n.localize(text)
const permissionTexts = {CalpFreeBusy: "Only when you are busy", CalpView: "All the details"}
const format = (millis, pattern) => ec.l10n.format(new Date(millis), pattern)
const millisOf = value => (value == null ? null : Number(ec.user.timestampMillis(value)))

const isLink = share => share.publishToken && !share.userId && !share.userGroupId && !share.partyId
const linkOf = shares => shares.find(isLink) || null
// The calendar's link in effect, from its rows read with manage permission
const currentLink = calendarId =>
    linkOf(
        Array.from(
            ec.entity
                .find("mantle.work.calendar.CalendarShare")
                .condition("calendarId", calendarId)
                .conditionDate("fromDate", "thruDate", null)
                .orderBy("fromDate")
                .list()
        )
    )
const ownsLink = (isOwner, ownerPartyId) =>
    isOwner ||
    (!!ownerPartyId &&
        ec.entity.find("mantle.party.Organization").condition("partyId", ownerPartyId).disableAuthz().one() != null)

// What the page says of a link, without its address
function view(share) {
    const thru = millisOf(share.thruDate)
    return {
        permissionEnumId: share.permissionEnumId,
        permissionText: L(permissionTexts[share.permissionEnumId] || share.permissionEnumId),
        hasPassword: !!share.passwordHash,
        // the last day it opens: the end is the start of the day after
        lastDay: thru == null ? "" : format(thru - 1, "yyyy-MM-dd"),
        sinceText: share.fromDate == null ? "" : format(millisOf(share.fromDate), "MMM d, yyyy"),
        thruText: thru == null ? "" : format(thru - 1, "MMM d, yyyy")
    }
}
// Manage permission on the calendar, or the service's error: null then
function managed(calendarId) {
    const access = ec.service
        .sync()
        .name(M + "check#CalendarAccess")
        .parameters({calendarId, permissionEnumId: "CalpManage"})
        .call()
    return ec.message.hasError() ? null : access
}
function owned(calendarId) {
    const access = managed(calendarId)
    if (!access) return null
    if (ownsLink(access.isOwner, access.calendar?.ownerPartyId)) return access
    ec.message.addError(L("Only the owner of this calendar makes, changes or sees its link. You may end it."))
    return null
}

// The path of the link, for its owner
function get({calendarId}) {
    const access = owned(calendarId)
    const share = access ? currentLink(calendarId) : null
    return {linkPath: share ? "/cal/" + share.publishToken : null}
}
// The end of the link's last day by the user's clock; undefined for a day that is over or none, with an error
function endOf(lastDay) {
    const day = String(lastDay || "").trim()
    if (!day) return null
    const start = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + "T00:00:00Z") : NaN
    const next = Number.isNaN(start) ? "" : new Date(start + 86400000).toISOString().substring(0, 10)
    const end = next ? millisOf(ec.l10n.parseTimestamp(next + " 00:00", "yyyy-MM-dd HH:mm")) : null
    if (end == null) ec.message.addValidationError(null, "lastDay", null, L("Give the last day as a date"), null)
    else if (end <= millisOf(ec.user.nowTimestamp))
        ec.message.addValidationError(null, "lastDay", null, L("That day is over: choose a later one, or none"), null)
    else return end
    return undefined
}
function store({calendarId, permissionEnumId, lastDay, password, removePassword, newAddress}) {
    if (!owned(calendarId)) return {}
    const before = currentLink(calendarId)
    const share = parameters =>
        ec.service
            .sync()
            .name(M + "share#Calendar")
            .parameters({calendarId, publish: true, ...parameters})
            .call()
    if (newAddress) {
        // the link as it is, at a new address: the old one opens nothing from now on
        if (before) share({permissionEnumId: before.permissionEnumId, thruDate: before.thruDate, newToken: true})
        else ec.message.addError(L("This calendar has no link any more: make one"))
        return {made: false}
    }
    const thruDate = endOf(lastDay)
    if (thruDate === undefined) return {}
    const given = password == null || password === "" ? null : String(password)
    if (given && removePassword) {
        ec.message.addValidationError(null, "password", null, L("Give a new password or remove it, not both"), null)
        return {}
    }
    share({permissionEnumId: permissionEnumId || "CalpFreeBusy", thruDate, password: removePassword ? "" : given})
    return {made: !before}
}
function end({calendarId}) {
    if (!managed(calendarId)) return {ended: false}
    const out = ec.service
        .sync()
        .name(M + "unshare#Calendar")
        .parameters({calendarId, publish: true})
        .call()
    return {ended: Number(out?.unsharedCount || 0) > 0}
}

;({linkOf, isLink, view, ownsLink, execute: (operation, parameters) => ({get, store, end})[operation](parameters)})
