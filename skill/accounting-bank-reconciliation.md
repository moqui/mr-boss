---
name: accounting-bank-reconciliation
title: Reconciling a bank statement
description: Use when the user imports a bank statement, matches or clears bank lines, asks why a statement does not balance, or reconciles a statement.
kind: procedure
aliases: [reconcile the bank, bank rec, bank reconciliation, match bank lines, clear bank lines, statement difference, import bank statement, finish the statement, unmatched bank transactions, bank feed]
screens: [/qapps/Accounting/Banking/StatementImport, /qapps/Accounting/Banking/UnmatchedTransactions, /qapps/Accounting/Banking/Reconciliations, /qapps/Accounting/Banking/ReconciliationDetail, /qapps/Accounting/Banking/BankRules]
risk: confirm
---
Bank lines come from the bank's statements, and each is matched with the payment, deposit or ledger entry it records, or
cleared as not reconciled with a reason. A statement finishes when every line of its period is cleared and its difference is
zero. Banking is for treasury and finance; read it as the signed-in user. Never import, match, clear or finish for the user,
and never make a payment or a journal entry to explain a line: the user does that on its own screen.

## Steps
1. Open the statement: `screen go=/qapps/Accounting/Banking/ReconciliationDetail?bankReconciliationId=<the statement>`, or
   find it on Statements (`/qapps/Accounting/Banking/Reconciliations`). A new statement starts there with its reference, days
   and closing balance; only an account's first takes an opening balance.
2. Read the totals: Opening, Cleared in, Cleared out, Closing, Difference and Lines to clear. Then the lines of the period,
   each Open, Matched or Not reconciled, and Cleared by this statement, In another statement or Not cleared.
3. For the open lines, say what Match would find (payments, deposits and ledger entries of the same amount near the line's
   date) and what the bank rules suggest (Open lines, `/qapps/Accounting/Banking/UnmatchedTransactions`). A line with no
   match, such as a bank fee, is cleared with Not reconciled and a reason. Name only what the page shows; never guess a
   match by a different amount.
4. Explain a difference that will not go: lines not cleared, a line cleared in another statement, rows rejected at import
   (the statement links them; they count until they are added as bank lines), or a closing balance entered wrong (Edit
   statement under More, before it is finished).
5. To import: Statement import takes the bank account, the format (BAI2, OFX or CSV, which also needs its columns) and the
   file; Review statement shows new lines, duplicates and rejected rows, and Import new lines adds only the new ones.

## After
When the difference is zero and nothing is left to clear, the user presses Finish statement; its lines stay reconciled.
A bank rule's Test shows what it would do and changes nothing.
