// Settlement screen state is a draft only, kept by Mantle behind a draft ID. Mantle owns eligibility, previews, money,
// posting, confirmation and the operation key.
// hemp: mr-boss:outline/SettlementWorkbench
const lib = ec.resource.script("component://mr-boss/service/ironstone/accounting/AccountingLib.js")
const {policy, array, plain, rows, day} = lib
const native = "mantle.account.PaymentServices."
const kinds = lib.settlementKinds
const maxDraftBytes = 262144
const adjustmentLabels = {ItemWriteOff: ec.l10n.localize("Write-off"), ItemPromptDiscount: ec.l10n.localize("Discount")}

const itemToken = lib.settlementToken
// The two sides a workbench settles: a customer's receivables (Receivables/ReceivablesWorkbench) and a supplier's payables
// (Payables/PayablesWorkbench), each with its permissions, the names of its documents and its screens.
const sides = {
    receivable: {
        name: "Receivable",
        read: ["arRead", "paymentRead", "reportRead", "admin", "systemAdmin"],
        edit: "arEdit",
        party: "Customer",
        kinds: {
            invoice: ec.l10n.localize("Invoice"),
            credit: ec.l10n.localize("Credit"),
            payment: ec.l10n.localize("Receipt"),
            paymentTarget: ec.l10n.localize("Payment")
        },
        invoiceDetail: "Receivables/InvoiceDetail",
        workbench: "Receivables/ReceivablesWorkbench",
        title: ec.l10n.localize("Allocate receipts and credits"),
        hint: ec.l10n.localize("Choose a customer and currency. Balances are current; the dates limit the documents listed."),
        sources: ec.l10n.localize("Available receipts and credits"),
        sourceLabel: ec.l10n.localize("Receipt or credit"),
        targetLabel: ec.l10n.localize("Invoice or payment"),
        sourceRows: ec.l10n.localize("Receipts##cash"),
        targetRows: ec.l10n.localize("Invoices"),
        targetPayments: ec.l10n.localize("Payments"),
        resetHint: ec.l10n.localize("Changing the customer, currency or dates starts a new selection."),
        clearedHint: ec.l10n.localize("The selection was cleared for the new customer, currency or dates.")
    },
    payable: {
        name: "Payable",
        read: ["apRead", "paymentRead", "reportRead", "admin", "systemAdmin"],
        edit: "apEdit",
        party: "Supplier",
        kinds: {
            invoice: ec.l10n.localize("Bill"),
            credit: ec.l10n.localize("Supplier credit"),
            payment: ec.l10n.localize("Payment"),
            paymentTarget: ec.l10n.localize("Supplier refund")
        },
        invoiceDetail: "Payables/BillDetail",
        workbench: "Payables/PayablesWorkbench",
        title: ec.l10n.localize("Apply supplier credits and payments"),
        hint: ec.l10n.localize("Choose a supplier and currency. Balances are current; a bill's discount is open through its date."),
        sources: ec.l10n.localize("Available payments and supplier credits"),
        sourceLabel: ec.l10n.localize("Payment or supplier credit"),
        targetLabel: ec.l10n.localize("Bill or supplier refund"),
        sourceRows: ec.l10n.localize("Payments"),
        targetRows: ec.l10n.localize("Bills"),
        targetPayments: ec.l10n.localize("Supplier refunds"),
        resetHint: ec.l10n.localize("Changing the supplier, currency or dates starts a new selection."),
        clearedHint: ec.l10n.localize("The selection was cleared for the new supplier, currency or dates.")
    }
}
const sideOf = direction => sides[direction] || sides.receivable
// The side a request names, receivables when it names none.
function directionOf(parameters) {
    const direction = parameters.direction || "receivable"
    if (!sides[direction]) throw new Error(ec.l10n.localize("Choose receivables or payables"))
    return direction
}

function parseDraft(value) {
    if (value == null || value === "") return {allocations: [], adjustments: []}
    if (typeof value !== "string" || value.length > maxDraftBytes) throw new Error(ec.l10n.localize("The settlement selection is too large"))
    const draft = JSON.parse(value)
    if (!draft || !Array.isArray(draft.allocations) || !Array.isArray(draft.adjustments))
        throw new Error("The settlement selection is not available; choose the open items again")
    if (draft.allocations.length > 200 || draft.adjustments.length > 50)
        throw new Error(ec.l10n.localize("Choose at most 200 allocations and 50 adjustments"))
    return {
        scope: draft.scope,
        allocations: draft.allocations.map((row, index) => ({
            rowId: "allocation-" + index,
            sourceToken: String(row.sourceToken || ""),
            targetToken: String(row.targetToken || ""),
            amount: String(row.amount ?? "")
        })),
        adjustments: draft.adjustments.map((row, index) => ({
            rowId: "adjustment-" + index,
            targetToken: String(row.targetToken || ""),
            itemTypeEnumId: String(row.itemTypeEnumId || ""),
            amount: String(row.amount ?? ""),
            glAccountId: String(row.glAccountId || ""),
            reason: String(row.reason || "")
        }))
    }
}

function selection(draft) {
    const versions = new Map()
    const add = token => {
        const item = itemToken(token)
        if (versions.has(item.key) && versions.get(item.key) !== item.version)
            throw new Error(ec.l10n.localize("An item has different reviewed revisions. Choose it again in each allocation before previewing"))
        versions.set(item.key, item.version)
        return item
    }
    const allocations = draft.allocations.map(row => {
        const source = add(row.sourceToken),
            target = add(row.targetToken)
        if (!["payment", "credit"].includes(source.kind) || !["invoice", "paymentTarget"].includes(target.kind))
            throw new Error(ec.l10n.localize("Choose a receipt or credit and an invoice or payment target"))
        return {sourceKey: source.key, targetKey: target.key, amount: row.amount}
    })
    const adjustments = draft.adjustments.map(row => {
        const target = add(row.targetToken)
        if (target.kind !== "invoice") throw new Error(ec.l10n.localize("Choose an invoice for the adjustment"))
        return {
            invoiceId: target.id,
            itemTypeEnumId: row.itemTypeEnumId,
            amount: row.amount,
            glAccountId: row.glAccountId,
            reason: row.reason
        }
    })
    if (versions.size > 200) throw new Error(ec.l10n.localize("Choose at most 200 distinct open items in one settlement"))
    return {allocations, adjustments, sourceVersions: Object.fromEntries(versions)}
}

function scope(parameters, edit = false) {
    const direction = directionOf(parameters),
        side = sideOf(direction)
    const access = lib.access(
        parameters,
        side.read,
        ec.resource.expand(ec.l10n.localize("${name} settlement read authority is required"), "", {
            name: ec.l10n.localize(side.name)
        })
    )
    const cap = access.capabilities
    if (edit && !cap[side.edit])
        throw new Error(
            ec.resource.expand(ec.l10n.localize("${name} editing authority is required"), "", {
                name: ec.l10n.localize(side.name)
            })
        )
    const today = policy.todayOf(access.organizationPartyId)
    return {
        organizationPartyId: access.organizationPartyId,
        partyId: parameters.partyId || null,
        direction,
        currencyUomId:
            parameters.currencyUomId ||
            (access.organizationPartyId ? policy.preference(access.organizationPartyId).baseCurrencyUomId : null),
        asOfDate: day(parameters.asOfDate || today),
        effectiveDate: day(parameters.effectiveDate || today),
        capabilities: cap
    }
}

function draftScope(current) {
    return Object.fromEntries(
        ["organizationPartyId", "partyId", "direction", "currencyUomId", "asOfDate", "effectiveDate"].map(key => [
            key,
            current[key]
        ])
    )
}

function scopedDraft(value, current) {
    const draft = parseDraft(value)
    if (
        draft.scope &&
        Object.keys(draftScope(current)).some(key => String(draft.scope[key] || "") !== String(current[key] || ""))
    )
        throw new Error(
            "The selected items belong to another " +
                sideOf(current.direction).party.toLowerCase() +
                ", currency or date selection. Start a new selection"
        )
    draft.scope = draftScope(current)
    return draft
}

// The user's draft kept by Mantle, as JSON; none for a missing, expired or other user's draft.
function storedDraft(draftId) {
    return draftId ? policy.call(native + "get#SettlementDraft", {draftId}).draftJson || null : null
}
function editDraft(parameters) {
    const current = scope(parameters, true)
    const draft = scopedDraft(storedDraft(parameters.draftId), current)
    const action = parameters.draftAction
    const adjustment = /Adjustment$/.test(action || "")
    const list = adjustment ? draft.adjustments : draft.allocations
    const index = list.findIndex(row => row.rowId === parameters.rowId)
    if (/^remove/.test(action || "")) {
        if (index < 0) throw new Error(ec.l10n.localize("The selected allocation is not available"))
        list.splice(index, 1)
    } else {
        const target = itemToken(parameters.targetToken)
        const row = adjustment
            ? {
                  targetToken: parameters.targetToken,
                  itemTypeEnumId: String(parameters.itemTypeEnumId || ""),
                  amount: String(parameters.amount ?? ""),
                  glAccountId: parameters.glAccountId || "",
                  reason: String(parameters.reason || "")
              }
            : {sourceToken: parameters.sourceToken, targetToken: parameters.targetToken, amount: String(parameters.amount ?? "")}
        if (adjustment && target.kind !== "invoice") throw new Error(ec.l10n.localize("Choose an invoice for the adjustment"))
        if (
            !adjustment &&
            (!["payment", "credit"].includes(itemToken(parameters.sourceToken).kind) ||
                !["invoice", "paymentTarget"].includes(target.kind))
        )
            throw new Error(ec.l10n.localize("Choose a receipt or credit and an invoice or payment target"))
        if (/^update/.test(action || "")) {
            if (index < 0) throw new Error(ec.l10n.localize("The selected allocation is not available"))
            list[index] = row
        } else if (/^add/.test(action || "")) list.push(row)
        else throw new Error(ec.l10n.localize("Choose a settlement action"))
    }
    if (draft.allocations.length > 200 || draft.adjustments.length > 50)
        throw new Error(ec.l10n.localize("Choose at most 200 allocations and 50 adjustments"))
    const draftJson = JSON.stringify(draft)
    if (draftJson.length > maxDraftBytes) throw new Error(ec.l10n.localize("The settlement selection is too large"))
    const stored = policy.call(native + "store#SettlementDraft", {
        draftId: parameters.draftId || null,
        organizationPartyId: current.organizationPartyId,
        direction: current.direction,
        draftJson
    })
    return {draftId: stored.draftId}
}

function previewRequest(parameters) {
    const current = scope(parameters, true)
    const draft = scopedDraft(storedDraft(parameters.draftId), current)
    return Object.assign(draftScope(current), selection(draft))
}

function retainedDraft(preview) {
    const versions = preview.sourceVersions || {}
    return {
        scope: draftScope({
            organizationPartyId: preview.organizationPartyId,
            partyId: preview.partyId,
            direction: preview.direction || "receivable",
            currencyUomId: preview.currencyUomId,
            asOfDate: preview.selectionThroughDateText || day(preview.selectionThroughDate || preview.asOfDate),
            effectiveDate: preview.accountingDateText || day(preview.effectiveDate)
        }),
        allocations: array(preview.allocationRows).map(row => ({
            sourceToken: row.sourceKey + "~" + versions[row.sourceKey],
            targetToken: row.targetKey + "~" + versions[row.targetKey],
            amount: String(row.amount)
        })),
        adjustments: array(preview.adjustmentRows).map(row => {
            const key = "invoice:" + encodeURIComponent(row.invoiceId)
            return {
                targetToken: key + "~" + versions[key],
                itemTypeEnumId: row.itemTypeEnumId,
                amount: String(row.amount),
                glAccountId: row.glAccountId,
                reason: row.reason
            }
        })
    }
}

// A settlement review for the side's SettlementReview, every part present; its ledger and posting rows are those of the
// review screens' shared sections.
function reviewPresentation(retained, organizationPartyId = retained.organizationPartyId, direction = "receivable") {
    const currencyUomId = retained.currencyUomId,
        side = sideOf(direction)
    const after = new Map(rows(retained.afterBalances).map(row => [row.sourceKey, row]))
    const labelFor = key => {
        const item = itemToken(key + "~retained")
        return ec.resource.expand("${kind} ${id}", "", {
            kind: side.kinds[item.kind] || ec.l10n.localize("Document"),
            id: item.id
        })
    }
    const results = {
        allocationResults: rows(retained.results?.allocationResults).map(row =>
            Object.assign(row, {currencyUomId, sourceLabel: labelFor(row.sourceKey), targetLabel: labelFor(row.targetKey)})
        ),
        adjustmentResults: rows(retained.results?.adjustmentResults).map(row => Object.assign(row, {currencyUomId})),
        remainingRows: rows(retained.results?.remainingRows).map(row =>
            Object.assign(row, {currencyUomId: row.currencyUomId || currencyUomId})
        ),
        settlementId: retained.results?.settlementId || null
    }
    const hasResults = !!results.settlementId
    const canReadLedger = retained.capabilities?.canReadLedger === true
    const shown = plain(retained)
    return Object.assign(shown, {
        selectionThroughDate: retained.selectionThroughDateText || day(retained.selectionThroughDate),
        allocationRows: rows(retained.allocationRows).map(row =>
            Object.assign(row, {
                sourceLabel: ec.resource.expand("${kind} ${id}", "", {
                    kind: side.kinds[row.sourceKind] || ec.l10n.localize("Source"),
                    id: row.sourceId
                }),
                targetLabel: ec.resource.expand("${kind} ${id}", "", {
                    kind: side.kinds[row.targetKind] || ec.l10n.localize("Document"),
                    id: row.targetId
                })
            })
        ),
        adjustmentRows: rows(retained.adjustmentRows).map(row =>
            Object.assign(row, {
                accountLabel: [row.accountCode, row.accountName].filter(Boolean).join(" · ") || row.glAccountId
            })
        ),
        balanceRows: rows(retained.beforeBalances).map(row => ({
            sourceKey: row.sourceKey,
            label: ec.resource.expand("${kind} ${id}", "", {
                kind: side.kinds[row.sourceKind] || ec.l10n.localize("Document"),
                id: row.sourceId
            }),
            currencyUomId,
            beforeRemaining: row.remaining,
            afterRemaining: after.get(row.sourceKey)?.remaining
        })),
        ledgerPreviewRows: lib.ledgerPreviewRows(retained.ledgerPreview, currencyUomId, retained.accountingDateText),
        hasResults,
        canReadLedger,
        canConfirm: retained.canApply === true && !hasResults,
        confirmation: ec.resource.expand(ec.l10n.localize("Apply this settlement for ${party} on ${date}?"), "", {
            party: retained.partyName || retained.partyId || "",
            date: retained.accountingDateText || ""
        }),
        factRows: lib.factRows([
            [ec.l10n.localize(side.party), retained.partyName || retained.partyId],
            [ec.l10n.localize("Settlement date"), retained.accountingDateText],
            [ec.l10n.localize("Documents through"), retained.selectionThroughDateText || shown.selectionThroughDateText],
            [ec.l10n.localize("Expires"), shown.expiresDateText]
        ]),
        confirmParameters: {
            organizationPartyId,
            previewId: retained.previewId,
            inputHash: retained.inputHash,
            operationKey: retained.operationKey
        },
        postingResultRows: lib.postingResultRows(
            [...results.allocationResults, ...results.adjustmentResults].flatMap(row => array(row.acctgTransIds)),
            canReadLedger
        ),
        outputResultRows: [],
        results
    })
}

// The workbench: the customer's open items, a page of each kind, and the user's draft of allocations and adjustments.
function workbench(parameters) {
    const current = scope(parameters)
    const stored = storedDraft(parameters.draftId)
    const incoming = parseDraft(stored)
    const changedScope =
        incoming.scope &&
        Object.keys(draftScope(current)).some(key => String(incoming.scope[key] || "") !== String(current[key] || ""))
    const selectionReset = !!changedScope && parameters.filterSubmit === "Y"
    const draft = scopedDraft(selectionReset ? null : stored, current)
    const pageByKind = Object.fromEntries(
        kinds.map(kind => [
            kind,
            {
                pageIndex: Number(parameters.pageIndex ?? parameters[kind + "RowsPageIndex"] ?? 0),
                pageSize: Number(parameters.pageSize ?? parameters[kind + "RowsPageSize"] ?? 10)
            }
        ])
    )
    const selectedKeys = Array.from(
        new Set([
            ...draft.allocations.flatMap(row => [itemToken(row.sourceToken).key, itemToken(row.targetToken).key]),
            ...draft.adjustments.map(row => itemToken(row.targetToken).key)
        ])
    )
    if (selectedKeys.length > 200) throw new Error(ec.l10n.localize("Choose at most 200 distinct open items in one settlement"))
    const requested = !!(current.organizationPartyId && current.partyId && current.currencyUomId)
    const found = requested
        ? policy.call(
              native + "find#OpenItems",
              Object.assign(draftScope(current), {
                  dueBucket: parameters.dueBucket,
                  text: parameters.text,
                  pageByKind,
                  selectedKeyList: selectedKeys
              })
          )
        : {}
    const hasReadResult = found.capabilities?.canRead === true && typeof found.complete === "boolean"
    const rowMap = new Map()
    const output = {}
    const pageInfo = found.pageInfo || {}
    const route = row => {
        const parsed = itemToken(row.sourceKey + "~" + row.version)
        return Object.assign({}, row, {
            kindLabel: sideOf(current.direction).kinds[parsed.kind],
            label: row.description || row.sourceId || parsed.id,
            dateText: row.accountingDateText || row.dateText,
            holdText: array(row.reasons).includes("INVOICE_HELD") ? "On hold" : "",
            detailUrl:
                parsed.kind === "payment" || parsed.kind === "paymentTarget"
                    ? "Payments/PaymentDetail"
                    : sideOf(current.direction).invoiceDetail,
            routeParameters: lib.recordParameters(current.organizationPartyId, parsed.id)
        })
    }
    for (const kind of kinds) {
        const list = rows(found[kind + "Rows"]).map(route)
        for (const row of list) rowMap.set(row.sourceKey, row)
        output[kind + "Rows"] = list
        Object.assign(output, lib.paging(pageInfo[kind], kind + "Rows", null, pageByKind[kind].pageSize))
    }
    for (const row of rows(found.selectedRows)) rowMap.set(row.sourceKey, route(row))
    const tokenLabel = token => {
        const item = itemToken(token),
            row = rowMap.get(item.key)
        return {
            label: row ? row.kindLabel + " " + row.sourceId : item.id,
            changed: !!row && String(row.version) !== item.version,
            unavailable: !row,
            remaining: row?.remaining
        }
    }
    const allocations = draft.allocations.map((row, index) => {
        const source = tokenLabel(row.sourceToken),
            target = tokenLabel(row.targetToken)
        return Object.assign({}, row, {
            rowId: "allocation-" + index,
            draftAction: "updateAllocation",
            sourceLabel: source.label,
            targetLabel: target.label,
            reviewNote:
                source.unavailable || target.unavailable
                    ? ec.l10n.localize("A selected item is no longer available")
                    : source.changed || target.changed
                      ? ec.l10n.localize("An item changed; choose its current version before previewing")
                      : "",
            sourceRemaining: source.remaining,
            targetRemaining: target.remaining,
            currencyUomId: current.currencyUomId
        })
    })
    const accounts =
        draft.adjustments.length && current.capabilities[sideOf(current.direction).edit]
            ? policy.call(native + "find#SettlementAdjustmentAccounts", {
                  organizationPartyId: current.organizationPartyId,
                  direction: current.direction,
                  effectiveDate: current.effectiveDate,
                  selectedIdList: Array.from(new Set(draft.adjustments.map(row => row.glAccountId).filter(Boolean)))
              })
            : {}
    const accountLabels = Object.fromEntries(
        [...rows(accounts.accountRows || accounts.rows), ...rows(accounts.selectedRows)].map(row => [
            row.glAccountId,
            [row.accountCode || row.glAccountCode, row.accountName || row.glAccountName].filter(Boolean).join(" · ") ||
                row.glAccountId
        ])
    )
    const adjustments = draft.adjustments.map((row, index) =>
        Object.assign({}, row, {
            rowId: "adjustment-" + index,
            draftAction: "updateAdjustment",
            targetLabel: tokenLabel(row.targetToken).label,
            kindLabel: adjustmentLabels[row.itemTypeEnumId] || row.itemTypeEnumId,
            accountLabel: row.glAccountId ? accountLabels[row.glAccountId] || row.glAccountId : ec.l10n.localize("Choose a posting account"),
            currencyUomId: current.currencyUomId
        })
    )
    const draftId = selectionReset ? null : parameters.draftId || null
    const filters = Object.assign(draftScope(current), {text: parameters.text || "", dueBucket: parameters.dueBucket || ""})
    return Object.assign(output, filters, {
        draftId,
        draftAllocations: allocations,
        draftAdjustments: adjustments,
        workbenchLabels: labels(current.direction),
        workbench: {
            scope: filters,
            canEdit:
                !!current.capabilities[sideOf(current.direction).edit] && hasReadResult && found.capabilities?.canApply === true,
            ready: !!(current.organizationPartyId && current.partyId && current.currencyUomId),
            hasOpenItemResult: !requested || hasReadResult,
            unavailable: requested && !hasReadResult,
            complete: !requested || (hasReadResult && found.complete === true && !found.incomplete),
            errors: array(found.errors),
            selectionThroughDate: found.selectionThroughDateText || current.asOfDate,
            balanceAsOfDate: found.balanceAsOfDate || null,
            balanceBasis: found.balanceBasis || "current",
            hasDraft: !!(draft.allocations.length || draft.adjustments.length),
            selectionReset,
            filters,
            editParameters: Object.assign({}, filters, {draftId}),
            addAllocationParameters: Object.assign({}, filters, {draftId, draftAction: "addAllocation"}),
            addAdjustmentParameters: Object.assign({}, filters, {draftId, draftAction: "addAdjustment"}),
            scopeParameters: Object.assign({}, filters, {draftId: ""})
        }
    })
}

// Whether the user's draft (draftId) still holds what a review was prepared from: the same allocations, adjustments,
// amounts and reviewed revisions. A draft changed after its review (Back to selection, an amount saved) makes the review
// stale: confirming it would post what the user has since replaced (ACC-UI-033). With no draft named, or one no longer
// kept (expired, or applied), there is nothing to compare.
function sameSelection(a, b) {
    const amount = value => toDecimal(String(value ?? "0") || "0")
    const sameAmount = (x, y) => amount(x).compare(amount(y)) === 0
    const byAllocation = rows => [...rows].sort((x, y) => (x.sourceKey + "|" + x.targetKey).localeCompare(y.sourceKey + "|" + y.targetKey))
    const byAdjustment = rows =>
        [...rows].sort((x, y) =>
            [x.invoiceId, x.itemTypeEnumId, x.glAccountId, x.reason].join("|").localeCompare([y.invoiceId, y.itemTypeEnumId, y.glAccountId, y.reason].join("|"))
        )
    if (a.allocations.length !== b.allocations.length || a.adjustments.length !== b.adjustments.length) return false
    const allocationsA = byAllocation(a.allocations),
        allocationsB = byAllocation(b.allocations)
    if (allocationsA.some((row, at) => row.sourceKey !== allocationsB[at].sourceKey || row.targetKey !== allocationsB[at].targetKey || !sameAmount(row.amount, allocationsB[at].amount)))
        return false
    const adjustmentsA = byAdjustment(a.adjustments),
        adjustmentsB = byAdjustment(b.adjustments)
    if (
        adjustmentsA.some((row, at) => {
            const other = adjustmentsB[at]
            return (
                ["invoiceId", "itemTypeEnumId", "glAccountId", "reason"].some(field => String(row[field] || "") !== String(other[field] || "")) ||
                !sameAmount(row.amount, other.amount)
            )
        })
    )
        return false
    const versionsA = a.sourceVersions || {},
        versionsB = b.sourceVersions || {}
    const keys = new Set([...Object.keys(versionsA), ...Object.keys(versionsB)])
    return [...keys].every(key => String(versionsA[key]) === String(versionsB[key]))
}
function draftStillReviewed(retained, draftId) {
    if (!draftId || !retained?.previewId) return true
    const stored = storedDraft(draftId)
    if (!stored) return true
    try {
        return sameSelection(selection(parseDraft(stored)), selection(retainedDraft(retained)))
    } catch (error) {
        return false
    }
}

// The settlement review the side's SettlementReview shows, every part present: a review that does not exist, expired or
// is another user's has reviewFound false. The way back to the selection carries the review's party, currency and dates
// and the user's draft (draftId). Refuses a user without the side's read authority and a review of the other side.
function settlementReview(parameters) {
    const current = scope(parameters)
    const retained = parameters.previewId
        ? lib.optional(
              native + "get#SettlementPreview",
              {previewId: parameters.previewId, organizationPartyId: current.organizationPartyId},
              "Settlement review " + parameters.previewId
          )
        : null
    if (retained?.direction && retained.direction !== current.direction)
        throw new Error(ec.l10n.localize("This review belongs to the other workbench"))
    const reviewFound = !!retained?.previewId
    const selection = reviewFound ? retainedDraft(retained).scope : draftScope(current)
    const review = reviewPresentation(reviewFound ? retained : {}, current.organizationPartyId, current.direction)
    // a review whose draft changed since is not confirmed (ACC-UI-033); the draft goes with the confirmation, which checks
    // it again (check#SettlementReviewCurrent)
    review.staleSelection = reviewFound && !review.hasResults && !draftStillReviewed(retained, parameters.draftId)
    if (review.staleSelection) review.canConfirm = false
    review.confirmParameters = Object.assign({}, review.confirmParameters, {draftId: parameters.draftId || ""})
    return {
        previewId: parameters.previewId || "",
        draftId: parameters.draftId || "",
        reviewFound,
        settlementReview: review,
        workbenchLabels: labels(current.direction),
        selectionParameters: Object.assign({}, selection, {draftId: parameters.draftId || ""}),
        newSelectionParameters: Object.assign({}, selection, {draftId: ""})
    }
}

// Refuses to confirm a review whose draft changed after it was prepared (ACC-UI-033); a review already applied, or one
// with no draft named, passes, so the saved result can still be read.
function checkReviewCurrent(parameters) {
    const current = scope(parameters)
    if (!parameters.previewId || !parameters.draftId) return {current: true}
    const retained = policy.call(native + "get#SettlementPreview", {
        previewId: parameters.previewId,
        organizationPartyId: current.organizationPartyId
    })
    if (retained?.results?.settlementId || draftStillReviewed(retained, parameters.draftId)) return {current: true}
    throw new Error(ec.l10n.localize("STALE_REVIEW: The selection changed after this review was prepared. Go back to the selection and preview it again"))
}

// The texts and paths of a side's workbench and review screens (template/AccountingWorkbench.xml).
function labels(direction) {
    const side = sideOf(direction)
    return Object.assign({}, side, {direction, review: side.workbench.split("/")[0] + "/SettlementReview"})
}
// The workbench and review contexts, and the draft edit and preview request of the workbench's services.
const operations = {workbench, settlementReview, editDraft, previewRequest, checkReviewCurrent}
function execute(op, parameters) {
    if (!operations[op]) throw new Error("Unknown settlement screen operation " + op)
    return operations[op](parameters)
}
// The draft forms are also exported for the specs that check them.
;({execute, parseDraft, selection, retainedDraft})
