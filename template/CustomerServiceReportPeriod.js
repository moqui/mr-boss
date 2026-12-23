// The period of a Customer Service report's find (ServiceLevelCompliance, ResponseTimes, CaseVolumes, ReturnAnalysis): its
// date-period field's <base>_period, _poffset, _pdate, _from and _thru, read as [from, thru) (FindDates.js; a thru day takes in
// that day), and the values the form and the export show. A report always reads a period, and its period follows As of:
// - a named period with no date of its own counts back from the As of day (Last 30 Days: the 30 days through As of);
// - with none of the five, the report's former fromDate and thruDate days (Insights' reportLink; thru inclusive) as _from and
//   _thru;
// - else the default, 30d at defaultOffset (-1: the last 30 days, -3: 90), through the As of day.
// A value that does not read is named in range.invalid, which the screen reports after its find (FindDates.reportInvalid).
// hemp: mr-boss:outline/ServiceReports
const findDates = ec.resource.script("component://mr-boss/template/FindDates.js")
const suffixes = ["_period", "_poffset", "_pdate", "_from", "_thru"]
const text = name => {
    const value = ec.web.parameters[name]
    return value == null ? "" : String(value).trim()
}
function reportPeriod(base, title, defaultOffset) {
    const asOfDay = text("asOf").slice(0, 10) || null
    const invalid = []
    const values = Object.fromEntries(suffixes.map(suffix => [base + suffix, text(base + suffix)]))
    const named = (period, poffset) => {
        try {
            const range = ec.user.getPeriodRange(period, poffset, asOfDay)
            return {from: range ? range[0] : null, thru: range ? range[1] : null, invalid}
        } catch (error) {
            // the period, its offset or the as-of day: name what was given
            invalid.push({field: base + "_period", message: title + ": '" + [period, poffset, asOfDay].filter(Boolean).join(" ") +
                "' is not a valid period"})
            return {from: null, thru: null, invalid}
        }
    }
    let range
    if (suffixes.some(suffix => values[base + suffix])) {
        range =
            values[base + "_period"] && !values[base + "_pdate"] && asOfDay
                ? named(values[base + "_period"], values[base + "_poffset"] || "0")
                : findDates.dateRange(base, title)
    } else if (text("fromDate") || text("thruDate")) {
        values[base + "_from"] = text("fromDate").slice(0, 10)
        values[base + "_thru"] = text("thruDate").slice(0, 10)
        const legacy = ec.user.getPeriodRange(base, {
            [base + "_from"]: values[base + "_from"],
            [base + "_thru"]: values[base + "_thru"]
        })
        range = {from: legacy ? legacy[0] : null, thru: legacy ? legacy[1] : null, invalid}
        for (const [name, end] of [
            ["fromDate", range.from],
            ["thruDate", range.thru]
        ])
            if (text(name) && end == null)
                invalid.push({field: name, message: title + ": '" + text(name) + "' is not a valid date"})
    } else {
        values[base + "_period"] = "30d"
        values[base + "_poffset"] = defaultOffset
        range = named("30d", defaultOffset)
    }
    return {range, values}
}
;({reportPeriod})
