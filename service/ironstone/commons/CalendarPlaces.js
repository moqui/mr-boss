// What the screens over Calendar.qvue have their calendars from, each by its own place: the user's own (Commons), a project's,
// the campaigns', the work centers', who is out, the interviews. A screen's transitions and the tools an agent has there
// (CalendarTools.js) answer by the same functions, so both read, refuse and write the same. A function leaves the errors of its
// services in ec.message, as a transition does.
// CC0 plus patent grant.
const SCREENS = 'component://mr-boss/screen/'
const CALENDAR = 'ironstone.commons.CalendarServices.'
const call = (name, parameters) => ec.service.sync().name(name).parameters(parameters || {}).call() || {}
const list = (value) => Array.from(value || [])
const appPaths = ec.resource.script('component://mr-boss/service/ironstone/shared/AppPaths.js')
// the event's own screen, an instance changed on its own by the series and the instance's start, and the link to it that the notices
// of a change have
const at = (id, instanceStart) => ({workEffortId: id, instanceStart: instanceStart || null})
const eventUrl = (id, instanceStart) => appPaths.path('event', at(id, instanceStart))

// The time of an event (a drag): {targetWorkEffortId, message, conflictList, warningList, ...} of mantle.work.EventServices.update#EventOccurrence,
// for whoever may change the event.
function move(p) {
    const id = p.workEffortId || '', scope = p.scope || 'all'
    call(CALENDAR + 'get#EventAccessInfo', {workEffortId: id, need: 'edit'})
    if (ec.message.hasError()) return {}
    return call('mantle.work.EventServices.update#EventOccurrence', {workEffortId: id, instanceStart: p.instanceStart || null, scope,
        start: p.start || null, end: p.end || null, startDate: p.startDate || null, endDate: p.endDate || null,
        keepLength: p.keepLength === true || p.keepLength === 'Y', allDay: p.allDay || null, notify: p.notify || 'N',
        eventUrl: appPaths.stored('event', at(id, scope !== 'all' ? p.instanceStart : null)), allowConflicts: p.allowConflicts === true || p.allowConflicts === 'Y' || p.allowConflicts === 'true'})
}
// what a move warns of (equipment the user could not book any more), as a page's messages
const warnings = (out) => list(out.warningList).map((message) => ({type: 'warning', message}))
// A new event (the quick event): {workEffortId, url, message, warningList}. allOrNone is create#QuickEvent's.
const create = (p) => call(CALENDAR + 'create#QuickEvent', {workEffortName: p.workEffortName || '', start: p.start || '', end: p.end || null, allDay: p.allDay || 'N',
    calendarId: p.calendarId || null, facilityId: p.facilityId || null, attendeePartyIds: p.attendeePartyIds || null, repeat: p.repeat || null,
    reminderMinutes: p.reminderMinutes ?? null, location: p.location || null, description: p.description || null, allOrNone: !!p.allOrNone})
const respond = (p) => call(CALENDAR + 'respond#Invitation', {workEffortId: p.workEffortId || '', response: p.response || '', message: p.message || null})
// an event the user may see, as the popover shows it; null for any other
function summary(workEffortId, instanceStart) {
    const out = call(CALENDAR + 'get#EventSummary', {workEffortId: workEffortId || '', instanceStart: instanceStart || null})
    return !ec.message.hasError() && out.visible ? out.event : null
}

// The last day (yyyy-MM-dd, the user's) an UNTIL lets an event repeat on that starts at startText by the user's clock: the end of
// a day in the zone of the series may be the next morning of the user's, when nothing starts any more.
function untilDay(until, startText) {
    const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(String(until || ''))
    if (!match) return null
    const day = match.slice(1, 4).join('-')
    if (!match[7]) return day
    const wall = ec.l10n.format(new Date(Date.parse(`${day}T${match.slice(4, 7).join(':')}Z`)), 'yyyy-MM-dd HH:mm'), starts = String(startText || '').substring(11, 16)
    if (!starts || wall.substring(11) >= starts) return wall.substring(0, 10)
    const [y, m, d] = wall.substring(0, 10).split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().substring(0, 10)
}

// send#EventInvitations' skippedList in words, a text for each reason: who of an event's people got no invitation, and why
function notInvited(skippedList) {
    const byReason = new Map()
    for (const {partyId, reason} of list(skippedList)) byReason.set(reason, [...(byReason.get(reason) || []), partyId])
    return [...byReason].map(([reason, partyIds]) => ec.resource.expand('Not invited: ${names} (${reason})', '', {reason: ec.l10n.localize(reason),
        names: ec.entity.find('mantle.party.PartyDetail').condition('partyId', 'in', partyIds).list()
            .map((detail) => detail.organizationName || [detail.firstName, detail.lastName].filter(Boolean).join(' ') || detail.partyId).join(', ')}))
}

// Find a time: the hours in which the people (the user too) and the room are free, at most 12, from a day on.
function freeTimes({partyIds, fromDay, dayCount, durationMinutes, facilityId, workingHoursOnly}) {
    const ids = list(partyIds), me = ec.user.userAccount?.partyId
    // a home has no rooms to book and no working hours
    const isHome = !!ec.resource.script('component://mr-mantle/service/mantle/party/Households.js').mode()
    if (me && !ids.includes(me)) ids.unshift(me)
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(fromDay || '')) ? String(fromDay) : ec.l10n.format(ec.user.nowTimestamp, 'yyyy-MM-dd')
    const days = Math.min(14, Math.max(1, Number(dayCount) || 5))
    const startOf = (text) => Number(String(ec.l10n.parseTimestamp(text + ' 00:00:00.000', 'yyyy-MM-dd HH:mm:ss.SSS')))
    const [y, m, d] = day.split('-').map(Number)
    const out = call('mantle.work.EventServices.get#FreeBusy', {partyIdList: ids, facilityIdList: facilityId && !isHome ? [facilityId] : [],
        fromDate: new Date(startOf(day)), thruDate: new Date(startOf(new Date(Date.UTC(y, m - 1, d + days)).toISOString().substring(0, 10))),
        workingHoursOnly: workingHoursOnly && !isHome, durationMinutes: Math.max(15, Number(durationMinutes) || 60), slotMinutes: 30, suggestionLimit: 12})
    return {partyIds: ids, fromDay: day, days, freeBusyList: list(out.freeBusyList), slots: list(out.suggestedSlotList)}
}

const commonsEvents = (p) => {
    const out = call(CALENDAR + 'get#CalendarEvents', {start: p.start, end: p.end, calendarIds: p.calendarIds || '', hiddenCalendarIds: p.hiddenCalendarIds || '',
        showDeclined: !!p.showDeclined, showTasks: !!p.showTasks, projectionIds: p.projectionIds || ''})
    return {eventList: list(out.eventList), skippedCalendarIdList: list(out.skippedCalendarIdList), failedSources: list(out.failedSources)}
}

const projectId = () => ec.context.get('projectTabId') || ''
const projectAccess = (need) => call('mantle.work.ProjectServices.get#ProjectAccess', {workEffortId: projectId(), need})
function projectEvents({start, end}) {
    const out = call('ironstone.projects.PlanningServices.get#ProjectCalendarEvents', {rootWorkEffortId: projectId() || ec.context.get('workEffortId') || '', start: start || '', end: end || ''})
    return {eventList: list(out.eventList), failedSources: list(out.failedSources), skippedCalendarIdList: []}
}
// a new meeting of the project's team, linked to the project
function projectCreate(p) {
    projectAccess('update')
    if (ec.message.hasError()) return {}
    const out = create(p)
    if (!ec.message.hasError()) call('mantle.work.WorkEffortServices.link#WorkEffortRecord', {workEffortId: out.workEffortId,
        recordEntityName: 'mantle.work.effort.WorkEffort', recordId: projectId()})
    return out
}

// the campaign schedule: an event movable by who may change it, every other item read only with its record's link (a send's only
// for who may open SendDetail: placesFor reads the user's capabilities once)
function marketingEvents({start, end}) {
    const out = call('mantle.marketing.MarketingWorkspaceServices.get#CalendarItems', {start: start || '', end: end || ''})
    if (ec.message.hasError()) return {}
    const place = ec.resource.script('component://mr-boss/service/ironstone/marketing/Marketing.js').placesFor(ec.context.get('appRoot'))
    const editable = {}
    const canEdit = (workEffortId) => {
        if (!Object.hasOwn(editable, workEffortId)) {
            const access = call(CALENDAR + 'get#EventAccessInfo', {workEffortId, need: 'check'})
            ec.message.clearErrors()
            editable[workEffortId] = !!access.canEdit
        }
        return editable[workEffortId]
    }
    const eventList = list(out.items).map((item) => {
        const isEvent = item.kind === 'event'
        return {kind: item.kind, key: item.key, title: item.title + (!isEvent && item.stateText ? ' · ' + item.stateText : ''),
            start: item.startText, end: item.endText, allDay: !!item.allDay, statusId: null, done: false,
            workEffortId: isEvent ? item.workEffortId : null, recurring: isEvent && !!item.recurring,
            recurringEventId: isEvent ? item.seriesWorkEffortId : null, instanceStart: isEvent ? item.instanceStart : null,
            location: item.location || null, color: null, freeBusyOnly: false, canEdit: isEvent ? canEdit(item.workEffortId) : false,
            url: place(item.route, item.recordParameter, item.recordId)}
    })
    return {eventList, failedSources: list(out.failedSources), skippedCalendarIdList: []}
}
// only an event of the campaign calendar moves there; a send or any other item is refused
const marketingMoves = (workEffortId) => { call('mantle.marketing.MarketingWorkspaceServices.check#CalendarEvent', {workEffortId: workEffortId || ''}) }

function workCenterEvents({start, end}) {
    const out = call('ironstone.manufacturing.WorkCenterServices.get#ResourceCalendarEvents', {plantId: ec.context.get('manufacturing')?.plantId || null, start: start || '', end: end || ''})
    return {eventList: list(out.eventList), failedSources: list(out.failedSources), skippedCalendarIdList: []}
}

// who is out, and the published shifts of the same people (P14), each a source of its own: one that fails leaves the other
function teamEvents({start, end}) {
    const read = (name) => {
        const out = call(name, {start: start || '', end: end || ''}), failed = ec.message.hasError()
        ec.message.clearErrors()
        return {failed, events: failed ? [] : list(out.eventList)}
    }
    const absences = read('mantle.humanres.LeaveServices.get#TeamAbsences'), shifts = read('mantle.humanres.ScheduleServices.get#TeamShifts')
    const detail = sri.buildUrl('../LeaveRequestDetail').path + '?leaveRequestId='
    return {eventList: absences.events.map((event) => Object.assign({}, event, {url: event.openable ? detail + encodeURIComponent(event.leaveRequestId) : null}))
            .concat(shifts.events.map((event) => Object.assign({}, event, {url: null}))),
        failedSources: (absences.failed ? ['absences'] : []).concat(shifts.failed ? ['shifts'] : []), skippedCalendarIdList: []}
}

// an interview the user attends opens its event, any other its application
function interviewEvents({start, end}) {
    const out = call('mantle.humanres.RecruitingServices.find#Interviews', {start: start || '', end: end || ''}), failed = ec.message.hasError()
    ec.message.clearErrors()
    const eventDetail = sri.buildUrl('EventDetail').path + '?workEffortId='
    const applicant = sri.buildUrl('../ApplicantDetail').path + '?employmentApplicationId='
    return {eventList: failed ? [] : list(out.eventList).map((event) => Object.assign({}, event, {url: event.attends
            ? eventDetail + encodeURIComponent(event.workEffortId) : applicant + encodeURIComponent(event.employmentApplicationId)})),
        failedSources: failed ? ['interviews'] : [], skippedCalendarIdList: []}
}

// By place: events (of days start to end), and what its screen can do: search, summary, create, move (mayMove refuses an item that
// is not its to move) and respond.
const commons = {events: commonsEvents, search: (text, calendarIds) => list(call(CALENDAR + 'search#CalendarEvents', {text, calendarIds}).resultList), summary, create, move, respond}
const project = {events: projectEvents, summary, create: projectCreate, move, respond}
const marketing = {events: marketingEvents, summary, mayMove: marketingMoves, respond,
    move: (p) => { marketingMoves(p.workEffortId); return ec.message.hasError() ? {} : move(p) }}
const workCenters = {events: workCenterEvents}
const team = {events: teamEvents}
const interviews = {events: interviewEvents}
// the place of the screen that runs, for a tool that the screens share
const places = {'Commons/Calendar.xml': commons, 'Projects/Projects/ProjectDetail/Plan/Calendar.xml': project, 'Marketing/Calendar.xml': marketing,
    'Manufacturing/WorkCenters/ResourceCalendar.xml': workCenters, 'People/Time/TeamCalendar.xml': team, 'People/Staffing/InterviewsCalendar.xml': interviews}
const here = () => {
    const at = String(sri.getActiveScreenDef().location)
    return at.startsWith(SCREENS) ? places[at.slice(SCREENS.length)] || null : null
}

;({commons, project, marketing, workCenters, team, interviews, here, warnings, freeTimes, notInvited, untilDay, eventUrl, projectAccess})
