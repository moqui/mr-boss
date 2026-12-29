// Commons' vault under another app's root, as mr-home mounts it (Vault.qvue, Contacts/VaultContacts.qvue): its links go to the pages that its
// setup names, going between Vault, Vault key and Contacts of that app keeps it open and any other page locks it, another app's vault starts
// anew, and what the app leaves out and says is so. The page is VaultLock's, over the same stand-in for the vault services. No key is made.
// Run: ./moq test-client mr-boss --offline --spec VaultHome (an offline spec: it needs no server)
const PAGE = `<!doctype html><html><head></head>
    <body><div id="app"></div><script src="/libs/vue/vue.global.prod.js"></script>
    <script src="/libs/quasar/quasar.umd.prod.js"></script><script src="/js/MoquiLib.js"></script>
    <script src="/js/WebrootVue.qvt.js"></script><script src="/files/component/mr-boss/test/client/pages/VaultStandIn.js"></script></body></html>`
let page
spec({
    server: false,
    timeout: 20,
    setupSpec() {
        page = browser.newPage({viewport: {width: 1280, height: 900}, settleAfterAction: false})
        page.setContent(PAGE)
        page.waitFor(() => !!window.mountVault)
        page.evaluate(async () => {
            const linksOf = (root, more) => ({
                vault: "/qapps/" + root + "/Vault" + more,
                vaultKey: "/qapps/" + root + "/Settings/VaultKey" + more,
                account: (more ? "/qapps/Today" : "/qapps/Commons") + "/Settings/Account" + more
            })
            const config = {
                userId: "U1",
                username: "carol",
                idleMinutes: 15,
                clipboardSeconds: 30,
                recoveryHolder: false,
                integrity: {},
                itemTypes: []
            }
            window.HOME = {
                ...config,
                links: linksOf("HomeCommons", "?householdPartyId=H1"),
                hide: {vaultRecovery: true},
                words: {vaultNote: "Yours alone."}
            }
            window.WORK = {...config, links: linksOf("Commons", ""), hide: {}, words: {}}
            await mountVault(HOME)
            // where the root was sent, and the page it shows
            window.went = []
            window.show = path => {
                vm.currentPathList = path.split("/")
            }
            vm.addUrlListener(url => went.push(url))
            return true
        })
        page.waitFor(() => !!(window.BossVaultSession && BossVaultSession.S.personal && BossVaultSession.S.config))
    },
    cleanupSpec() {
        page?.close()
    }
})

feature("the vault's links stay in the app that mounts it, and its own words are there", {
    when() {
        return page.evaluate(async () => {
            const {screen, contacts} = vm.$refs
            show("HomeCommons/Vault")
            for (const name of ["vault", "vaultKey", "account", "elsewhere"]) screen.go(name)
            contacts.openVault()
            contacts.openItem({vaultId: "V1", id: "I1"})
            await Vue.nextTick()
            return {went: went.splice(0), note: document.body.innerText.includes("Yours alone.")}
        })
    },
    then({went, note}) {
        went ==
            [
                "/qapps/HomeCommons/Vault?householdPartyId=H1",
                "/qapps/HomeCommons/Settings/VaultKey?householdPartyId=H1",
                "/qapps/Today/Settings/Account?householdPartyId=H1",
                "/qapps/HomeCommons/Vault",
                "/qapps/HomeCommons/Vault?vaultId=V1&itemId=I1"
            ]
        note == true
    }
})

feature("Contacts of the same app keeps the vault open, and no other page", {
    when() {
        return page.evaluate(() => {
            const kept = urls => urls.filter(url => BossVaultSession.keepsOpen("/qapps/" + url)).join()
            return {
                stays: kept([
                    "HomeCommons/Contacts?letter=A",
                    "HomeCommons/Contacts/ContactDetail",
                    "HomeCommons/Settings/VaultKey"
                ]),
                leaves: kept(["HomeCommons/Notes", "Commons/Contacts", "Today", "Household/People", "AppList"])
            }
        })
    },
    then({stays, leaves}) {
        stays == "HomeCommons/Contacts?letter=A,HomeCommons/Contacts/ContactDetail,HomeCommons/Settings/VaultKey"
        leaves == ""
    }
})

feature("a home's warning of a password that nobody finds again is said, a business's recovery is not offered, and with the vault off nothing is asked", {
    when() {
        return page.evaluate(async () => {
            const {S, init} = BossVaultSession
            const {screen} = vm.$refs
            const text = async selector => {
                for (let i = 0; i < 20 && !document.querySelector(selector); i++) await new Promise(done => setTimeout(done, 25))
                return document.querySelector(selector)?.innerText || ""
            }
            const shown = async words => {
                S.config = {...S.config, words, hide: {vaultRecovery: !!words.vaultWarning}}
                Object.assign(screen.make, {open: true, step: "warn"})
                await Vue.nextTick()
                const warning = await text(".boss-vault-warning .q-banner")
                screen.make.open = false
                screen.members.open = true
                await Vue.nextTick()
                await text(".q-dialog .q-list")
                const recovery = Array.from(document.querySelectorAll(".q-dialog"), one => one.innerText).join().includes("Organization recovery")
                screen.members.open = false
                await new Promise(done => setTimeout(done, 400))
                return [warning.includes("Not who organizes."), recovery].join()
            }
            const entries = [{version: 1, members: [{user_id: "U1", key_id: "K1", role: "manage"}]}]
            S.vaults.push({vaultId: "V9", name: "Ours", open: true, lockEnumId: "VlSharedKey", roleEnumId: "VrManage", ownerUserId: "U1", keyVersion: 1,
                revision: 1, items: [], entries, memberList: [], leftUserIds: []})
            vm.currentParameters = {vaultId: "V9"}
            const [home, work] = [await shown({vaultWarning: "Not who organizes."}), await shown({})]
            vm.currentParameters = {}
            // the setup of somebody who has no vault here
            const {request} = moqui
            moqui.request = () => Promise.resolve({json: {off: "Not turned on.", hide: {}, words: {}, links: HOME.links}})
            const from = store.sent.length
            await init("/apps/HomeTest/Vault")
            const asked = store.sent.slice(from).filter(line => line.includes("/rest/s1/vault")).length
            moqui.request = request
            return {home, work, asked, off: S.config.off}
        })
    },
    then({home, work, asked, off}) {
        home == "true,false"
        work == "false,true"
        off == "Not turned on."
        asked == 0
    }
})

feature("the vault of the business's Commons, in the same tab, starts anew with its own people, pages and words", {
    when() {
        return page.evaluate(async () => {
            const session = BossVaultSession
            const {S} = session
            S.names.U9 = "Somebody at home"
            const had = S.lockCount
            // the same app's other page asks nothing again
            await session.init("/apps/HomeCommons/Settings/VaultKey")
            const same = S.lockCount === had && S.names.U9 === "Somebody at home"
            const {request} = moqui
            moqui.request = url => {
                store.sent.push("GET " + url)
                return Promise.resolve({json: WORK})
            }
            await session.init("/apps/Commons/Vault")
            const asked = store.sent.filter(line => line.endsWith("/setup")).pop()
            moqui.request = request
            return {
                same,
                locked: S.lockCount > had,
                names: Object.keys(S.names).length,
                asked,
                vault: S.config.links.vault,
                keeps: ["Commons", "HomeCommons"].map(app => session.keepsOpen("/qapps/" + app + "/Contacts"))
            }
        })
    },
    then({same, locked, names, asked, vault, keeps}) {
        same == true
        locked == true
        names == 0
        asked == "GET /apps/Commons/Vault/setup"
        vault == "/qapps/Commons/Vault"
        keeps == [true, false]
    }
})
