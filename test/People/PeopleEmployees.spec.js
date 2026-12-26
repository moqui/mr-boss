// People's employee record (impl-people P2; design-people §4 Employees and Employee360, §15 the directory export, §1.4 the
// palette and record-lookup; crosscut §3.4): Employee360's one qvt render, as an HR officer of the employer, with every region
// HR reads; the directory export's one csv render, the public work identity for a directory reader (HR's columns are Mantle's
// PeopleDirectory); the per-app
// context narrowing Mantle's answer (Commons the user's own personal information, Insights the Overview alone, another root
// refused); and the links of the apps with no context (Projects' PersonDetail, Admin's UserDetail), the palette's directory rows
// and the Person record-lookup, each for the audience Mantle admits, with Commons' mount rendered once in html for the employee's
// own record. Mantle's projection rules are Mantle's PeopleDirectory; the access case of the employment host is PeopleAccess's.
// The directory's usable-when walk is the acceptance PeopleDirectoryUsable.
// Run: ./moq test mr-boss --spec PeopleEmployees
const lib = ec.resource.script("component://mr-boss/test/People/PeopleSpecLib.js")
const {ids, users, asUser, system, refusal, invoke, page, webPage} = lib
const C = "ironstone.people.ContextServices."
// a context service as the user, with artifact authorization off: its own rules are under test (a mounting root's grant opens it,
// as Commons' mount render below shows for the employee, who holds no People grant)
const asCaller = (user, service, parameters) => asUser(user, () => system(() => invoke(C + service, parameters)))
const context360 = (user, appRoot, partyId) => asCaller(user, "get#Employee360Context", {appRoot, partyId})

spec({
    setupSpec() {
        login("john.doe")
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.enableAuthz()
    }
})

feature(
    "Employee360 under People shows an HR officer the employee's work identity, personal information, history and the employment's files",
    {
        when() {
            // a badge Tomas's HR officer has just issued, so the render offers its print
            asUser(users.hr, () =>
                system(() =>
                    invoke("mantle.humanres.AttendanceServices.issue#KioskBadge", {partyRelationshipId: ids.employmentId})
                )
            )
            // a work and a home address for the render's two View map buttons (design-crosscut §3.32), removed afterwards
            const made = system(() =>
                ["PostalWork", "PostalHome"].map(
                    contactMechPurposeId =>
                        invoke("mantle.party.ContactServices.create#PostalAddress", {
                            partyId: ids.employeePartyId,
                            contactMechPurposeId,
                            address1: contactMechPurposeId === "PostalWork" ? "1 Store Street" : "7 Home Lane",
                            city: "Provo",
                            postalCode: "84601",
                            countryGeoId: "USA"
                        }).contactMechId
                )
            )
            try {
                return {
                    rendered: asUser(users.hr, () =>
                        webPage("Employees/Employee360", {partyId: ids.employeePartyId, partyRelationshipId: ids.employmentId})
                    )
                }
            } finally {
                system(() => {
                    for (const contactMechId of made) {
                        for (const entity of [
                            "mantle.party.contact.PartyContactMech",
                            "mantle.party.contact.PostalAddress",
                            "mantle.party.contact.ContactMech"
                        ])
                            ec.entity.find(entity).condition("contactMechId", contactMechId).deleteAll()
                    }
                })
            }
        },
        then({rendered}) {
            rendered.status == 200
            rendered.errors.length == 0
            rendered.output.includes("Tomas Lindqvist")
            rendered.output.includes("tomas.lindqvist@biziwork.example")
            rendered.output.includes("Reports to Hannah Okafor")
            rendered.output.includes("Personal information")
            // View map of the work address in the Overview and of the home address in the personal information (Mantle's party
            // adapter reads the home address for the HR officer, read only)
            rendered.output.split("View map").length == 3
            rendered.output.includes("Edit personal information")
            rendered.output.includes("Employment history")
            rendered.output.includes("Files and activity")
            // P6: the employment's department and assignments, and the HR officer's Change employment
            rendered.output.includes("Store Operations")
            rendered.output.includes("Sales associate 1")
            rendered.output.includes("Change employment")
            // his records kept past their days (template/RecordHold.xml), HR's
            rendered.output.includes("Keep records")
            rendered.output.includes("mantle.humanres.employment.Employment")
            // P7: the equipment the person holds (Tomas holds none)
            rendered.output.includes("Assigned equipment")
            rendered.output.includes("No equipment is held.")
            // P18: Skills and reviews: his skills (point of sale self-declared), his resume (none yet) and HR's Add resume line
            rendered.output.includes("Skills and reviews")
            rendered.output.includes("Self-declared")
            rendered.output.includes("No resume line yet.") && rendered.output.includes("Add resume line")
            // PPL-UI-001 review: its Qualifications link resolves the shared link inside the app, not as a plain //People URL
            /href="\/q?apps\/People\/Development\/Qualifications\?/.test(rendered.output)
            !rendered.output.includes('href="//People/')
            // P30: the clocking badge, HR's: its box and Issue badge; its print a POST with the session token in a window of its own,
            // never a link (follow-up 4)
            rendered.output.includes("Clocking badge") && rendered.output.includes("Issue a clocking badge to Tomas Lindqvist")
            rendered.output.includes('<form method="post" action="/apps/People/Employees/BadgePrint/print" target="_blank"')
            rendered.output.match(/name="moquiSessionToken" value="[^"]+"/) != null && !rendered.output.includes("BadgePrint?")
        }
    }
)

feature("the directory export is the public work identity for a directory reader, without the employment's dates", {
    when() {
        return {
            reader: asUser(users.reader, () => page("Employees/List", {pageNoLimit: "true", term: "Lindqvist"}, "csv"))
        }
    },
    then({reader}) {
        reader.status == 200
        reader.errors.length == 0
        reader.output.includes("Tomas Lindqvist")
        reader.output.includes("Work email")
        reader.output.includes("tomas.lindqvist@biziwork.example")
        reader.output.includes("Biziwork Retail")
        !reader.output.includes("Started")
        !reader.output.includes("2023-06-12")
    }
})

feature(
    "Employee360's context narrows Mantle's answer per app: Commons shows a user's own personal information, Insights the Overview alone",
    {
        when() {
            return {
                ownCommons: context360(users.employee, "Commons", ids.employeePartyId),
                colleagueCommons: context360(users.employee, "Commons", ids.reportPartyId),
                hrCommons: context360(users.hr, "Commons", ids.employeePartyId),
                hrPeople: context360(users.hr, "People", ids.employeePartyId),
                readerInsights: context360(users.reader, "Insights", ids.employeePartyId),
                readerPeople: context360(users.reader, "People", ids.employeePartyId),
                otherRoot: asUser(users.hr, () =>
                    refusal(C + "get#Employee360Context", {appRoot: "Warehouse", partyId: ids.employeePartyId})
                )
            }
        },
        then({ownCommons, colleagueCommons, hrCommons, hrPeople, readerInsights, readerPeople, otherRoot}) {
            ownCommons.recordFound == true
            ownCommons.regions == ["overview", "personalInfo"]
            ownCommons.editableFields == ["preferredName", "homePhone", "mobilePhone"]
            colleagueCommons.recordFound == false
            hrCommons.regions == ["overview"]
            hrCommons.record.personalInfo == null
            hrCommons.editableFields == []
            hrPeople.regions == ["overview", "employmentHistory", "personalInfo", "filesAndActivity"]
            hrPeople.record.hostEmploymentId == ids.employmentId
            hrPeople.editableFields.includes("homeAddress")
            readerInsights.regions == ["overview"]
            readerInsights.editableFields == []
            readerPeople.regions == ["overview"]
            otherRoot.includes("PEOPLE_CONTEXT")
        }
    }
)

feature(
    "PersonDetail's and UserDetail's link, the palette's directory and the record-lookup reach Employee360 for whom Mantle admits; Commons' mount opens the employee's own record",
    {
        when() {
            const link = (user, partyId) => asCaller(user, "get#Employee360Link", {partyId}).url || ""
            const palette = asUser(users.reader, () => invoke(C + "search#Records", {text: "lindqvist", limit: 5}).rows)
            const lookup = asUser(
                users.reader,
                () => invoke(C + "lookup#Records", {operation: "search", text: "lindqvist"}).optionList
            )
            const card = asUser(
                users.reader,
                () =>
                    invoke(C + "lookup#Records", {
                        operation: "card",
                        recordEntityName: "mantle.party.Party",
                        recordId: ids.employeePartyId
                    }).card
            )
            // info: a person People does not admit (another employer's) is left to the other providers
            const info = asUser(
                users.reader,
                () =>
                    invoke(C + "lookup#Records", {
                        operation: "info",
                        records: [ids.employeePartyId, ids.otherEmployeePartyId].map(recordId => ({
                            recordEntityName: "mantle.party.Party",
                            recordId
                        }))
                    }).recordList
            )
            const commons = asUser(users.employee, () =>
                page("People/Employee360", {partyId: ids.employeePartyId}, "html", "Commons")
            )
            return {
                hr: link(users.hr, ids.employeePartyId),
                own: link(users.employee, ids.employeePartyId),
                colleague: link(users.employee, ids.reportPartyId),
                otherApp: link(users.otherApp, ids.employeePartyId),
                otherEmployer: link(users.hr, ids.otherEmployeePartyId),
                palette,
                lookup,
                card,
                info,
                commons
            }
        },
        then({hr, own, colleague, otherApp, otherEmployer, palette, lookup, card, info, commons}) {
            hr == "/qapps/People/Employees/Employee360?partyId=" + ids.employeePartyId
            own == "/qapps/Commons/People/Employee360?partyId=" + ids.employeePartyId
            colleague == ""
            otherApp == ""
            otherEmployer == ""
            palette.map(row => [row.recordEntity, row.recordId].join(" ")) == ["mantle.party.Party " + ids.employeePartyId]
            palette[0].url == hr
            !JSON.stringify(palette).includes("@")
            lookup.map(option => option.value) == ["mantle.party.Party|" + ids.employeePartyId]
            card.title == "Tomas Lindqvist"
            card.lines.includes("tomas.lindqvist@biziwork.example")
            info.map(row => row.recordId) == [ids.employeePartyId]
            commons.status == 200
            commons.errors.length == 0
            commons.output.includes("Personal information")
            commons.output.includes("Edit personal information")
            !commons.output.includes("Employment history")
            !commons.output.includes("Change employment")
        }
    }
)
