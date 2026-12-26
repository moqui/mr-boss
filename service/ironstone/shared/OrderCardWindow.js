// In the window where a customer's new card is typed (OrderCards.js), the only script of ours. It tells the page that opened the window
// that this page is shown, returned or closed; what became of the card that page asks the server. It never sees a card number: the
// fields are the gateway's, in a frame of its site, and give a token.
// hemp: mr-boss:outline/OrderRecord
;(() => {
    const config = JSON.parse(document.getElementById("card-config").textContent)
    const {entryId, words} = config
    const byId = id => document.getElementById(id)
    const say = text => {
        byId("card-said").textContent = text || ""
    }
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("moqui-card-entry") : null
    const tell = seen => channel?.postMessage({type: "moqui-card-entry", entryId, seen})
    // nothing at the gateway has a hold on the page behind this one
    window.opener = null
    byId("card-close").addEventListener("click", () => window.close())
    const over = (text, closes) => {
        say(text)
        byId("card-close").hidden = false
        tell("returned")
        if (closes) window.close()
    }

    // Each gateway's fields, by fieldsName: setup shows them, and token answers what the gateway made of the card, or throws an error
    // whose message is for the user.
    const script = src =>
        new Promise((resolve, reject) => {
            const element = document.createElement("script")
            element.src = src
            element.onload = resolve
            element.onerror = () => reject(new Error(words.blocked))
            document.head.appendChild(element)
        })
    const fields = {
        paytrace: {
            async setup({clientKey, scriptUrl}) {
                byId("card-fields").id = "pt_hpf_form"
                await script(scriptUrl)
                await window.PTPayment.setup({authorization: {clientKey}})
            },
            async token() {
                try {
                    const {message} = await window.PTPayment.process()
                    return {hpf_token: message.hpf_token, enc_key: message.enc_key}
                } catch (error) {
                    const reasons = [].concat(error?.reason || []).map(reason => reason?.description)
                    throw new Error(reasons.filter(Boolean).join(" ") || words.failed)
                }
            }
        },
        // the test gateway: a button says which card
        test: {
            setup: async () => {},
            token: async button => ({choice: button.value})
        }
    }
    async function send(paymentToken) {
        const response = await fetch(config.storeUrl, {
            method: "POST",
            credentials: "same-origin",
            headers: {Accept: "application/json", "X-CSRF-Token": config.sessionToken},
            body: new URLSearchParams({paymentCardEntryId: entryId, paymentToken: JSON.stringify(paymentToken)})
        })
        return response.json()
    }
    // Says that this page is there and, unless one of its forms leads on, that it was closed: the page that opened it may be cut off
    // from it, and then cannot see that.
    let leaving = false
    function shown() {
        for (const form of document.querySelectorAll("form[action]")) {
            form.addEventListener("submit", () => {
                leaving = true
            })
        }
        window.addEventListener("pagehide", () => leaving || tell("closed"))
        tell("shown")
    }
    async function showFields() {
        const gateway = fields[config.fieldsName]
        const form = byId("card-form")
        shown()
        await gateway.setup(config.fieldValues || {})
        form.addEventListener("submit", async event => {
            event.preventDefault()
            if (form.inert) return
            form.inert = true
            say(words.saving)
            let token
            try {
                token = await gateway.token(event.submitter)
            } catch (error) {
                // the gateway's fields say what is wrong with what was typed, which is corrected there
                say(error.message)
                form.inert = false
                return
            }
            // from here on the card may be there: an answer that is lost is looked for, and nothing is sent again
            const {state, reasonText} = await send(token).catch(() => ({}))
            form.hidden = true
            if (state === "open") {
                say(reasonText || words.failed)
                byId("card-again").hidden = false
                return
            }
            leaving = true
            over(state === "done" ? words.saved : state === "ended" ? reasonText : words.unknown, state === "done")
        })
    }

    if (config.page === "back") over(config.said, config.closes)
    else if (config.page === "said") {
        // not the page of an entry: nobody is told
        say(config.said)
        byId("card-close").hidden = false
    } else if (config.page === "go") {
        tell("shown")
        byId("card-go").submit()
    } else if (config.page === "shown") shown()
    else
        showFields().catch(error => {
            byId("card-form").hidden = true
            say(error?.message || words.blocked)
        })
})()
