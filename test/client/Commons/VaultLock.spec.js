// Commons › Vault in the browser (mr-moqui plans/archive/Vault-Instances.md V3, §3.6, §3.9): the real Vault.qvue and VaultContacts.qvue
// with the real vault module (webroot js/vault: VaultClient.js, its worker and moqui_vault.wasm, each loaded with its integrity
// hash), over an in-page stand-in for the vault REST services that keeps what a server keeps (test/client/pages/VaultStandIn.js).
// A private contact shows under Contacts while the vault is open, and no request carries it; New item labels its Item name apart
// from the contact's Name (DC-UI-046). An encrypted export opens only as
// an export. A rename seals the new name, and one from a revision the server has moved past is refused. Leaving the vault for
// another screen than the vault's and Contacts locks it, and a browser keeps the highest item revisions it saw per user and vault. A removal the server refuses leaves no key version behind, so the same removal works next; a manager's changed key
// is given access with the wraps the server names to remake; the first write after a rotation makes a new item key. A masked
// value is not on the page until Show asks the worker for it, and the vault locks by itself after the idle time (a short one
// here, boss/vault@idle-minutes in a deployment), dropping the value and every key. Codes shows the one-time codes the module
// makes from the open vaults' seeds, with no seed on the page, and tells a device clock off the server's.
// Run: ./moq test-client mr-boss --offline --spec VaultLock (an offline spec: it needs no server)
const PASSWORD = "Tr0ub4dor-and-3-more!"
const SECRET = "s3cret-Value-shown-only-on-ask"
const PAGE = `<!doctype html><html><head><link rel="stylesheet" href="/libs/quasar/quasar.prod.css">
    <link rel="stylesheet" href="/css/WebrootVue.qvt.css"></head>
    <body><div id="app"></div><script src="/libs/vue/vue.global.prod.js"></script>
    <script src="/libs/quasar/quasar.umd.prod.js"></script><script src="/js/MoquiLib.js"></script>
    <script src="/js/WebrootVue.qvt.js"></script><script src="/files/component/mr-boss/test/client/pages/VaultStandIn.js"></script></body></html>`
let page

// the page with the component mounted, the setup transition's answer giving the integrity hashes and this idle time
function open(idleMinutes) {
    page.setContent(PAGE)
    page.waitFor(() => !!window.mountVault)
    page.evaluate(async (idle) => {
        await mountVault({userId: "U1", username: "vault.spec", idleMinutes: idle, clipboardSeconds: 30, recoveryHolder: false,
            integrity: {client: await sri("/js/vault/VaultClient.js"), worker: await sri("/js/vault/VaultWorker.js"), wasm: await sri("/js/vault/moqui_vault.wasm")},
            itemTypes: [{id: "login", label: "Login", fields: [{name: "username", label: "Username", kind: "text", masked: false},
                {name: "password", label: "Password", kind: "secret", masked: true}]},
                {id: "contact", label: "Private contact", fields: [{name: "fullName", label: "Name", kind: "text", masked: false},
                    {name: "email", label: "Email", kind: "text", masked: false}]},
                {id: "otp", label: "One-time code", fields: [{name: "issuer", label: "Issuer", kind: "text", masked: false},
                    {name: "account", label: "Account", kind: "text", masked: false}, {name: "totp", label: "One-time code seed", kind: "totp", masked: true}]}]})
        return true
    }, idleMinutes)
    page.waitFor(() => !!(window.BossVaultSession && BossVaultSession.S.personal && BossVaultSession.S.config), {timeout: 10})
}

spec({
    server: false,
    stepwise: true,
    timeout: 60,
    setupSpec() {
        page = browser.newPage({viewport: {width: 1280, height: 900}, settleAfterAction: false})
    }
})

feature("a private contact in an open vault shows under Contacts, marked, and no request carries it", {
    when() {
        open(1)
        page.evaluate(async (password) => {
            const s = window.BossVaultSession
            const vaultId = await s.makeVault("Home", "VlSingleSecret", "VsPassword", password)
            await s.saveItem(vaultId, null, {v: 1, type: "contact", name: "Quillon Privatesson", fields: {fullName: "Quillon Privatesson", email: "quillon@private.example"}})
            await s.loadItems(s.vault(vaultId))
            window.homeId = vaultId
            vm.contactsQuery.parameters = {text: "quillon", scope: "all"}
            return true
        }, PASSWORD)
        page.waitFor(() => !!document.querySelector(".boss-vault-contact"))
        return page.evaluate(() => ({
            row: document.querySelector(".boss-vault-contact").innerText,
            sent: store.sent.join("\n"),
            name: BossVaultSession.vault(homeId).name,
            stored: JSON.stringify(store.vaults) + JSON.stringify(store.items)
        }))
    },
    then({row, sent, name, stored}) {
        row.includes("Quillon Privatesson")
        row.includes("In your vault")
        !sent.includes("Quillon")
        !sent.includes("quillon@")
        // the vault's name is in its sealed header, never in the clear
        name == "Home"
        !stored.includes("Home")
    }
})

feature("an encrypted export opens with its password, and a file naming a vault's id or no export id is refused", {
    when() {
        return page.evaluate(async () => {
            const s = window.BossVaultSession
            const {text, leftOut} = await s.exportVault(homeId, "Export pass phrase 77!")
            const json = JSON.parse(text)
            const tryRead = async (file) => { try { return (await s.readExport(file, "Export pass phrase 77!")).map((body) => body.name) } catch (err) { return "refused: " + err.message } }
            return {
                leftOut,
                clear: text.includes("Quillon") || text.includes("Home"),
                asVault: await tryRead(Object.assign({}, json, {export_id: homeId})),
                noId: await tryRead(Object.assign({}, json, {export_id: "export-zz"})),
                read: await tryRead(json),
                again: await tryRead(json)
            }
        })
    },
    then({leftOut, clear, asVault, noId, read, again}) {
        leftOut == 0
        clear == false
        asVault.startsWith("refused")
        noId.startsWith("refused")
        read == ["Quillon Privatesson"]
        // the export's key is forgotten after each read, so the same file reads again
        again == ["Quillon Privatesson"]
    }
})

feature("a rename seals the new name under the vault's key from the revision read; the server keeps only ciphertext", {
    when() {
        return page.evaluate(async () => {
            const s = window.BossVaultSession
            await s.renameVault(homeId, "Household")
            const sent = store.sent.filter((line) => line.includes("/header")).join("\n")
            await s.loadItems(s.vault(homeId))
            // another change moves the revision between the read and the write: the rename is refused
            store.fail.headerOnce = true
            let stale = ""
            try { await s.renameVault(homeId, "Attic") } catch (err) { stale = err.message }
            return { name: s.vault(homeId).name, sent, stored: JSON.stringify(store.vaults), stale }
        })
    },
    then({name, sent, stored, stale}) {
        name == "Household"
        sent.includes("PUT /rest/s1/vault/vaults/")
        !sent.includes("Household")
        !stored.includes("Household")
        stale.includes("changed since")
    }
})

// mr-moqui plans/Autofill-Tools.md §3.4: a website is matched by its site unless it says how; the body keeps a plain string for
// the site match, as items always had it, and {uri, match} for any other mode
feature("a website keeps how a fill matches it: a plain one is its site, another mode is saved and shown with it; a new contact's Item name is not its Name", {
    when() {
        const itemId = page.evaluate(async () => {
            const s = window.BossVaultSession
            const id = await s.saveItem(homeId, null, {v: 1, type: "login", name: "Router and shop", fields: {username: "admin"},
                uris: ["https://shop.example", {uri: "http://192.168.1.1", match: "origin"}, {uri: "https://old.example", match: "regex"}]})
            await s.loadItems(s.vault(homeId))
            vm.setUrl("/qapps/Commons/Vault?vaultId=" + encodeURIComponent(homeId) + "&itemId=" + encodeURIComponent(id))
            return id
        })
        page.waitFor(() => document.querySelectorAll(".boss-vault-match").length === 2)
        return page.evaluate(async (itemId) => {
            const s = window.BossVaultSession
            const screen = vm.$refs.screen
            const shown = Array.from(document.querySelectorAll(".boss-vault-match")).map((el) => el.closest(".q-item__label").innerText)
            await screen.openEdit(s.vault(homeId).items.find((item) => item.id === itemId))
            const editing = JSON.stringify(screen.edit.uris)
            screen.edit.uris[0].match = "host"
            screen.edit.uris.push({uri: "  ", match: "origin"}, {uri: "https://www.shop.example", match: "domain"})
            await screen.saveEdit()
            // the module writes its JSON with sorted keys: each entry as its text, a mode after a bar
            const saved = (await s.itemBody(homeId, itemId)).uris.map((entry) => (typeof entry === "string" ? entry : entry.uri + "|" + entry.match))
            // DC-UI-046: New item for a private contact labels the item's name apart from the contact's own Name
            await screen.openEdit(null)
            screen.edit.type = "contact"
            const shownLabels = () => Array.from(document.querySelectorAll(".q-dialog .q-field__label")).map((el) => el.innerText.trim())
            // the fields of the type just chosen: the contact's Email is one of them
            for (let tries = 0; tries < 500 && !shownLabels().includes("Email"); tries++) await new Promise((resolve) => setTimeout(resolve, 10))
            const labels = shownLabels()
            screen.edit.open = false
            return {shown, editing, saved, labels}
        }, itemId)
    },
    then({shown, editing, saved, labels}) {
        shown.length == 2
        shown[0].includes("http://192.168.1.1") && shown[0].includes("This exact address and port")
        shown[1].includes("https://old.example") && shown[1].includes("Never")
        editing == JSON.stringify([{uri: "https://shop.example", match: "domain"}, {uri: "http://192.168.1.1", match: "origin"},
            {uri: "https://old.example", match: "never"}])
        saved.join(" ") == "https://shop.example|host http://192.168.1.1|origin https://old.example|never https://www.shop.example"
        labels.includes("Item name") && labels.filter((label) => label == "Name").length == 1
    }
})

feature("Codes lists the module's codes of the open vaults' seeds, never a seed; Add a code seals a pasted key; a clock off the server's is told", {
    when() {
        const made = page.evaluate(async () => {
            const s = window.BossVaultSession
            // RFC 6238's SHA1 key, as base32
            const seed = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
            store.clockOffsetMs = 60000
            await s.saveItem(homeId, null, {v: 1, type: "otp", name: "Example", fields: {issuer: "Example", account: "ada@example.com",
                totp: "otpauth://totp/Example:ada%40example.com?secret=" + seed + "&issuer=Example"}})
            await s.saveItem(homeId, null, {v: 1, type: "login", name: "Forge", fields: {username: "ada", password: "pw-1", totp: seed}})
            await s.loadItems(s.vault(homeId))
            vm.setUrl("/qapps/Commons/Vault?view=codes")
            return {seed}
        })
        page.waitFor(() => document.querySelectorAll(".boss-vault-code-row .boss-vault-code").length === 2, {timeout: 10})
        return page.evaluate(async ({seed}) => {
            const s = window.BossVaultSession
            const screen = vm.$refs.screen
            const now = screen.codeTime()
            const expected = (await s.otpParse(seed, now)).entries[0]
            // the page draws a code on its own second: at a step's edge it may still show the step before
            const before = (await s.otpParse(seed, now - 30000)).entries[0]
            const rows = Array.from(document.querySelectorAll(".boss-vault-code-row")).map((row) => row.innerText.replace(/\s+/g, " "))
            const shown = Array.from(document.querySelectorAll(".boss-vault-code-row .boss-vault-code")).map((el) => el.innerText.replace(/\s/g, ""))
            const kept = JSON.stringify(s.S.vaults.map((v) => v.items)) + JSON.stringify(screen.codes)
            // the tone by the seconds left: warning from 10, negative from 5
            const tones = [20000, 9000, 4000].map((ms) => {
                screen.codes = Object.assign({}, screen.codes, {probe: {code: "1", next: "2", period: 30, digits: 6, changeAt: screen.codeNow + ms}})
                return screen.codeRow({key: "probe", vaultId: homeId, item: {otp: {period: 30}}}).tone
            })
            // a pasted setup key, read in the module and sealed as a One-time code item
            screen.openAddCode()
            screen.addCode.text = "jbsw y3dp ehpk 3pxp"
            await screen.parseCode()
            const preview = screen.addCode.entries.map((entry) => entry.code.length)
            screen.addCode.issuer = "Pasted Co"
            await screen.saveCodes()
            // sealing and loading the item takes as long as the machine is busy
            for (let tries = 0; tries < 100 && document.querySelectorAll(".boss-vault-code-row").length < 3; tries++)
                await new Promise((resolve) => setTimeout(resolve, 100))
            return {rows, shown, expected: [before.code, expected.code, expected.next], onPage: document.body.innerText.includes(seed), kept: kept.includes(seed),
                skew: (document.querySelector(".boss-vault-skew") || {}).innerText || "", tones, preview, open: screen.addCode.open,
                after: Array.from(document.querySelectorAll(".boss-vault-code-row")).map((row) => row.innerText.replace(/\s+/g, " ")),
                stored: JSON.stringify(store.items).includes(seed) || JSON.stringify(store.items).includes("Pasted Co")}
        }, made)
    },
    then({rows, shown, expected, onPage, kept, skew, tones, preview, open, after, stored}) {
        rows.length == 2
        rows[0].includes("Example")
        rows[0].includes("ada@example.com")
        // the login's seed shows under its name and username
        rows[1].includes("Forge")
        // both seeds are RFC 6238's key: the same code, made by the module now (or its neighbour, at a step's edge)
        shown[0] == shown[1]
        expected.includes(shown[0])
        // no seed on the page, kept by it, or on the server
        onPage == false
        kept == false
        stored == false
        skew.includes("60 s behind")
        tones == ["", "warning", "negative"]
        preview == [6]
        open == false
        after.length == 3
        after.some((row) => row.includes("Pasted Co"))
    }
})

feature("a removal the server refuses leaves no key version behind; a manager's changed key gets access with the stranded wraps remade; a write after the rotation makes a new item key", {
    when() {
        return page.evaluate(async () => {
            const s = window.BossVaultSession
            const config = s.S.config
            await s.makeKey("the first user's long pass phrase")
            await s.saveKey()
            // a second user, with a client of their own
            const other = new MoquiVaultClient({idleMinutes: 0, workerIntegrity: config.integrity.worker, wasmIntegrity: config.integrity.wasm})
            await other.start()
            const keyOf = async (id) => {
                const made = await other.personalMake({personal_key_id: id, user_id: "U2", passphrase: "the other user's pass phrase"})
                store.keys.U2 = {personalKeyId: id, public: made.public}
                const key = await s.publicKeyOf("U2")
                await s.storeCheck(key, await s.fingerprintOf(key.public))
                return key
            }
            const first = await keyOf("pk-u2-1")
            const vaultId = await s.makeVault("Team", "VlSharedKey")
            await s.setMember(vaultId, first, "manage")
            const itemId = await s.saveItem(vaultId, null, {v: 1, type: "login", name: "Shared login", fields: {username: "team", password: "p1"}})
            await s.loadItems(s.vault(vaultId))
            // U2's key changes; the server says U1's wrap was signed by it and must be remade with the change
            const changed = await keyOf("pk-u2-2")
            store.fail.stranded = ["U1"]
            const rewrapped = await s.setMember(vaultId, changed, "manage")
            // the removal refused once: its key version is forgotten, so the same removal works next
            store.fail.removeOnce = true
            let refused = ""
            try { await s.removeMember(vaultId, "U2", false) } catch (err) { refused = err.message }
            await s.removeMember(vaultId, "U2", false)
            const v = s.vault(vaultId)
            const item = v.items.find((entry) => entry.id === itemId)
            await s.saveItem(vaultId, item, {v: 1, type: "login", name: "Shared login", fields: {username: "team", password: "p2"}})
            await s.loadItems(v)
            const body = await s.itemBody(vaultId, itemId)
            // a member list behind the one this browser saw last does not open the vault, until the user says that the server was
            // restored from a backup
            const chainKey = Object.keys(localStorage).find((name) => name.includes(vaultId) && name.includes("chain"))
            const seen = JSON.parse(localStorage.getItem(chainKey))
            await s.lock()
            await s.unlock("the first user's long pass phrase")
            localStorage.setItem(chainKey, JSON.stringify(Object.assign({}, seen, {version: seen.version + 1})))
            const restored = {}
            try { await s.openVault(vaultId) } catch (err) { restored.offered = err.olderChain === "here" }
            await s.forgetSeen(vaultId)
            restored.open = (await s.openVault(vaultId)).open
            const removal = {keyVersion: v.keyVersion, name: v.name, members: v.memberList.map((member) => member.userId)}
            // A recovery entry is signed by the split key. Its maker is the person the member can compare.
            s.S.recoveryKeys = [{recoveryKeyId: "rk-team", record: {maker_user_id: "U2"}}]
            const signers = s.signersToCompare([{signer_user_id: "U1"}, {signer_user_id: "recovery:rk-team"}, {signer_user_id: "U2"}])
            // A comparison belongs to the key that signed it. Replacing our own key asks us to compare U2 again.
            await s.makeKey("the replacement user's long pass phrase")
            await s.saveKey()
            const checkedBeforeComparison = s.checked("U2", changed.public)
            await s.storeCheck(changed, await s.fingerprintOf(changed.public))
            const checkedAfterComparison = s.checked("U2", changed.public)
            other.terminate()
            return {checkedBeforeComparison, checkedAfterComparison, rewrapped, sent: store.membersSent, refused, signers, removal, restored, password: body.fields.password,
                itemKeyVersion: store.items[itemId].itemKeyVersion}
        })
    },
    then({checkedBeforeComparison, checkedAfterComparison, rewrapped, sent, refused, signers, removal, restored, password, itemKeyVersion}) {
        checkedBeforeComparison == false
        checkedAfterComparison == true
        rewrapped == ["U1"]
        sent[sent.length - 1].rewraps == ["U1"]
        refused.includes("changed since")
        signers == ["U2"]
        restored == {offered: true, open: true}
        removal.keyVersion == 2
        removal.members == ["U1"]
        // the header was sealed again under the new key version, and the item key made new at its first write after it
        removal.name == "Team"
        password == "p2"
        itemKeyVersion == 2
    }
})

feature("a masked value shows only when asked for, and the vault locks after the idle time, forgetting it", {
    when() {
        open(0.03)
        const made = page.evaluate(async ([password, secret]) => {
            const s = window.BossVaultSession
            const vaultId = await s.makeVault("Bank", "VlSingleSecret", "VsPassword", password)
            const itemId = await s.saveItem(vaultId, null, {v: 1, type: "login", name: "Bank of Example", fields: {username: "ada", password: secret}})
            await s.loadItems(s.vault(vaultId))
            vm.setUrl("/qapps/Commons/Vault?vaultId=" + encodeURIComponent(vaultId) + "&itemId=" + encodeURIComponent(itemId))
            return {vaultId, itemId}
        }, [PASSWORD, SECRET])
        page.waitFor(() => !!document.querySelector(".boss-vault-field[data-field=password]"))
        const before = page.evaluate((secret) => ({
            onPage: document.body.innerText.includes(secret),
            username: document.querySelector(".boss-vault-field[data-field=username]").innerText,
            kept: JSON.stringify(BossVaultSession.S.vaults.map((v) => v.items.map((item) => ({name: item.name, shown: item.shown})))).includes(secret),
            stored: JSON.stringify(store.items).includes(secret) || JSON.stringify(store.items).includes("Bank of Example")
        }), SECRET)
        // Show, from the keyboard (the test page has no icon font, so an icon's ligature text lies over its neighbour)
        page.locator(".boss-vault-show").focus()
        page.press("Enter")
        page.waitFor((secret) => document.body.innerText.includes(secret), {arg: SECRET})
        const shown = page.evaluate(() => document.querySelector(".boss-vault-field[data-field=password] .boss-vault-value").innerText)
        // no use of the page from here: the idle time passes and the vault locks by itself
        page.waitFor(() => !!document.querySelector(".boss-vault-locked"), {timeout: 15})
        const after = page.evaluate(async ({secret, made}) => {
            const session = window.BossVaultSession
            const row = store.items[made.itemId]
            let worker = ""
            try { await session.openRow(made.vaultId, row) } catch (err) { worker = String(err.message || err) }
            return {onPage: document.body.innerText.includes(secret), idleBanner: !!document.querySelector(".boss-vault-idle"),
                open: session.S.vaults.some((v) => v.open), items: session.S.vaults.reduce((n, v) => n + v.items.length, 0), worker}
        }, {secret: SECRET, made})
        return {before, shown, after}
    },
    then({before, shown, after}) {
        // before Show: the username, not the password; the page keeps no masked value, and the server holds neither
        before.username.includes("ada")
        before.onPage == false
        before.kept == false
        before.stored == false
        // Show asks the worker for that one value
        shown == SECRET
        // the idle time locks it: the value is off the page, nothing is kept open, and the worker holds no vault key
        after.onPage == false
        after.idleBanner == true
        after.open == false
        after.items == 0
        after.worker.includes("locked")
    }
})

feature("leaving the vault for a screen other than the vault's and Contacts locks it; a browser keeps the item revisions it saw", {
    when() {
        open(5)
        return page.evaluate(async (password) => {
            const s = window.BossVaultSession
            const vaultId = await s.makeVault("Home", "VlSingleSecret", "VsPassword", password)
            const itemId = await s.saveItem(vaultId, null, {v: 1, type: "login", name: "Mail", fields: {username: "ada"}})
            const v = s.vault(vaultId)
            await s.loadItems(v)
            const first = Object.assign({}, store.items[itemId])
            await s.saveItem(vaultId, v.items[0], {v: 1, type: "login", name: "Mail", fields: {username: "ada.l"}})
            await s.loadItems(v)
            // the highest revision opened is in localStorage under the user and vault: a client of a page loaded anew tells an older one
            const kept = JSON.parse(localStorage.getItem("moquiVault.revisions.U1." + vaultId) || "{}")[itemId]
            const fresh = new MoquiVaultClient({userId: "U1"})
            const older = (await fresh.revisionsSeen({vault_id: vaultId, items: [{item_id: itemId, revision: 1}]})).older
            // an older body under any revision of its row is told, until the user says that the server was restored from a backup
            Object.assign(store.items[itemId], {bodyCipher: first.bodyCipher, wrappedItemKey: first.wrappedItemKey})
            await s.loadItems(v)
            const told = {warning: !!v.warning, offered: v.forgettable}
            await s.forgetSeen(vaultId)
            const taken = {warning: !!v.warning, username: v.items[0].shown.username}
            const openAfter = async (url, ms) => { vm.setUrl(url); await new Promise((resolve) => setTimeout(resolve, ms)); return s.anyOpen() }
            // a lock is not undone, so the wait after the third of the screens that keep it open is for all three
            const stays = [await openAfter("/qapps/Commons/Contacts?letter=A", 0), await openAfter("/qapps/Commons/Settings/VaultKey", 0),
                await openAfter("/qapps/Admin/Security/RecoveryKeys", 200)]
            let notes = await openAfter("/qapps/Commons/Notes", 0)
            for (let tries = 0; tries < 500 && notes; tries++) {
                await new Promise((resolve) => setTimeout(resolve, 10))
                notes = s.anyOpen()
            }
            return {kept, older, itemId, told, taken, stays, notes}
        }, PASSWORD)
    },
    then({kept, older, itemId, told, taken, stays, notes}) {
        kept == 2
        older == [itemId]
        told == {warning: true, offered: true}
        taken == {warning: false, username: "ada"}
        stays == [true, true, true]
        notes == false
    }
})
