// The range of a list's date-period find field for a screen that reads its parameters itself rather than through a
// search form: <name>_period (with _poffset and _pdate), else the days <name>_from and <name>_thru (thru inclusive, so the
// range ends at the start of the next day). A day that does not parse is left out of the range and named in `invalid`,
// with the search form's wording ("Raised: 'x' is not a valid date"); the screen reports it with `reportInvalid` after its
// find has run, since a service is not run while the request has an error.
// `defaults`, when given, are the field's values for a request that has none of the five: suffix to value, such as
// {_period: "30d", _poffset: "-3"} for the last 90 days of a report, or {_from: day, _thru: day} for the days another
// screen sent under its own names. They are put in the context, where the field shows them and links carry them.
const suffixes = ["_period", "_poffset", "_pdate", "_from", "_thru"]
function parameter(name) {
    const value = ec.web.parameters[name]
    return value == null || value === "" ? null : String(value)
}
function dateRange(name, title, defaults) {
    const invalid = []
    let value = suffix => parameter(name + suffix)
    if (defaults && !suffixes.some(suffix => value(suffix) != null)) {
        const given = {}
        for (const suffix of suffixes) {
            const text = defaults[suffix]
            if (text == null || text === "") continue
            given[suffix] = String(text)
            ec.context.put(name + suffix, given[suffix])
        }
        value = suffix => given[suffix] ?? null
    }
    if (value("_period")) {
        const range = ec.user.getPeriodRange(value("_period"), value("_poffset") || "0", value("_pdate"))
        return {from: range ? range[0] : null, thru: range ? range[1] : null, invalid}
    }
    const day = suffix => {
        const text = value(suffix)
        if (!text) return null
        const parsed = ec.l10n.parseTimestamp(text.substring(0, 10) + " 00:00:00.000", "yyyy-MM-dd HH:mm:ss.SSS")
        if (parsed == null) invalid.push({field: name + suffix, message: title + ": '" + text + "' is not a valid date"})
        return parsed
    }
    const from = day("_from")
    const thruDay = day("_thru")
    return {from, thru: thruDay == null ? null : new Date(Number(String(thruDay)) + 86400000), invalid}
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
;({dateRange, rangeParameters, rangeText, reportInvalid})
