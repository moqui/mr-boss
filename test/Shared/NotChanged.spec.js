// What a user is told of a record that a bulk change could not save (service/ironstone/shared/NotChanged.js): the words of a refusal,
// with the name of the field it is about and without its code or the service it names, and of a fault only that the log has the reason,
// never the text of a database's or a script's error.
// Run: ./moq test mr-boss --spec NotChanged
const LOG_HAS_IT = "It could not be changed: the server's log says why"

// the reason as a bulk change's loop reads it, with the errors of the try apart
function told(work) {
    const {why} = ec.resource.script("component://mr-boss/service/ironstone/shared/NotChanged.js")
    ec.message.pushErrors()
    try {
        work()
        return why("NotChanged.spec")
    } catch (error) {
        return why("NotChanged.spec", error)
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}
const run = (name, parameters) => ec.service.sync().name(name).parameters(parameters).requireNewTransaction(true).disableAuthz().call()

feature("a record that is not changed: a refusal says why, and a fault's text stays in the log", {
    when() {
        login("john.doe")
        const twice = () => run("create#moqui.basic.EnumerationType", {enumTypeId: "WorkType", description: "Again"})
        return {
            done: told(() => {}),
            added: told(() => ec.message.addError("Only a requested allocation is approved")),
            coded: told(() => run("mantle.humanres.PayrollInputServices.decide#Adjustment", {payrollInputId: "NONE_SUCH", decision: "approve"})),
            // as most loops do: what is held is thrown to say it again
            restated: told(() => {
                ec.message.addError("NOT_NOW: Try it tomorrow")
                throw new Error(ec.message.getErrorsString())
            }),
            marked: told(() => {
                throw Object.assign(new Error("NOT_NOW: Try it tomorrow"), ec.message.errorMark("refusal"))
            }),
            // a required field left out, held and thrown again by the service that called
            field: told(() => run("mantle.humanres.PayrollInputServices.decide#Adjustment", {decision: "approve"})),
            fieldRestated: told(() => {
                run("mantle.humanres.PayrollInputServices.decide#Adjustment", {decision: "approve"})
                throw new Error(ec.message.getErrorsString())
            }),
            words: ["SKU: it is used already", "CONFLICT: it is used already", "VALUE_INVALID[sku]: it is used already"].map(text =>
                told(() => ec.message.addError(text))
            ),
            // the framework's own refusal, of a user with no authorization for the service
            notAllowed: told(() => {
                login("joe.developer")
                try {
                    ec.artifactExecution.enableAuthz()
                    ec.service.sync().name("update#moqui.security.UserGroup").parameters({userGroupId: "ADMIN", description: "x"}).call()
                } finally {
                    login("john.doe")
                }
            }),
            database: told(twice),
            databaseRestated: told(() => {
                twice()
                throw new Error(ec.message.getErrorsString())
            }),
            script: told(() => null.nothing),
            left: ec.message.hasError()
        }
    },
    then({done, added, coded, restated, marked, field, fieldRestated, words, notAllowed, database, databaseRestated, script, left}) {
        done == null
        added == "Only a requested allocation is approved"
        coded.includes("available")
        !/^Error|[A-Z]_[A-Z]+:/.test(coded)
        restated == "Try it tomorrow"
        marked == "Try it tomorrow"
        field == "Payroll Input ID: Field cannot be empty"
        fieldRestated == field
        words == ["SKU: it is used already", "it is used already", "it is used already"]
        notAllowed == "You may not do this"
        database == LOG_HAS_IT
        databaseRestated == LOG_HAS_IT
        script == LOG_HAS_IT
        !left
    }
})
