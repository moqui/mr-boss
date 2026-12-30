// Instance settings, localization and reference data in Admin (impl-admin P8; design-admin §7 InstanceSettings, Localization and
// ReferenceData): InstanceSettings' one qvt render as Biziwork Retail's configuration administrator (the instance preferences
// with their values and sources, the deployment values with their restart effect); a preference and a translation changed
// through the screens' transitions by the configuration administrator, who is not an instance administrator, an unregistered
// key and a dropped placeholder refused with their reasons; the administrative reader, without ADMIN_SETTINGS_VIEW, opens
// neither screen; ReferenceData links a kind's owner only for a viewer the owner's screen opens to. InstanceSettings and
// Localization are over the framework's System › Settings screens (mr-moqui plans/archive/Admin-Screens-Down.md): a transition of
// Localization's instance administrator's part (a stored row created or deleted directly) is not on Admin's route, for the
// configuration administrator and for ADMIN. The framework's rules (types, limits, revisions, secrets, label targets) are
// the framework's AdminConfiguration spec. An entry of the settings index that Admin takes over from the framework is seed data,
// as the framework's is, so a seed load of an upgrade leaves it Admin's.
// Run: ./moq test mr-boss --spec AdminSettings
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {users, asUser, invoke, page} = lib
const {webPage} = ec.resource.script("component://mr-boss/test/LinksLib.js")
const C = "org.moqui.admin.ConfigurationServices."
const original = "Spec settings ${count} open"
const directOriginal = "Spec settings created directly"
const preference = key => lib.system(() => invoke(C + "get#InstancePreference", {settingKey: key}))
const translation = () =>
    lib.system(() => ec.entity.find("moqui.basic.LocalizedMessage").condition({original, locale: "es"}).disableAuthz().one())

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        ec.entity.find("moqui.server.InstancePreference").condition({settingKey: "instance.displayName"}).deleteAll()
        ec.entity.find("moqui.basic.LocalizedMessage").condition({original}).deleteAll()
        ec.entity.find("moqui.basic.LocalizedMessage").condition({original: directOriginal}).deleteAll()
        ec.artifactExecution.enableAuthz()
    }
})

feature("InstanceSettings shows the configuration administrator the preferences and where each value comes from", {
    when() {
        return asUser(users.configure, () => page("Settings/InstanceSettings"))
    },
    then({status, output, errors}) {
        status == 200
        errors.length == 0
        output.includes("Instance name") && output.includes("Default time zone")
        output.includes("New-device sign-in window") && output.includes("Group recipient ceiling")
        // the ceiling's default, and a deployment value with its key and restart effect
        output.includes("200") && output.includes("Default")
        output.includes("instance@default-time-zone") && output.includes("After a restart") && output.includes("In the deployment")
        // the conf itself is an instance administrator's
        !output.includes("Open the conf")
    }
})

feature("the configuration administrator changes a preference and a translation; the reader opens neither screen", {
    when() {
        // the System screen's own transitions for an instance administrator (a stored row created or deleted directly, with
        // no placeholder check) are not taken in here, so they do not exist on Admin's route: for the configuration
        // administrator, whose area grant is an inheritable always-allow, and for ADMIN
        const directRows = () =>
            lib.system(
                () =>
                    ec.entity
                        .find("moqui.basic.LocalizedMessage")
                        .condition({original: directOriginal})
                        .disableAuthz()
                        .list().length
            )
        const direct = () => {
            for (const user of [users.configure, users.system])
                asUser(user, () => {
                    page(
                        "Settings/Localization/createLocalizedMessage",
                        {original: directOriginal, newLocale: "es", localized: "Creado directamente"},
                        "html"
                    )
                    page("Settings/Localization/deleteLocalizedMessage", {original, locale: "es"}, "html")
                })
            return directRows()
        }
        const store = () =>
            page(
                "Settings/InstanceSettings/storePreference",
                {settingKey: "instance.displayName", value: "Biziwork", reason: "Spec"},
                "html"
            )
        return {
            // a change of a setting asks for a recent sign-in, which the login of asUser is
            asked: asUser(users.configure, () => {
                signedInAgo(6)
                return store()
            }),
            unasked: preference("instance.displayName").value,
            stored: asUser(users.configure, store),
            name: preference("instance.displayName").value,
            unregistered: asUser(users.configure, () =>
                page("Settings/InstanceSettings/storePreference", {settingKey: "instance.unknown", value: "x"}, "html")
            ),
            unknownRows: lib.system(
                () =>
                    ec.entity
                        .find("moqui.server.InstancePreference")
                        .condition({settingKey: "instance.unknown"})
                        .disableAuthz()
                        .list().length
            ),
            dropped: asUser(users.configure, () =>
                page(
                    "Settings/Localization/storeMessage",
                    {original, translationLocale: "es", localized: "Ajustes abiertos"},
                    "html"
                )
            ),
            droppedRow: translation(),
            translated: asUser(users.configure, () =>
                page(
                    "Settings/Localization/storeMessage",
                    {original, translationLocale: "es", localized: "${count} ajustes abiertos"},
                    "html"
                )
            ),
            row: translation(),
            list: asUser(users.configure, () => page("Settings/Localization", {locale: "es", text: "spec settings"}, "html")),
            reader: asUser(users.reader, () => page("Settings/InstanceSettings", {}, "html")),
            readerStore: asUser(users.reader, () =>
                page("Settings/InstanceSettings/storePreference", {settingKey: "instance.displayName", value: "Reader"}, "html")
            ),
            readerLocalization: asUser(users.reader, () => page("Settings/Localization", {}, "html")),
            after: preference("instance.displayName").value,
            directRows: direct(),
            keptRow: translation()
        }
    },
    then({
        asked,
        unasked,
        stored,
        name,
        unregistered,
        unknownRows,
        dropped,
        droppedRow,
        translated,
        row,
        list,
        reader,
        readerStore,
        readerLocalization,
        after,
        directRows,
        keptRow
    }) {
        asked.errors.join(" ").includes("Confirm it is you") && unasked != "Biziwork"
        stored.errors.length == 0 && name == "Biziwork"
        // refused with its reason, nothing written
        unregistered.errors.length == 0 && unknownRows == 0
        droppedRow == null
        translated.errors.length == 0 && row.localized == "${count} ajustes abiertos"
        list.errors.length == 0 && list.output.includes("ajustes abiertos") && list.output.includes("Change")
        reader.status != 200 || reader.errors.length > 0
        readerLocalization.status != 200 || readerLocalization.errors.length > 0
        after == "Biziwork"
        // nothing created and nothing deleted directly through Admin
        directRows == 0 && keptRow != null
    }
})

feature("ReferenceData links a kind to its owner only for a viewer the owner's screen opens to", {
    when() {
        return {
            // from the webroot, so that the owner's //Products path resolves as it does in the shell
            system: asUser(users.system, () => webPage("Admin", "Settings/ReferenceData", {}, "html")),
            // the screen's list is the settings index's Reference data group: what it gives the configuration administrator
            configure: asUser(users.configure, () =>
                Array.from(
                    invoke("org.moqui.admin.ReadinessServices.find#Settings", {settingsGroupEnumId: "AdmSgReference"}).entries ||
                        []
                ).map(entry => entry.settingsKey)
            )
        }
    },
    then({system, configure}) {
        system.errors.length == 0 && system.output.includes("Units of measure")
        // the owner's screen is a screen link the resolver gives, not a literal /qapps URL
        system.output.includes('href="/apps/Products/Units') && !system.output.includes("/qapps/Products/Units")
        system.output.includes("Currencies") && system.output.includes("Status flows")
        // an Admin user in no Products or Tools group is given neither kind
        !configure.includes("reference.units") && !configure.includes("reference.statusFlows")
    }
})

feature("an entry of the settings index that Admin takes over from the framework is seed data too", {
    expect() {
        const keys = text => Array.from(text.matchAll(/settingsKey="([^"]+)"/g), found => found[1])
        const theirs = new Set(keys(String(ec.resource.getLocationText("component://framework/data/AdminConfigurationData.xml"))))
        const files = Array.from(ec.resource.getLocationReference("component://mr-boss/data").getDirectoryEntries())
            .filter(file => String(file.location).endsWith(".xml"))
            .map(file => String(ec.resource.getLocationText(file.location)))
        const taken = seed =>
            files
                .filter(text => /<entity-facade-xml[^>]* type="seed"/.test(text) === seed)
                .flatMap(keys)
                .filter(key => theirs.has(key))
        taken(true).includes("admin.localization")
        taken(false).length == 0
    }
})
