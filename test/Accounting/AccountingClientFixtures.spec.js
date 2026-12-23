// Browser fixtures persist in the disposable --serve database after server specs finish.
// The browser walks need no external DNS: every style sheet of the default theme is served from this server.
spec({
    setupSpec() {
        login("john.doe")
    }
})
// months of the demo organization with nothing in them, which AccountingQuickClose closes
feature("Accounting browser fixtures have fiscal months to close", {
    when() {
        const disabled = ec.artifactExecution.disableAuthz()
        try {
            for (const month of ["01", "02", "03"])
                call("create#mantle.party.time.TimePeriod", {
                    timePeriodId: "QUICK_CLOSE_" + month,
                    partyId: "BOSS_ACCT_ORG",
                    timePeriodTypeId: "FiscalMonth",
                    periodName: "Quick close " + month,
                    fromDate: `2014-${month}-01`,
                    thruDate: `2014-${month}-28`,
                    isClosed: "N"
                })
            return {
                count: ec.entity.find("mantle.party.time.TimePeriod").condition("timePeriodId", "like", "QUICK_CLOSE_%").count()
            }
        } finally {
            if (!disabled) ec.artifactExecution.enableAuthz()
        }
    },
    then({count}) {
        count == 3
    }
})
feature("Accounting browser fixtures use local theme resources without an external font dependency", {
    when() {
        const disabled = ec.artifactExecution.disableAuthz()
        try {
            const styles = Array.from(
                ec.entity
                    .find("moqui.screen.ScreenThemeResource")
                    .condition({screenThemeId: "DEFAULT_QUASAR", resourceTypeEnumId: "STRT_STYLESHEET"})
                    .list()
            )
                .map(item => String(item.resourceValue || ""))
                .filter(value => value)
            return {styles, remote: styles.filter(value => /^(https?:)?\/\//.test(value))}
        } finally {
            if (!disabled) ec.artifactExecution.enableAuthz()
        }
    },
    then({styles, remote}) {
        remote.length === 0
        styles.includes("/libs/quasar/quasar.prod.css")
        styles.includes("/libs/material-symbols/outlined.css")
        styles.includes("/libs/material-icons/material-icons.css")
    }
})
