// OWASP ASVS 5.0.0, BOSS's in-process proofs (docs/ASVS-Matrix.md, V1 and V5): rules of the Mantle services BOSS's screens
// call, and of the screens' source, that a client cannot see, run here on the server. The black-box proofs are in test/proofs.
// Run: ./moq test mr-boss --spec InProcessProofs
const lib = ec.resource.script("component://mr-boss/test/Commerce/CommerceSpecLib.js")
const { ids, users, asUser, system, refusal } = lib

spec({
    setupSpec() {
        login("john.doe")
    },
})

// A call in its own transaction: its result, or its refusal's text.
const run = (service, parameters) => {
    ec.message.pushErrors()
    try {
        const out = ec.service.sync().name(service).parameters(parameters).requireNewTransaction(true).call() || {}
        return Object.assign({}, out, { error: ec.message.hasError() ? ec.message.getErrorsString() : "" })
    } catch (error) {
        return { error: String(error.message || error) }
    } finally {
        ec.message.clearErrors()
        ec.message.popErrors()
    }
}

// Data put into a regular expression is escaped first (`[.*+?^${}()|[\]\\]` each taken as itself), where a request's or a
// record's text is put into one: a catalog import's number grouping (Products' import, mantle/product/CatalogImport.js
// numeric, the group "." of a 1.234,5 format) and the tracking pattern Warehouse and Manufacturing generate lot and serial
// numbers from (mantle/shipment/Receiving.js patternParts, a pattern whose text holds "."). Unescaped, the grouping "." would
// take any character (1.2345678 read as 12345678), and the pattern's "." would count another lot's number toward the
// sequence (BP…009XA read as the 9th of BP…{seq:3}.A).
// The control: a number grouped as the format says is read, and the sequence goes on after the lot that is the pattern's.
// Does not prove: the third such site, a case's personal data redacted from a knowledge article (mantle/request/Knowledge.js
// redact, through create#ArticleFromCase), nor the patterns administrators write as patterns by design (artifact names,
// a setting's validRegexp).
feature("v5.0.0-1.2.9: a grouping mark or a lot pattern's text is matched as itself, never as a pattern", {
    when() {
        const imports = ec.resource.script("component://mr-mantle/service/mantle/product/CatalogImport.js")
        const format = { group: ".", decimal: "," }
        const number = (value) => {
            try {
                return imports.numeric(value, format)
            } catch (error) {
                return `refused: ${error.message}`
            }
        }
        const run6 = String(100000 + Math.floor(Math.random() * 900000))
        const prefix = `BP${run6}`
        const product = system(() => ec.entity.find("mantle.product.Product").selectField("productId").orderBy("productId").limit(1)
            .disableAuthz().list()[0]?.productId)
        const lots = [`${prefix}004.A`, `${prefix}009XA`].map((lotNumber, index) => {
            const lotId = `${prefix}_${index}`
            system(() => {
                const row = ec.entity.makeValue("mantle.product.asset.Lot")
                row.setFields({ lotId, lotNumber }, true, null, null)
                row.create()
            })
            return lotId
        })
        // as Warehouse's receiver, whom the service's own permission check (STOCK_RECEIVE) admits; artifact authorization is
        // the screen's, which this call has no screen for
        const generated = asUser("warehouse.receive", () => run("mantle.shipment.WarehouseTaskServices.generate#TrackingIdentities",
            { trackingKind: "lot", productId: product, count: 1, pattern: `${prefix}{seq:3}.A` }), false)
        system(() => ec.entity.find("mantle.product.asset.Lot").condition("lotId", "in", lots).disableAuthz().deleteAll())
        return { grouped: number("12.345.678,9"), ungrouped: number("1.2345678"), prefix, product, generated }
    },
    then({ grouped, ungrouped, prefix, product, generated }) {
        // the control: grouped by threes as the format says
        grouped == "12345678.9"
        ungrouped == "refused: Number grouping does not match the selected format"
        product != null
        generated.error == ""
        // the control: the next lot after the one the pattern made
        generated.identityRows[0].value == `${prefix}005.A`
    },
})

// The archive BOSS expands, a Commerce theme package (Website › Themes › Import, mantle.public.ThemeServices.import#Theme,
// ThemeAuthoring.js archiveFiles), is held to the package's bounds (Themes.js packageLimits: 8 MB, 300 files) before a file of
// it is written: the framework reads the archive through first (ec.resource.extractArchive), and refuses one whose file
// grows past 8 MB or that has a 301st file, so neither leaves a folder. The manifest (theme.json) names the Liquid engine,
// which the import refuses once it has read it, so no theme is made: a package of 300 files with it is read (the control).
// Does not prove: the framework's own expansions (a spreadsheet's or a document's text), which the framework's row covers.
feature("v5.0.0-5.2.3: a theme package expands within its byte and file bounds", {
    when() {
        const dir = `runtime://tmp/boss-proof-archive-${ec.user.randomString(12)}`
        const made = []
        const put = (name, text) => {
            ec.resource.getLocationReference(`${dir}/${name}`).putText(text)
            made.push(`${dir}/${name}`)
            return `${dir}/${name}`
        }
        const manifest = put("theme.json", JSON.stringify({ schemaVersion: 1, name: "Archive proof", engine: "liquid" }))
        const css = put("a.css", "body { color: #222; }")
        const big = put("big.css", "/* proof */".padEnd(9 * 1024 * 1024, " "))
        const styles = Array.from({ length: 300 }, (_, i) => ({ path: `assets/a${i}.css`, location: css }))
        const archive = (name, entries) => {
            ec.resource.writeTarGz(`${dir}/${name}`, entries)
            made.push(`${dir}/${name}`)
            return `${dir}/${name}`
        }
        const control = archive("control.tar.gz", [{ path: "theme.json", location: manifest }].concat(styles.slice(1)))
        const tooMany = archive("many.tar.gz", styles.concat([{ path: "theme.json", location: manifest }]))
        const tooBig = archive("big.tar.gz", [{ path: "theme.json", location: manifest }, { path: "assets/big.css", location: big }])
        const themes = () => system(() => ec.entity.find("mantle.public.PublicTheme").condition("productStoreId", ids.storeId).disableAuthz().count())
        // the directories the import expands into: archiveFiles' own removal leaves a directory that holds files (its delete
        // is not recursive), so the proof removes what its imports left
        const expansions = () => {
            const ref = ec.resource.getLocationReference("runtime://tmp/theme-import")
            return ref.getExists() ? Array.from(ref.getDirectoryEntries() ?? []).map((entry) => entry.getLocation()) : []
        }
        const remove = (ref) => {
            if (ref.isDirectory()) for (const child of Array.from(ref.getDirectoryEntries() ?? [])) remove(child)
            ref.delete()
        }
        const before = { themes: themes(), expansions: expansions() }
        // as Commerce's designer, whom the service's own check (COMMERCE_THEME_EDIT, the store's scope) admits; artifact
        // authorization is the Themes screen's, which this call has no screen for
        const tried = (packageFile) => asUser(users.designer, () =>
            refusal("mantle.public.ThemeServices.import#Theme", { productStoreId: ids.storeId, packageFile }), false)
        const result = { tooMany: tried(tooMany), tooBig: tried(tooBig), refusedLeft: expansions().length }
        result.control = tried(control)
        const bytes = { control: ec.resource.getLocationReference(control).getSize(), tooBig: ec.resource.getLocationReference(tooBig).getSize() }
        for (const location of made.concat([dir])) ec.resource.getLocationReference(location).delete()
        for (const location of expansions().filter((location) => !before.expansions.includes(location)))
            remove(ec.resource.getLocationReference(location))
        return Object.assign(result, { before, bytes, after: { themes: themes() } })
    },
    then({ control, tooMany, tooBig, refusedLeft, before, bytes, after }) {
        // the control: within the bounds the manifest is read, and its engine refused
        control.includes("Liquid themes are not supported")
        tooMany.includes("it has more than 300 files")
        tooBig.includes("passes the size limit")
        // and neither wrote a file
        refusedLeft == before.expansions.length
        // the package that grows past 8 MB is a few kilobytes
        bytes.tooBig < 100000
        after.themes == before.themes
    },
})

// An inline <text> of a screen or a screen template is written into the page as it is, so each value in it is encoded where
// it is put: with WebUtilities.encodeHtml (or encodeHtmlJsSafe) in text and attributes, encodeURIComponent in a link. The
// widgets and the macros encode by themselves. This reads every html, html-print, qvt and vuet text of mr-boss for an
// expression that does neither and is not one of: a name that says it is markup a script built (…Html, …Svg, printBody, the
// kiosk's and the door's page parts), a color, an icon, a class, a number, a translation, or a choice of fixed words.
// The control: the reader finds the expression in a text written without the encoding, and takes the same one with it.
// Does not prove: that a …Html value's own script encodes what it puts in (Commons HomeHtml and the like have their tests),
// nor the .fancy templates and .qvue islands.
const TEXTS = /<text(?=\s)[^>]*\btype="([^"]*)"[^>]*>([^]*?)<\/text>/g
const ENCODED = /encodeHtml|encodeURIComponent|cleanHtml|JSON\.stringify/
const LITERALS = String.raw`(?:'[^'<]*'|\d+)`
const SAFE = [
    /^[\w.]*(?:Html|Svg|\.svg|printBody|diff\.html|safeBody)(?: \|\| '')?$/,
    /^html\(.*\)$/,
    /^(?:kiosk|door)(?:Lang|Title|Head|Island|Scripts)$/,
    // a color, an icon, a class, a number; a map's color of a status id
    /^[\w.]*(?:[cC]olor|[cC]olorName|[iI]con|Class|Attr|\.length|\.count|Px|Percent|Done|Open|Items|Count|Value|Hours|fromDate|Counts|Colors)$/,
    /^\w+Colors\[[\w.]+\] \|\| '[\w-]+'$/,
    /^ec\.l10n\.localize\((?:'[^']*'|printLinkText)\)$/,
    /\/ 100$/,
    new RegExp(`^[^?]+\\? ${LITERALS} : ${LITERALS}$`),
]
// Markup of fixed words and numbers written in the expression itself, as read: the file and how the expression starts.
const READ = [
    "BillDetail.xml: holds.openHoldCount ? '<q-chip",
    "InvoiceMatch.xml: holds ? '<q-chip",
    "PurchasingInvoiceDetail.xml: pb.held ? '<q-chip",
    "Notifications.xml: notificationsUnread ? '<q-badge",
    "Notifications.xml: updatesUnread ? '<q-badge",
    "MergeRequests.xml: commentCount ? '<span",
    "List.xml: subProjectCount && !subProjectsOn ? ",
    "Overview.xml: timeBudget.hasBudget ? '<div",
    "Training.xml: isTrainer ? '<q-chip",
    // the table of the server's diff, which escapes the page's text (KnowledgeServices.get#PageCompare)
    "PageVersions.xml: pageChange.html",
]
// The expressions of a text, each ${...} to its own closing brace.
const expressionsOf = (text) => {
    const found = []
    for (let from = text.indexOf("${"); from >= 0; from = text.indexOf("${", from)) {
        let at = from + 2, depth = 1, quote = null
        for (; at < text.length && depth; at++) {
            const c = text[at]
            if (quote) { if (c == "\\") at++; else if (c == quote) quote = null }
            else if (c == "'" || c == '"' || c == "`") quote = c
            else if (c == "{") depth++
            else if (c == "}") depth--
        }
        found.push(text.slice(from + 2, at - 1).trim().replace(/\s+/g, " "))
        from = at
    }
    return found
}
const plainValues = (xml) => Array.from(xml.matchAll(TEXTS))
    .filter(([, types]) => types.split(",").some((type) => ["html", "html-print", "qvt", "vuet"].includes(type)) && !types.includes("csv"))
    .flatMap(([, , body]) => expressionsOf(body))
    .filter((expression) => !ENCODED.test(expression) && !SAFE.some((safe) => safe.test(expression)))
// Every screen and screen template of mr-boss, as (file name, text, its path).
const eachScreen = (work, roots = ["screen", "template"], kinds = /\.xml$/) => {
    const read = (directory, path) => {
        for (const child of directory.getDirectoryEntries()) {
            const name = child.getFileName()
            if (child.isDirectory()) read(child, `${path}/${name}`)
            else if (kinds.test(name)) work(name, child.getText(), `${path}/${name}`)
        }
    }
    for (const root of roots) read(ec.resource.getLocationReference(`component://mr-boss/${root}`), root)
}
feature("v5.0.0-1.2.1: a value in a screen's inline HTML is encoded where it is put", {
    when() {
        const found = []
        let texts = 0
        eachScreen((name, xml) => {
            if (!xml.includes("<text")) return
            texts++
            for (const expression of plainValues(xml)) {
                const line = `${name}: ${expression}`
                if (!READ.some((start) => line.startsWith(start))) found.push(line)
            }
        })
        // after a field's own <text-line>, which is no inline text
        const text = (value) => `<text-line size="30"/><render-mode><text type="html"><![CDATA[<p title="\${kind ? 'a' : 'b'}">\${${value}}</p>]]></text></render-mode>`
        return { found, texts, plain: plainValues(text("record.name")), encoded: plainValues(text("WebUtilities.encodeHtml(record.name)")) }
    },
    then({ found, texts, plain, encoded }) {
        found.join("\n") == ""
        texts > 100
        // the control
        plain.length == 1 && plain[0] == "record.name"
        encoded.length == 0
    },
})

// A link a screen writes by itself (a widget's parameters are encoded by the framework): the value of each query parameter
// goes in through encodeURIComponent, so a record's id or a search's words cannot add a parameter or end the attribute.
// The control: the reader finds a value put in as it is, in both ways a link is written.
// Does not prove: a link's scheme (the framework's row), nor the notification topics' link templates in data/, whose ids
// the server makes.
const RAW_LINK = [/[?&]\w+=\$\{(?!\s*(?:encodeURIComponent|WebUtilities\.|colorName))[^}]*/g, /[?&]\w+=' ?\+\s*(?!encodeURIComponent|query\(|version|key\b|kind\b|storeQuery|entry\.bucket|ec\.web\.getResourceDistinctValue)[^\s]+/g]
const rawLinks = (xml) => RAW_LINK.flatMap((raw) => Array.from(xml.matchAll(raw)).map(([link]) => link))
feature("v5.0.0-1.2.2: a value in a link a screen writes is URL encoded", {
    when() {
        const found = []
        let links = 0
        eachScreen((name, xml) => {
            links += (xml.match(/[?&]\w+=(?:\$\{\s*|' ?\+\s*)encodeURIComponent/g) || []).length
            for (const link of rawLinks(xml)) found.push(`${name}: ${link}`)
        })
        return {
            found, links,
            plain: rawLinks('<a href="Detail?partyId=\${partyId}">').concat(rawLinks("path + '?partyId=' + partyId")),
            encoded: rawLinks('<a href="Detail?partyId=\${encodeURIComponent(partyId)}">').concat(rawLinks("path + '?partyId=' + encodeURIComponent(partyId)")),
        }
    },
    then({ found, links, plain, encoded }) {
        found.join("\n") == ""
        links > 20
        // the control
        plain.length == 2
        encoded.length == 0
    },
})

// The same for the addresses BOSS's services build and answer, which a screen binds to a link: a value goes in through
// encodeURIComponent, by itself or in a const of the file made with it. FIXED names what is not a stored value: one of a
// few words, or a number.
// The control: the reader finds a value put in as it is, also on the next line.
// Does not prove: an address put together from parts whose "?name=" is in another string or helper.
const BUILT = /[?&]\w+=(?:["'`]\s*\+\s*|\$\{\s*)(?![\s]|encodeURIComponent)([\w.?]+|\()[^\n]*/g
const FIXED = [/^kind$/, /^entry\.eventSeq$/, /^\($/]
const rawBuilt = (text) => {
    const made = Array.from(text.matchAll(/const (\w+) = [^\n]*encodeURIComponent/g)).map(([, name]) => name)
    return Array.from(text.matchAll(BUILT))
        .filter(([, value]) => !made.includes(value) && !FIXED.some((fixed) => fixed.test(value)))
        .map(([link]) => link)
}
feature("v5.0.0-1.2.2: a value in an address a service builds is URL encoded", {
    when() {
        const found = []
        let files = 0
        const read = (directory) => {
            for (const child of directory.getDirectoryEntries()) {
                const name = child.getFileName()
                if (child.isDirectory()) read(child)
                // CodeDemoServices holds a demo repository's sample source
                else if (/\.(?:js|xml)$/.test(name) && name !== "CodeDemoServices.xml") {
                    files++
                    for (const link of rawBuilt(child.getText())) found.push(`${name}: ${link}`)
                }
            }
        }
        read(ec.resource.getLocationReference("component://mr-boss/service/ironstone"))
        return {
            found, files,
            plain: ['url: "/qapps/A?partyId=" + row.partyId,', 'url = "/qapps/A?partyId=" +\n    row.partyId', "`/qapps/A?partyId=\${row.partyId}`"].map(rawBuilt),
            encoded: rawBuilt('const q = encodeURIComponent(id)\n"/qapps/A?partyId=" + q + "&b=" +\n encodeURIComponent(row.b)'),
        }
    },
    then({ found, files, plain, encoded }) {
        found.join("\n") == ""
        files > 100
        // the control
        plain.every((links) => links.length == 1)
        encoded.length == 0
    },
})

// A transition names the HTTP method it takes, so any other is a 405 before its actions run, and what a GET reaches (a
// transition that takes one, and a page as it is loaded, whatever its parameters) calls no service of a writing verb, runs no
// job, registers nothing to run at the commit and writes no record. A transition of another component's screen that BOSS
// mounts (transition-include) is read where it is written. A service that previews what it would write says so in the call,
// and is one of PREVIEWED, each read to stop before it writes; one whose verb does not say that it reads is in COMPUTES. The
// few that do write are named here, each with why (docs/ASVS-Matrix.md, 3.5.3).
// The controls: the reader finds an undeclared transition, an included one, a GET and a page that write in each of those ways,
// and passes a preview; and each name below is still such a call.
// Does not prove: a write inside a service whose verb reads (the matrix names those that keep a record), nor one a script
// module makes, nor a service named by a variable or an expression (Shared/Pages' choices, Shared/Survey*'s
// survey.services), nor the page actions of another component's screen that BOSS shows, nor its screens that BOSS mounts whole
// (Comms, Insights' Explore, Admin's System: the framework's rows); V3WebFrontend's proofs ask the server.
const WRITES_ON_GET = [
    // an export kept in the transfer history with who took it, as the reports' exports are in the audit log
    "template/MarketingAudiences.xml#exportMembers: org.moqui.admin.DataTransferServices.run#Export",
    // one of a public link's allowed downloads, counted, and its access record
    "screen/PublicShare.xml#download: org.moqui.resource.FileServices.download#PublicShare",
    // the user's own first contact book, made when they first add a contact
    "screen/Commons/QuickCreate.xml: mantle.party.ContactBookServices.ensure#UserDefaultContactBook",
    // the result of checking the theme's draft, kept for publishing it: the same for whoever asks
    "screen/Commerce/Website/ThemeDetail.xml: mantle.public.ThemeServices.validate#Theme",
    // a try at a token, counted so that tokens cannot be guessed
    "screen/Unsubscribe.xml#state: mantle.party.ConsentServices.resolve#UnsubscribeToken",
]
// a verb that reads (and Mantle's reports, run#), and a service that only computes its answer though its verb does not say so
const READS = /(?:^|\.)(?:calculate|check|compare|count|decorate|download|evaluate|explain|export|find|get|list|parse|preview|read|search|simulate|test|validate)#|^mantle\.\w+\.\w*ReportServices\.run#/
const COMPUTES = ["mantle.ledger.SetupServices.clone#Preferences", "mantle.product.StoreMerchandisingServices.propose#StorePublication",
    "mantle.shipment.WarehouseTaskServices.generate#TrackingIdentities", "ironstone.customerservice.CaseServices.prepare#Case",
    "ironstone.customerservice.KnowledgeServices.prepare#ArticleFromCase", "ironstone.customerservice.ReturnServices.prepare#Return",
    "ironstone.manufacturing.ShopFloorServices.resolve#OperationScan", "mantle.humanres.PeopleApprovalServices.resolve#Approvers",
    // the user's organizations, stores and client projects, put in the user context of the request
    "ironstone.commerce.ContextServices.setup#StoreScope", "mantle.party.PartyServices.setup#UserOrganizationInfo",
    "mantle.work.ProjectServices.setup#ClientProjectInfo",
    "org.moqui.report.ReportServices.render#Dashboard", "org.moqui.report.ReportServices.versions#Definition"]
const PREVIEWS = /\bpreview(?:Only)?: ?(?:true|'Y')|\baction: ?'preview'/
const PREVIEWED = ["mantle.humanres.PayrollSetupServices.prepare#Periods", "mantle.humanres.ReviewServices.start#Cycle",
    "mantle.humanres.ScheduleServices.store#Shift", "mantle.order.SalesQuoteIssueServices.send#Quote",
    "mantle.order.SourcingServices.close#QuoteRequest", "mantle.product.MaintenanceResourceServices.move#MaintenanceEquipment",
    "mantle.product.StoreAdminServices.clone#Store", "mantle.product.StorePromotionServices.generate#PromoCodes",
    "mantle.work.MaintenancePlanServices.generate#MaintenanceWorkOrders", "mantle.work.ProcessServices.amend#ProcessExecution",
    "mantle.work.ProductionPlanningServices.schedule#ProductionOperation", "mantle.work.ProductionPlanningServices.store#WorkCenterOffline"]
// a service's name as a call writes it: whole, or as its verb and noun, with or without its path
const nameOf = (written) => {
    const parts = Array.from(written.matchAll(/["']([^"']*)["']/g)).map(([, part]) => part)
    return parts.length < 2 ? parts[0] || "" : `${parts.length > 2 ? parts[0] + "." : ""}${parts.at(-2)}#${parts.at(-1)}`
}
const writesOf = (xml) => {
    const calls = Array.from(xml.matchAll(/<service-call\s[^>]*?\bname=("[\w.]+#[\w.]+")[^>]*|\.name\(\s*((?:["'][\w.#]+["'][\s,]*)+)\)[^]*?\.call\(/g))
        .map(([call, name, inScript]) => ({ call, name: nameOf(name || inScript) }))
        .filter(({ call, name }) => KEPT.includes(name)
            || !(READS.test(name) || COMPUTES.includes(name) || (PREVIEWS.test(call) && PREVIEWED.includes(name))))
        .map(({ name }) => name)
    const later = Array.from(xml.matchAll(/\.service\s*\.(job|special)\(/g)).map(([, kind]) => kind)
    const records = Array.from(xml.matchAll(/<(entity-(?:create|update|delete|store|set|delete-by-condition))\b|\.(createOrUpdate|deleteAll|create|store|update|delete)\(\)|\.(updateAll)\(/g))
        .map(([, element, method, all]) => element || method || all)
    return calls.concat(later, records)
}
const KEPT = WRITES_ON_GET.map((line) => line.split(": ")[1])
const TRANSITIONS = /<transition\s((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([^]*?)<\/transition>)/g
const INCLUDES = /<transition-include\s[^>]*>/g
const declaredIn = (path, xml) => Array.from(xml.matchAll(TRANSITIONS)).map(([, attributes, body]) => ({
    name: `${path}#${/\bname="([^"]*)"/.exec(attributes)?.[1]}`, method: /\bmethod="([^"]*)"/.exec(attributes)?.[1], body: body || "" }))
const plain = (text) => text.replace(/<!--[^]*?-->/g, "")
// the transitions a screen takes from another component's screen or template
const includedIn = (xml, textAt = (location) => ec.resource.getLocationText(location, true)) => Array.from(xml.matchAll(INCLUDES))
    .map(([tag]) => [/\blocation="([^"]*)"/.exec(tag)?.[1], /\bname="([^"]*)"/.exec(tag)?.[1]])
    .filter(([location]) => !location.startsWith("component://mr-boss/"))
    .map(([location, name]) => {
        const key = `${location.replace("component://", "")}#${name}`
        return declaredIn(location.replace("component://", ""), plain(textAt(location))).find((one) => one.name === key) || { name: key, body: "" }
    })
// a screen's transitions without a method, its own and the included ones, and what its GETs and its load write
const methodsOf = (path, text, textAt) => {
    const xml = plain(text)
    const included = includedIn(xml, textAt)
    const own = declaredIn(path, xml)
    const page = Array.from(xml.replace(TRANSITIONS, "").matchAll(/<(actions|pre-actions|always-actions|row-actions)>([^]*?)<\/\1>/g))
        .map(([, , body]) => body).join("\n")
    return {
        count: own.length,
        included: included.map(({ name }) => name),
        undeclared: own.concat(included).filter(({ method }) => !method).map(({ name }) => name),
        writing: own.concat(included).filter(({ method }) => method === "get" || method === "any")
            .flatMap(({ name, body }) => writesOf(body).map((write) => `${name}: ${write}`))
            .concat(writesOf(page).map((write) => `${path}: ${write}`)),
    }
}
feature("v5.0.0-3.5.3 and v5.0.0-4.1.4: each BOSS transition declares its method and a GET writes nothing", {
    when() {
        const all = { count: 0, included: new Set(), undeclared: [], writing: [] }
        eachScreen((name, xml, path) => {
            const one = methodsOf(path, xml)
            all.count += one.count
            one.included.forEach((key) => all.included.add(key))
            all.undeclared.push(...one.undeclared)
            all.writing.push(...one.writing)
        }, ["screen", "template", "screen-extend"])
        const made = methodsOf("x", `<screen><transition name="a"><default-response url="."/></transition>
            <transition-include name="e" location="component://tools/T.xml"/><transition-include name="f" location="component://tools/T.xml"/>
            <transition name="b" method="get"><actions><service-call name="a.B.store#Row" in-map="{id:id}"/></actions></transition>
            <transition name="c" method="post"><actions><service-call name="a.B.store#Row"/></actions></transition>
            <actions><script>ec.service.sync().name('a.B.run#Row').parameters({id}).call(); ec.service.sync().name('delete', 'a.Row').call()
                    ec.service.job('a_job').run(); ec.service.special().registerOnCommit(); ec.entity.find('a.Row').updateAll({b: 1})</script>
                <service-call name="a.B.move#Row" in-map="{id:id, preview:true}"/>
                <service-call name="mantle.humanres.ReviewServices.start#Cycle" in-map="{reviewCycleId:id, preview:true}"/></actions></screen>`,
            () => `<screen><transition name="e"><actions/></transition>
                <transition name="f" method="get"><actions><entity-update value-field="row"/></actions></transition></screen>`)
        return { all, made }
    },
    then({ all, made }) {
        all.count > 2200 && all.included.size > 60
        all.undeclared.join("\n") == ""
        Array.from(new Set(all.writing)).sort().join("\n") == WRITES_ON_GET.toSorted().join("\n")
        // the controls
        made.undeclared.join() == "x#a,tools/T.xml#e"
        made.writing.join() == "x#b: a.B.store#Row,tools/T.xml#f: entity-update,x: a.B.run#Row,x: delete#a.Row,x: a.B.move#Row,x: job,x: special,x: updateAll"
    },
})

// The session's anti-forgery token goes in a form's body or a request's header, never in an address, which logs and the
// browser's history keep: no source of a BOSS screen writes one into an address, or into a form that is not a POST. A form
// element (form-single, m-form) whose transition takes a GET leaves it out in the browser (webroot's client spec
// WebrootVue.qvt.links); the html render and the terminal post every form.
// The control: the reader finds both ways.
// Does not prove: an address put together from the names of a map (moqui.request with no method, whose params hold a token).
const TOKEN_IN_ADDRESS = /[?&]moquiSessionToken=|<form(?=[\s>])(?![^>]*\bmethod="post")[^>]*>(?:(?!<\/form>)[^])*?moquiSessionToken/g
feature("v5.0.0-14.2.1: no BOSS screen puts the session's token in an address", {
    when() {
        const found = []
        let files = 0
        eachScreen((name, text, path) => {
            files++
            if (text.includes("moquiSessionToken")) for (const [match] of text.matchAll(TOKEN_IN_ADDRESS)) found.push(`${path}: ${match.slice(0, 80)}`)
        }, ["screen", "template", "screen-extend"], /\.(?:xml|qvue|js)$/)
        return { found, files, made: ['"/a?b=1&moquiSessionToken=" + token', '<form action="/a"><input name="moquiSessionToken"></form>',
            '<form method="post" action="/a"><input name="moquiSessionToken"></form>'].map((text) => Array.from(text.matchAll(TOKEN_IN_ADDRESS)).length) }
    },
    then({ found, files, made }) {
        found.join("\n") == "" && files > 1000
        made.join() == "1,1,0"
    },
})
