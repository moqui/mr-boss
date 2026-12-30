// Connections and mail relays in Admin (impl-admin P11; design-admin §8 Connections and ConnectionDetail, §9 MailRelays and
// MailRelayDetail, §15.3 "Relay scope", "Endpoint change" and "Settings ownership"): MailRelays' one qvt render as Biziwork
// Retail's integration administrator lists SYSTEM and no mail account's server; ConnectionDetail's one qvt render shows a
// payment gateway's own form, its organizations and no secret; a relay is started, given its sign-in and repointed through
// the screens' transitions (the password cleared and the relay disabled), a mail account's server is changed on no path, and a
// payment gateway is permitted for the administrator's own organization, saying how many renewals wait there, and for no other; the administrative reader opens none of
// it. The framework's rules (the endpoint-change rule, the tests, the write-only secrets) are the framework's
// AdminConnectionServices spec, the gateways' validation and the binding's dates Mantle's GatewayConnections.
// Run: ./moq test mr-boss --spec AdminRelays
const lib = ec.resource.script("component://mr-boss/test/Admin/AdminSpecLib.js")
const {users, ids, asUser, system, invoke, refusal, page} = lib
const C = "org.moqui.admin.ConfigurationServices."
const SERVER = "moqui.basic.email.EmailServer"
const BINDING = "mantle.account.method.PaymentGatewayOrganization"
const relayId = "SpecAdmRelay"
const ownedId = "SpecAdmOwned"
const gatewayId = "AuthorizeNetDemo"
const STORE = "mantle.product.store.ProductStore"
const CONTRACT = "mantle.product.subscription.StoreRecurringContract"
const RENEWAL = "mantle.product.subscription.StoreRenewalOccurrence"
const METHOD = "mantle.account.method.PaymentMethod"
const renewalIds = ["SpecAdmRenewal", "SpecAdmRenewalElse", "SpecAdmRenewalOther"]
const PRINTER = "moqui.basic.print.NetworkPrinter"
const printerId = "SpecAdmPrinter"
const newPrinterId = "SpecAdmNewPrinter"
const secret = "spec-relays-secret-5t"
const find = (entityName, conditions) => ec.entity.find(entityName).condition(conditions).disableAuthz()
const server = emailServerId => system(() => find(SERVER, {emailServerId}).one()?.getMap() || null)
const relay = () => system(() => invoke(C + "get#Connection", {adapterKey: "relay", connectionKey: relayId}).connection)
const binding = organizationPartyId =>
    system(() => find(BINDING, {organizationPartyId, paymentGatewayConfigId: gatewayId}).one()?.getMap() || null)
const post = (user, path, parameters) => asUser(user, () => page(path, parameters, "html"))
// NativeConnection's rows, as its form posts them
const rows = values =>
    Object.fromEntries(
        Object.entries(values).flatMap(([name, value], index) => [
            ["fieldName_" + index, name],
            // a secret is posted under a name the framework takes for a credential
            [(/password|secret/i.test(name) ? "secretPassword_" : "fieldValue_") + index, value]
        ])
    )

spec({
    setupSpec() {
        login("john.doe")
        system(() => {
            // the server of a mail account: the account's, with its password
            const make = (entityName, fields) => {
                const row = ec.entity.makeValue(entityName)
                row.setFields(fields, true, null, null)
                row.create()
            }
            make(SERVER, {
                emailServerId: ownedId,
                smtpHost: "mail.example.com",
                smtpPort: "465",
                smtpSsl: "Y",
                mailUsername: "owner",
                mailPassword: secret
            })
            make(PRINTER, {networkPrinterId: printerId, serverHost: "127.0.0.1", serverPort: 1})
            // renewals that wait: in the administrator's organization with a card at the gateway and with one at no gateway, and one
            // in another organization
            renewalIds.forEach((id, index) => {
                const organizationPartyId = [ids.organizationId, ids.organizationId, ids.accountingOrganizationId][index]
                make(STORE, {productStoreId: id, storeName: id, organizationPartyId})
                make(METHOD, {paymentMethodId: id, paymentMethodTypeEnumId: "PmtCreditCard", paymentGatewayConfigId: index === 1 ? null : gatewayId})
                make(CONTRACT, {
                    storeRecurringContractId: id,
                    productStoreId: id,
                    organizationPartyId,
                    paymentMethodId: id,
                    statusId: "ScsPastDue"
                })
                make(RENEWAL, {
                    storeRenewalOccurrenceId: id,
                    storeRecurringContractId: id,
                    organizationPartyId,
                    statusId: "SrsActionRequired"
                })
            })
            make("moqui.basic.email.EmailAccount", {emailAccountId: ownedId, emailServerId: ownedId, ownsEmailServer: "Y"})
        })
    },
    cleanupSpec() {
        ec.message.clearErrors()
        login("john.doe")
        ec.artifactExecution.disableAuthz()
        ec.entity.find("moqui.server.ConnectionCheck").condition("connectionKey", "in", [relayId, ownedId, gatewayId, newPrinterId]).deleteAll()
        ec.entity.find("moqui.basic.email.EmailAccount").condition("emailAccountId", ownedId).deleteAll()
        ec.entity.find(SERVER).condition("emailServerId", "in", [relayId, ownedId]).deleteAll()
        ec.entity.find(BINDING).condition("paymentGatewayConfigId", gatewayId).deleteAll()
        ec.entity.find(RENEWAL).condition("storeRenewalOccurrenceId", "in", renewalIds).deleteAll()
        ec.entity.find(CONTRACT).condition("storeRecurringContractId", "in", renewalIds).deleteAll()
        ec.entity.find(METHOD).condition("paymentMethodId", "in", renewalIds).deleteAll()
        ec.entity.find(STORE).condition("productStoreId", "in", renewalIds).deleteAll()
        ec.entity.find(PRINTER).condition("networkPrinterId", "in", [printerId, newPrinterId]).deleteAll()
        ec.artifactExecution.enableAuthz()
    }
})

feature(
    "a relay is started and repointed through the screens, a mail account's server on no path, and a gateway permitted for one's own organization only",
    {
        when() {
            const out = {}
            post(users.reader, "Protocols/MailRelays/createRelay", {
                newRelayId: relayId,
                newSmtpHost: "smtp.example.com",
                newSmtpPort: "587",
                newTlsMode: "starttls"
            })
            out.afterReader = server(relayId)
            post(users.integrations, "Protocols/MailRelays/createRelay", {
                newRelayId: relayId,
                newSmtpHost: "smtp.example.com",
                newSmtpPort: "587",
                newTlsMode: "starttls"
            })
            out.started = relay()
            post(
                users.integrations,
                "Protocols/MailRelayDetail/storeConnection",
                Object.assign(
                    {connectionKey: relayId, expectedRevision: out.started?.revision},
                    rows({mailUsername: "relay", mailPassword: secret, _reason: "Spec: the relay's sign-in"})
                )
            )
            out.signedIn = server(relayId)
            // the host moves and the password is not entered again
            post(
                users.integrations,
                "Protocols/MailRelayDetail/storeConnection",
                Object.assign(
                    {connectionKey: relayId, expectedRevision: relay()?.revision},
                    rows({smtpHost: "smtp.elsewhere.example.net", mailPassword: ""})
                )
            )
            out.moved = server(relayId)
            out.movedState = relay()?.state
            // the Integrations mount is not the relay's, and a mail account's server is changed on neither
            post(
                users.integrations,
                "Integrations/ConnectionDetail/storeConnection",
                Object.assign(
                    {adapterKey: "relay", connectionKey: relayId, expectedRevision: relay()?.revision},
                    rows({smtpHost: "other.example.org"})
                )
            )
            out.otherMount = server(relayId).smtpHost
            post(
                users.integrations,
                "Protocols/MailRelayDetail/storeConnection",
                Object.assign({connectionKey: ownedId}, rows({smtpHost: "evil.example.com"}))
            )
            post(users.integrations, "Protocols/MailRelayDetail/testConnection", {connectionKey: ownedId})
            out.owned = server(ownedId)
            // a payment gateway for the administrator's own organization, never another's
            out.permitted = asUser(users.integrations, () => {
                page("Integrations/ConnectionDetail/storeAvailability", {
                    adapterKey: "paymentGateway",
                    connectionKey: gatewayId,
                    organizationPartyId: ids.organizationId,
                    isEnabled: "true",
                    reason: "Spec: Retail takes cards"
                }, "html")
                return ec.message.getMessagesString()
            })
            post(users.integrations, "Integrations/ConnectionDetail/storeAvailability", {
                adapterKey: "paymentGateway",
                connectionKey: gatewayId,
                organizationPartyId: ids.otherOrganizationId,
                isEnabled: "true"
            })
            post(users.reader, "Integrations/ConnectionDetail/storeAvailability", {
                adapterKey: "paymentGateway",
                connectionKey: gatewayId,
                organizationPartyId: ids.accountingOrganizationId,
                isEnabled: "true"
            })
            // a printer they add is their organization's; one that all organizations share is theirs neither to take nor to change
            const printerRow = networkPrinterId => system(() => find(PRINTER, {networkPrinterId}).one())
            const revisionOf = connectionKey =>
                system(() => invoke(C + "get#Connection", {adapterKey: "printer", connectionKey}).connection?.revision)
            const describePrinter = (connectionKey, description) => {
                post(users.integrations, "Integrations/ConnectionDetail/storeConnection", Object.assign(
                    {adapterKey: "printer", connectionKey, expectedRevision: revisionOf(connectionKey)}, rows({description})))
                return printerRow(connectionKey)?.description
            }
            post(users.integrations, "Integrations/Connections/createConnection",
                {newKind: "printer", newConnectionId: newPrinterId, newDescription: "Spec desk"})
            out.addedOwner = printerRow(newPrinterId)?.ownerPartyId
            out.addedDescription = describePrinter(newPrinterId, "Spec front desk")
            out.sharedDescription = describePrinter(printerId, "Spec moved")
            const givePrinter = (networkPrinterId, organizationPartyId) => {
                const row = () => printerRow(networkPrinterId)
                post(users.integrations, "Integrations/ConnectionDetail/storePrinterOrganization", {adapterKey: "printer",
                    connectionKey: networkPrinterId, organizationPartyId, printerRevision: String(Number(row().lastUpdatedStamp))})
                return row().ownerPartyId
            }
            out.printerShared = givePrinter(printerId, ids.organizationId)
            out.printerOther = givePrinter(newPrinterId, ids.otherOrganizationId)
            out.printerGiven = givePrinter(newPrinterId, "")
            out.own = binding(ids.organizationId)
            out.other = binding(ids.otherOrganizationId)
            out.readers = binding(ids.accountingOrganizationId)
            return out
        },
        then(out) {
            out.afterReader == null
            out.started.state == "needsTest" && out.started.endpointSummary.includes("smtp.example.com")
            out.signedIn.mailUsername == "relay" && out.signedIn.mailPassword == secret && out.signedIn.disabled == "Y"
            out.moved.smtpHost == "smtp.elsewhere.example.net" && out.moved.mailPassword == null && out.moved.disabled == "Y"
            out.movedState == "incomplete"
            out.otherMount == "smtp.elsewhere.example.net"
            out.owned.smtpHost == "mail.example.com" && out.owned.mailPassword == secret && out.owned.disabled == null
            out.own != null && out.own.disabled == "N" && out.own.thruDate == null
            out.permitted.includes("The organization may use the gateway")
            out.permitted.includes("1 renewal(s) of subscriptions whose card is kept at this gateway wait")
            out.other == null
            out.readers == null
            out.addedOwner == ids.organizationId
            out.addedDescription == "Spec front desk"
            out.sharedDescription == null
            out.printerShared == null
            out.printerOther == ids.organizationId
            out.printerGiven == null
        }
    }
)

feature(
    "MailRelays lists SYSTEM and no mail account's server, and ConnectionDetail shows a gateway's form, its organizations and no secret",
    {
        when() {
            return {
                // the two screens' one render each, as the integration administrator
                relays: asUser(users.integrations, () => page("Protocols/MailRelays")),
                detail: asUser(users.integrations, () =>
                    page("Integrations/ConnectionDetail", {adapterKey: "paymentGateway", connectionKey: gatewayId})
                ),
                listed: asUser(users.integrations, () => {
                    // Other specs leave relays on this worker. Check SYSTEM and the account-owned exclusion across every page.
                    const keys = []
                    const pageSize = 50
                    let pageIndex = 0, count
                    do {
                        const result = invoke(C + "find#Connections", {adapterGroup: "mail", pageIndex, pageSize})
                        keys.push(...result.connectionList.map(row => row.connectionKey))
                        count = result.connectionListCount
                        pageIndex++
                    } while (pageIndex * pageSize < count)
                    return keys
                }),
                reader: asUser(users.reader, () => refusal(C + "find#Connections", {}))
            }
        },
        then({relays, detail, listed, reader}) {
            relays.status == 200 && relays.errors.length == 0
            relays.output.includes("RelayList") && relays.output.includes("SYSTEM") && relays.output.includes(relayId)
            relays.output.includes("New relay") && relays.output.includes("smtp.elsewhere.example.net")
            !relays.output.includes(ownedId) && !relays.output.includes("mail.example.com")
            listed.includes("SYSTEM") && !listed.includes(ownedId)
            detail.status == 200 && detail.errors.length == 0
            detail.output.includes("Authorize.Net sandbox") && detail.output.includes("NativeConnection")
            detail.output.includes("Public client key") &&
                detail.output.includes("(endpoint)") &&
                detail.output.includes("apitest.authorize.net")
            // the organizations it is permitted for, those the administrator administers; the checks and the uses
            detail.output.includes("OrganizationAvailability") && detail.output.includes("Biziwork Retail")
            detail.output.includes("ConnectionChecks") && detail.output.includes("Consumers")
            !detail.output.includes(secret) && !relays.output.includes(secret)
            // a secret is entered under a name the framework takes for a credential (kept in no session after a refusal)
            detail.output.includes("secretPassword") && detail.output.includes("Save configuration")
            reader.includes("ADMIN_CONNECTION_VIEW")
        }
    }
)
