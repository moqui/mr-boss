// Direct service decisions, without an enclosing screen. The launcher alone never grants a change.
// A role may come from another group, and a manager's access to Settings does not imply a policy edit.
function as(username, run) {
    const disabled = ec.artifactExecution.authzDisabled()
    if (!ec.user.internalLoginUser(username)) throw new Error("Sign-in failed for " + username)
    try {
        ec.artifactExecution.enableAuthz()
        return run()
    } finally {
        if (disabled) ec.artifactExecution.disableAuthz()
        ec.user.internalLoginUser("john.doe")
    }
}
const locations = [
    ["mantle.work.MaintenanceServices.report#MaintenanceProblem", "maint.requester", "sales.reader"],
    ["mantle.request.RequestServices.approve#InventoryRequest", "purchasing.planner", "purchasing.read"],
    ["mantle.work.ShipmentWorkServices.store#ShipmentLoad", "warehouse.picksupervisor", "warehouse.read"],
    ["mantle.sales.AccountServices.create#Account", "sales.rep", "sales.reader"],
    ["mantle.order.SalesOrderServices.place#SalesOrder", "sales.rep", "sales.reader"],
    ["mantle.order.SalesOrderServices.add#SalesOrderLines", "sales.rep", "sales.reader"],
    ["mantle.order.SalesOrderServices.update#SalesOrderPart", "customerservice.orderdesk", "customerservice.agent"],
    ["mantle.order.SalesRecurrenceServices.store#SalesRecurrence", "sales.agreement", "sales.reader"],
    ["mantle.humanres.AttendanceServices.import#Records", "people.hr", "people.reader"],
    ["mantle.ledger.JournalServices.store#DraftEntry", "finance.gl", "finance.read"],
    ["mantle.ledger.CloseServices.reopen#Period", "finance.admin", "finance.read"],
    ["mantle.order.PurchaseServices.create#PurchaseOrder", "purchasing.buyer", "purchasing.read"],
    ["mantle.shipment.carrier.CarrierSetupServices.store#CarrierShipmentMethod", "warehouse.admin", "warehouse.read"],
    ["mantle.shipment.WarehouseTaskServices.pick#ShipmentStock", "warehouse.pick", "warehouse.read"],
    ["mantle.work.ProductionServices.store#ProductionPolicy", "manufacturing.admin", "manufacturing.read"],
    ["mantle.humanres.PeopleServices.store#Lookup", "people.admin", "people.reader"],
    ["mantle.product.StoreAdminServices.store#Store", "commerce.manager", "commerce.read"],
    ["mantle.marketing.AudienceServices.export#MemberTransfer", "marketing.audience", "marketing.reader"],
    ["mantle.sales.OpportunityServices.create#Opportunity", "sales.rep", "sales.reader"],
    ["mantle.order.ReturnPolicyServices.save#Policy", "customerservice.admin", "customerservice.manager"],
    ["mantle.request.SupportCaseServices.save#ServiceQueue", "customerservice.admin", "customerservice.manager"]
]
const may = service => ec.artifactExecution.isPermittedOwn(service, "AT_SERVICE", "AUTHZA_ALL")

spec({
    setupSpec() {
        login("john.doe")
    }
})

feature("service grants separate area roles from launchers and read-only accounts", {
    when() {
        const problems = []
        for (const [service, writer, reader] of locations) {
            if (!as(writer, () => may(service))) problems.push(writer + " cannot call " + service)
            if (as(reader, () => may(service))) problems.push(reader + " can call " + service)
        }
        return {problems}
    },
    then({problems}) {
        problems == []
    }
})

feature("only internal shell users may query their badges and moderation menu", {
    when() {
        const services = ["mantle.party.PartyServices.get#ShellCounts", "ironstone.comms.ModerationServices.check#ModerationShown"]
        const permissions = username => as(username, () => services.map(may))
        return {
            internal: permissions("commerce.read"),
            client: permissions("sheldon.acme"),
            external: permissions("dana@joesdist.example.com")
        }
    },
    then({internal, client, external}) {
        internal == [true, true]
        client == [false, false]
        external == [false, false]
    }
})

feature("a separate custom role can grant one operation without granting another", {
    when() {
        const id = "SPEC_SERVICE_CUSTOM"
        const disabled = ec.artifactExecution.disableAuthz()
        try {
            call("create#moqui.security.UserAccount", {
                userId: id, username: id.toLowerCase(),
                currentPassword: "16ac58bbfa332c1c55bd98b53e60720bfa90d394", passwordHashType: "SHA"
            })
            call("create#moqui.security.UserGroup", {userGroupId: id, description: "Spec return policy role"})
            call("create#moqui.security.UserGroupPermission", {
                userGroupId: id, userPermissionId: "RETURN_POLICY_EDIT", fromDate: 0
            })
            for (const userGroupId of [id, "BOSS_CUSTOMER_SERVICE"])
                call("create#moqui.security.UserGroupMember", {userGroupId, userId: id, fromDate: 0})
        } finally {
            if (!disabled) ec.artifactExecution.enableAuthz()
        }
        return as(id.toLowerCase(), () => ({
            policy: may("mantle.order.ReturnPolicyServices.save#Policy"),
            queue: may("mantle.request.SupportCaseServices.save#ServiceQueue")
        }))
    },
    then({policy, queue}) {
        policy == true
        queue == false
    }
})

feature("delegating a BOSS binding preserves its source action, row filters and conditions", {
    when() {
        const rows = name => Array.from(ec.entity.find(name).disableAuthz().list())
        const binding = row => row.userGroupId + "/" + row.artifactGroupId
        function restrictions(name, key) {
            const filters = new Map()
            for (const row of rows(name)) {
                const id = key(row)
                if (!filters.has(id)) filters.set(id, [])
                filters.get(id).push([row.entityFilterSetId, row.applyCond || ""])
            }
            return row => JSON.stringify((filters.get(key(row)) || []).sort())
        }
        const actual = restrictions("moqui.security.ArtifactAuthzFilter", row => row.artifactAuthzId)
        const registered = restrictions("moqui.security.CapabilityBundleArtifactFilter", binding)
        const signature = (row, filters) =>
            JSON.stringify([binding(row), row.authzActionEnumId, row.authzTypeEnumId, filters(row)])
        const grants = new Set(rows("moqui.security.ArtifactAuthz").filter(row => !row.applyCond && !row.authzServiceName)
            .map(row => signature(row, actual)))
        const bundles = rows("moqui.security.CapabilityBundleArtifact").filter(row => row.userGroupId.startsWith("BOSS_"))
        const mismatches = bundles.filter(bundle => !grants.has(signature(bundle, registered)))
        return {mismatches: mismatches.map(binding), commerce: bundles.some(row =>
            row.userGroupId === "BOSS_COMMERCE_OPERATOR" && row.artifactGroupId === "BOSS_COM_ORDERS" &&
            registered(row).includes("COMMERCE_STORE"))}
    },
    then({mismatches, commerce}) {
        mismatches == []
        commerce == true
    }
})

// The capability registry describes a group and grants nothing: what it lists for a group is what the group holds.
feature("the capability registry lists the permissions each registered BOSS group holds, no more and no fewer", {
    when() {
        const rows = name => Array.from(ec.entity.find(name).condition("userGroupId", "like", "BOSS_%").disableAuthz().list())
        const registered = new Set(rows("moqui.security.CapabilityBundle").map(row => row.userGroupId))
        const pairs = name => new Set(rows(name).filter(row => registered.has(row.userGroupId))
            .map(row => row.userGroupId + " " + row.userPermissionId))
        const held = pairs("moqui.security.UserGroupPermission")
        const listed = pairs("moqui.security.CapabilityBundlePermission")
        return {
            unlisted: [...held].filter(pair => !listed.has(pair)).sort(),
            notHeld: [...listed].filter(pair => !held.has(pair)).sort()
        }
    },
    then({unlisted, notHeld}) {
        unlisted.join("\n") == ""
        notHeld.join("\n") == ""
    }
})

// A check of a permission asks Mantle's Access.js has(), by which an administrator holds every one: ec.user.hasPermission
// alone shuts the administrator out of what no group of theirs lists, with a page that only leaves the thing out.
feature("no screen or service asks hasPermission for a permission that shuts the administrator out", {
    when() {
        // ADMIN_ADV is the administrator's second group (sign in as another). Not the administrator's on purpose: who is outside the organization, recovery of others' vaults, and approving
        // one's own cost; and the NACHA return's need, which comes out the same for an administrator either way
        const meant = ["PROJECT_CLIENT", "EXTERNAL_USER", "VAULT_RECOVERY", "PRODUCT_COST_SELF_APPROVAL", "BANK_RECONCILE", "PAYMENT_RUN_APPROVE"]
        const held = new Set(meant)
        for (const row of ec.entity.find("moqui.security.UserGroupPermission").condition("userGroupId", "in", ["ADMIN", "ADMIN_ADV"]).disableAuthz().list())
            held.add(row.userPermissionId)
        // beside the policy's own system administrator check
        const policy = "mr-mantle/service/mantle/facility/WarehousePolicy.js"
        const found = []
        const read = ref => {
            if (ref.isDirectory()) return Array.from(ref.getDirectoryEntries() || []).forEach(read)
            const location = String(ref.getLocation())
            if (!/\.(xml|js|qvue)$/.test(location) || location.endsWith(policy)) return
            for (const [, permission] of String(ref.getText()).matchAll(/ec\.user\.hasPermission\(\s*['"](\w+)['"]\s*\)/g))
                if (!held.has(permission)) found.push(location + " " + permission)
        }
        for (const component of ["mr-mantle", "mr-boss", "mr-marble"])
            for (const directory of ["screen", "screen-extend", "service", "template"]) {
                const ref = ec.resource.getLocationReference("component://" + component + "/" + directory)
                if (ref.getExists()) read(ref)
            }
        return {found}
    },
    then({found}) {
        found.join("\n") == ""
    }
})
