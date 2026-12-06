// The range of a list's date-period find field for a screen that reads its parameters itself rather than through a
// search form: <name>_period (with _poffset and _pdate), else the days <name>_from and <name>_thru (thru inclusive, so the
// range ends at the start of the next day). A day that does not parse is left out of the range and named in `invalid`,
// with the search form's wording ("Raised: 'x' is not a valid date"); the screen reports it with `reportInvalid` after its
// find has run, since a service is not run while the request has an error.
//
// The parameters are the request's, or a map given as dateRange's third argument: the screen's context (when its actions
// set a default period or take a link's days) or what `withDefault` returns, keyed by the whole names. A third argument
// keyed by suffix instead ({_period: "30d", _poffset: "-3"}, or {_from: day, _thru: day} for the days another screen sent
// under its own names) is the field's defaults: used when the request has none of the five, and put in the context, where
// the field shows them and links carry them.
const suffixes = ["_period", "_poffset", "_pdate", "_from", "_thru"]
function read(map, key) {
    if (map == null) return null
    return typeof map.get === "function" && !(key in map) ? map.get(key) : map[key]
}
function parameter(name, inputs) {
    const value = read(inputs || ec.web.parameters, name)
    return value == null || value === "" ? null : String(value)
}
// defaults are keyed by suffix (_period); an inputs map by whole names
function isDefaults(map) {
    return map != null && typeof map.get !== "function" && Object.keys(map).some(key => key.startsWith("_"))
}
function dateRange(name, title, inputsOrDefaults) {
    const invalid = []
    let value = suffix => parameter(name + suffix, isDefaults(inputsOrDefaults) ? null : inputsOrDefaults)
    if (isDefaults(inputsOrDefaults) && !suffixes.some(suffix => value(suffix) != null)) {
        const given = {}
        for (const suffix of suffixes) {
            const text = inputsOrDefaults[suffix]
            if (text == null || text === "") continue
            given[suffix] = String(text)
            ec.context.put(name + suffix, given[suffix])
        }
        value = suffix => given[suffix] ?? null
    }
    if (value("_period")) {
        // a period, offset or date that does not read is the field's error, not the page's
        try {
            const range = ec.user.getPeriodRange(value("_period"), value("_poffset") || "0", value("_pdate"))
            return {from: range ? range[0] : null, thru: range ? range[1] : null, invalid}
        } catch (error) {
            invalid.push({field: name + "_period", message: title + ": '" + [value("_period"), value("_poffset"), value("_pdate")]
                .filter(Boolean).join(" ") + "' is not a valid period"})
            return {from: null, thru: null, invalid}
        }
    }
    // a day's start in the user's zone; the thru day's next one by the calendar, not 24 hours, so a change of clocks
    // between does not move it
    const day = (suffix, next) => {
        const text = value(suffix)
        if (!text) return null
        const pattern = "yyyy-MM-dd HH:mm:ss.SSS"
        const ymd = /^(\d{4})-(\d\d)-(\d\d)/.exec(text)
        // the day as typed must read (2026-13-01 is refused, not rolled over to a real date), then the next one is made
        const parsed = ymd ? ec.l10n.parseTimestamp(text.substring(0, 10) + " 00:00:00.000", pattern) : null
        if (parsed == null) {
            invalid.push({field: name + suffix, message: title + ": '" + text + "' is not a valid date"})
            return null
        }
        if (!next) return parsed
        const following = new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]) + 1)).toISOString().substring(0, 10)
        return ec.l10n.parseTimestamp(following + " 00:00:00.000", pattern)
    }
    return {from: day("_from", false), thru: day("_thru", true), invalid}
}
// The five parameters of a date-period that always has a range, as a report's does: the request's when it gives any of
// them, else the fallback ({period: "30d", poffset: "-1"} for its default period, or {from, thru} for the days a link
// names, thru inclusive). They are put in the context, so the field shows them and the screen's links carry them.
function withDefault(name, fallback) {
    const given = suffixes.some(suffix => parameter(name + suffix) != null)
    const inputs = {}
    for (const suffix of suffixes) {
        const value = given ? parameter(name + suffix) : (fallback || {})[suffix.substring(1)]
        inputs[name + suffix] = value == null || value === "" ? null : String(value)
        ec.context.put(name + suffix, inputs[name + suffix])
    }
    return inputs
}
// The five parameters of the field as the context holds them (a request's, or the defaults dateRange put there), for a
// link or an export that runs the find again.
function rangeParameters(name) {
    const out = {}
    for (const suffix of suffixes) {
        const text = ec.context.get(name + suffix)
        if (text != null && text !== "") out[name + suffix] = String(text)
    }
    return out
}
// The range in words: its first and last days ("2026-11-01 to 2026-11-30", the thru day the one before the range ends), an
// open end an ellipsis, null for no range.
function rangeText(range) {
    if (!range || (range.from == null && range.thru == null)) return null
    const dayText = value => ec.l10n.format(value, "yyyy-MM-dd")
    return (range.from == null ? "…" : dayText(range.from)) + " to " +
        (range.thru == null ? "…" : dayText(new Date(ec.user.timestampMillis(range.thru) - 1)))
}
function reportInvalid(range) {
    for (const problem of range.invalid) ec.message.addValidationError(null, problem.field, null, problem.message)
}
;({dateRange, withDefault, rangeParameters, rangeText, reportInvalid})
