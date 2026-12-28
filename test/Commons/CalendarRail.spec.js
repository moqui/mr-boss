// The calendar of a person's household on BOSS's calendar (mr-mantle's service/mantle/work/CalendarRail.js; mr-home plan/design-core-apps.md §3.3):
// Bob Jones works for Bob Jones Consulting and is in Jones Household, whose calendar is shared with its people.
// Run: ./moq test mr-boss --spec CalendarRail
const prefix = "BCRL"
const [HOME, BUSINESS] = [prefix + "_HOME", prefix + "_WORK"]
const HOME_CALENDAR = prefix + "_CALH"
const TEAM_CALENDAR = prefix + "_CALT"
const C = "ironstone.commons.CalendarServices."
const {id, system, make, organization, person, member, as, grant} = ec.resource
    .script("component://mr-mantle/test/party/HouseholdFixture.js")
    .fixture({prefix, artifact: "ironstone.spec.CalendarRail", call, login})
// the shared calendars of the page as Bob has it: name, owner, on or off, and what the page takes as off
function rail(household) {
    return as("BOB", household, () => {
        const {calendarList, defaults} = call(C + "get#CalendarSetup", {ensureDefault: false})
        const row = calendarId => Array.from(calendarList).find(calendar => calendar.calendarId === calendarId)
        const state = calendarId => (row(calendarId).shown ? "on" : "off")
        return {
            home: state(HOME_CALENDAR),
            team: state(TEAM_CALENDAR),
            owner: row(HOME_CALENDAR).ownerName,
            hidden: Array.from(defaults.hiddenCalendarIds).sort().join()
        }
    })
}
const save = (household, hiddenCalendarIds, shownCalendarId = "") =>
    as("BOB", household, () => call(C + "save#CalendarRailState", {hiddenCalendarIds, shownCalendarId}))
const states = ({home, team}) => [home, team].join()

spec({
    stepwise: true,
    setupSpec() {
        system(() => {
            organization(HOME, "Jones Household", true)
            organization(BUSINESS, "Bob Jones Consulting", false)
            make("mantle.party.HouseholdProfile", {organizationPartyId: HOME})
            make("moqui.security.UserGroup", {userGroupId: prefix + "_USERS", description: "Calendar rail users"})
            grant(prefix, prefix + "_USERS", ["MANTLE_USER_ORG", "MANTLE_PRIVATE_CONTACT"])
            person("BOB", BUSINESS, [BUSINESS, HOME])
            member("BOB", HOME, "HmkMember")
            for (const [calendarId, ownerPartyId, calendarName] of [
                [HOME_CALENDAR, HOME, "Household"],
                [TEAM_CALENDAR, BUSINESS, "Team"]
            ]) {
                make("mantle.work.calendar.Calendar", {
                    calendarId,
                    calendarName,
                    calendarKindEnumId: "CalkShared",
                    ownerPartyId,
                    isDefault: "N"
                })
                make("mantle.work.calendar.CalendarShare", {
                    calendarId,
                    userId: id("BOB"),
                    permissionEnumId: "CalpEdit",
                    fromDate: 0
                })
            }
        })
    }
})

feature("the household's calendar is one of a person's at work, by its owner's name and off until they turn it on there", {
    when() {
        const first = rail()
        // a page opened before the calendar was there turns another one off, and on again
        save(undefined, TEAM_CALENDAR)
        const other = rail()
        save(undefined, "", TEAM_CALENDAR)
        const back = rail()
        save(undefined, "", HOME_CALENDAR)
        const on = rail()
        save(undefined, HOME_CALENDAR)
        return {first, other, back, on, off: rail()}
    },
    then(it) {
        states(it.first) == "off,on"
        it.first.owner == "Jones Household"
        it.first.hidden == HOME_CALENDAR
        states(it.other) == "off,off"
        states(it.back) == "off,on"
        states(it.on) == "on,on"
        states(it.off) == "off,on"
    }
})

feature("in the household it is the other way round, and what is off in the one says nothing of the other", {
    when() {
        const home = rail(HOME)
        save(HOME, "", TEAM_CALENDAR)
        return {home, both: rail(HOME), work: rail()}
    },
    then(it) {
        states(it.home) == "on,off"
        states(it.both) == "on,on"
        states(it.work) == "off,on"
    }
})
