# Controls of the staff applications

What BOSS adds to the framework's controls: its own ways to sign in, the files it takes, its heavy work, the fields
with a rule of their own, what its decisions look at, and its records of events. The routes and screens are in the
[attack surface](Attack-Surface-Apps-BOSS.md); the data's classes and the input rules are mr-mantle's
[Data-Classes](https://github.com/moqui/mr-mantle/blob/master/docs/security/Data-Classes.md) and
[Input-Rules](https://github.com/moqui/mr-mantle/blob/master/docs/security/Input-Rules.md).

## Ways to sign in

Staff sign in by the framework's ways ([Sign-In-Pathways](https://github.com/moqui/mr-moqui/blob/master/docs/security/Sign-In-Pathways.md)). BOSS adds:

| Way | What it proves | Strength | Guessing |
| --- | --- | --- | --- |
| The clocking kiosk: a badge and a PIN, at a registered device | The badge (20 random digits, kept as a hash) and a PIN of 4 to 8 digits | Two weak factors together, for one act: a punch of the worker's own time. It opens no session | Below |
| A project client, on a project with client sign-in on | An account of the framework, with its password and second factor | As staff; it reaches its projects only | The framework's lockout |
| An invitation | The link that was mailed, once, for 1 to 30 days (7 unless set) | Possession of the mailbox; it makes an account or adds a role, and one who is signed in has to own the address | A token of 43 characters |

**A lost second factor.** Admin's UserDetail does not end one: it starts the framework's
[recovery](https://github.com/moqui/mr-moqui/blob/master/docs/security/Factor-Recovery.md). The administrator records how they verified the person
(in person, a video call, a call to the number on the employee record) and hands over a code shown once; an account with
sealed access waits for a second administrator. Mantle keeps it to the identities in the administrator's scope
(`Identity.js` `recoverFactor`).

**Guessing at the kiosk** (`mantle/humanres/KioskIdentity.js`, constants, no setting). Wrong PINs in a row
lock the badge for a while, longer each time after, until a right PIN. Many in a day stop the
badge until HR resets its PIN or issues a new one. A device with many refusals waits a little before its next
proof, and is never shut out for longer.

**Locking someone out on purpose.** Whoever has or can type a worker's badge number, at a registered kiosk, can stop
that badge with wrong PINs; the number is random, so it has to be seen, not guessed. The lock holds the badge
alone: other workers clock on, the worker's account still signs in, and HR and the worker are told when it stops.

## Files

| Where | Types | Size | A file that is refused |
| --- | --- | --- | --- |
| The public request form (`/r`) | png, jpg, gif, webp, bmp, pdf, txt, log, csv, md, json, xml, office documents, rtf, zip, gz, eml, by the name and the first bytes | 10 MB unless the form sets up to 50; 5 files unless it sets up to 10 | The whole request, naming the file |
| A client's request in a project | The same, by the name | 10 MB a file, 5 files | The same |
| Expense receipts | png, jpg, gif, webp, heic, heif, pdf, txt by the name and the first bytes, and an image, PDF or text by the declared type; never SVG or HTML | 10 MB | The receipt |
| Photos of people and contacts | PNG, JPEG, GIF, WebP, by the name, the declared type and the first bytes | 5 MB | The photo |
| Bank statements; NACHA returns | Text: OFX, BAI2, CSV; NACHA | 10 MB, a statement 5000 lines | The file, with the reason |
| Catalog and shared data imports; exchange rates, opening balances and open items | CSV; the first two a spreadsheet as well | 2 MiB, 5000 rows | The import, with the reason |
| A store channel's orders | CSV or JSON | 2 MiB, 500 orders of 200 lines | The same |
| Marketing audiences | CSV or vCard | 1 MiB, 1000 rows | The same |
| Time and payroll imports | A CSV file or a spreadsheet | 1 MiB, 5000 rows, 30 columns | The same |
| Inventory counts, bills of material and routings | CSV | 2 MiB | The same |
| Contacts, work items, time sheets, a calendar's `.ics` | CSV, vCard, iCalendar | 10 MB, 5000 rows, cards or events | The import, with the limit |
| A store theme | `.tar.gz` of theme files; its images and fonts png, jpg, gif, webp, woff2, by their first bytes | 8 MiB unpacked, 300 files, 512 KiB a file, 384 KiB an image or a font | The package, naming the file |
| Attachments of mail; of chat | Any | 25 MB; `chat@attachment-max-bytes`, 25 MiB | The file |
| Bills and invoices, quotes, agreements, resumes, signed letters, documents of products and other files of records | Any; one of a kind that can be told holds what its name says, by the first bytes | The framework's `web-protection/requests@max-upload`, 2 GiB | The file, naming the kind |
| Knowledge pages, problem reports, drives and their shared upload links | Any | The same; a drive's quota | - |

**By the first bytes.** A file kept for a record is refused when its name says a kind that its content is not
(`FILE_KIND_MISMATCH`, `mr-mantle/service/mantle/record/FileKinds.js`): pdf, png, jpg, gif, webp, bmp, tif, woff2,
rtf, gz, zip, and the Office and OpenDocument kinds, which are zip files (an Office file with a password is an older
container, and is taken). It holds for a new version of the file and for one copied from a drive too. Any other
extension is taken as it is: a `.txt`, `.csv`, `.doc` or `.xls` may hold anything. A name decides what a browser or a
program opens a file as, so this keeps a page or a program from being kept as a document; it does not say that the
document is sound. Files in drives, on Knowledge pages, in mail and in chat are not held to their names.

**Unpacked.** A spreadsheet is at most 64 MiB when it is expanded, and 500,000 cells in a request; the old `.xls` is refused. A
picture that the server decodes is at most 64 megapixels. A zip among the files is not unpacked, so what is inside it
is not looked at.

Files are scanned for malware when the server has a scanner, a ClamAV `clamd` that the deployer runs
(`resource-facade/malware-scan@address`, [Run-Deploy](https://github.com/moqui/mr-moqui/blob/master/docs/Run-Deploy.md#malware-scan)); none is
set as shipped. Each file is then scanned as it comes in, and refused when something is found or the scanner does not
answer; mail is kept without such a file. A theme's images and fonts are refused where there is no scanner, neither this
one nor one that `pass@scanner-service` names. A
user's file is sent back with the headers that keep a browser from running it in the application's origin
([Files](https://github.com/moqui/mr-moqui/blob/master/docs/security/Attack-Surface-Files.md)); who opens one on their
own machine relies on that machine's protection.

## Heavy work

"In a request" means that the person who asks waits for it.

| Work | Runs | Held in by |
| --- | --- | --- |
| Supply planning | When a person starts it, or by `run_ScheduledSupplyPlans` each 15 minutes | 500 products a plan; past it the plan says so |
| Calculating a pay run | In a request, each employment in a transaction of its own | A call takes 100 employments (500 at most) and stops after a minute; the rest wait for the next call. 10,000 employees a pay group |
| Exchanging a pay run with a provider, repairing cost data, making shipment loads | [In the background](#work-in-the-background), at most 10 minutes | One at a time for the exchange, the organization or the facility |
| Closing a period or a year | In the background as the user who asks, each period at most 30 minutes; the page follows it, and a notification tells how it ended. A close ends with its server, and its user is told | The permission to close; one close of a period at a time, and none beside its year's |
| Importing contacts or work items | More than 100 rows as a job that tells its progress, fewer in the request; at most an hour | - |
| Finding duplicate parties | Nightly, a job that is paused until someone turns it on; or in the background when someone asks, at most an hour, with a notification at its end | One scan at a time that a person started, by a lease of ten minutes that it renews as it goes |
| Applying an audience import, merging lists, cancelling a cancelled event's registrations, starting a review cycle | [In the background](#work-in-the-background), at most 30 minutes | One at a time for the import, the list merged into, the event or the cycle; 1000 rows an audience import |
| Leave accruals, assignments, reminders, invitations to give feedback, scheduled publications, purges; mailing overdue invoices, which is paused until someone turns it on | Jobs, at most 30 minutes, the mailing an hour | The pool of job workers |
| Recalculating account summaries | An hourly job | One at a time for an organization (a semaphore); 30 minutes |
| Product feeds | An hourly job | The pool of job workers |
| Committing a store channel's import | [In the background](#work-in-the-background), at most 30 minutes | One commit of a batch at a time; 500 orders of 200 lines |
| Searches of Insights and dashboards | In requests | `search-facade@query-timeout-seconds`, 10, for a search with no budget of its own |

A request is answered 504 after `web-protection/requests@request-timeout`, 300 seconds. How many requests run at once, and
what a full server answers, is in
[External-Systems](https://github.com/moqui/mr-moqui/blob/master/docs/security/External-Systems.md#the-servers-own-pools).

### Work in the background

No page keeps a person waiting for the work of the table that is allowed longer than a request. The page asks
`mantle.record.BackgroundRunServices.start#Run` (Mantle's `record/BackgroundRuns.js`), which refuses at once what cannot be
done, keeps a `BackgroundRun`, and answers.

- **As who asked.** The run is that person's, by their own grant of the service that does it, which checks everything again.
- **One at a time.** While one runs for a record, another is refused, `RUN_UNDER_WAY`; the same request sent twice is one run.
- **How it ends.** The record's page follows it and shows what it did, or why not, to who asked, for an hour; others see
  that it runs and who asked. A notification says that it has ended.
- **A server that stops.** Its run is marked failed by `end_LostRuns` (each five minutes) or by the next start, and who asked
  is told. What was done row by row is kept, and asking again does the rest; a cost repair is done whole or not at all.

A period's close keeps to the same rules, with a run of its own (`AccountingCloseRun`). Jobs, other services and Marble's Bulk
Picklist call the services themselves and wait for them.

## Fields with a rule of their own

A field is read and changed with its record, by the permission for the record, but for these:

| Field | Rule |
| --- | --- |
| Pay, payslips and what tells of pay | `PAYROLL_VIEW` of the employer, and `PAYROLL_EDIT` for a change; a worker reads their own issued payslips |
| Card, bank account and financial account numbers | Masked in every answer; whole [by a step of its own](#whole-numbers) to `PAYMENT_NUMBER_VIEW` and the owner. A new number on a stored card needs `CARD_NUMBER_EDIT` |
| The number of an identity document or work permit (`PartyQualification.referenceNumber`) | Masked, to the person and HR (`PEOPLE_HR_VIEW`) of an employer of theirs; whole to them by a step of its own |
| Identification numbers of a party (`PartyIdentification`) | Their last four characters, of one under eight characters none; a tax identification never |
| The number of a tax registration (`TaxAuthorityParty.partyTaxId`) | Its last four characters, of one under eight characters none; whole in a dialog of its own to `TAX_STATEMENT_EDIT`, and to `ACCOUNTING_ADMIN` for the organization's own |
| The door or gate code of an address (`PostalAddress.accessCode`) | Shown in Warehouse's Ship task, for where the shipment goes, to who ships; no other page or service answers it. Who may change the address may set, replace or remove it, and is told only that there is one; another street, unit, city, postal code, state or country removes it, and a code tried on an address is answered alike whether it is the right one or not |
| The cost behind a price floor | Read on the server for the rule, and not answered |

### Whole numbers

A page, a list, a print, an export or a REST read answers these numbers masked, to those who may see the whole one too. The
whole number of one record comes from a service of its own, asked for by itself:

| Number | Service, where it is shown | For |
| --- | --- | --- |
| Card, bank account | `PaymentMethodServices.get#PaymentMethodNumber`; "Show number" on Marble's payment methods, REST `parties/{partyId}/paymentMethods/number` | `PAYMENT_NUMBER_VIEW`, the owner |
| Financial account, such as a gift card | `FinancialAccountServices.get#FinancialAccountNumber`; "Show number" on Marble's account page | `PAYMENT_NUMBER_VIEW`, the first owner |
| Identity document, work permit | `DevelopmentServices.get#QualificationNumber`; "Show number" in People › Qualifications | The person, HR of an employer of theirs |
| Tax registration | `TaxServices.get#TaxRegistrationNumber`; "Show tax ID" in Accounting | `TAX_STATEMENT_EDIT`, `ACCOUNTING_ADMIN` for the organization's own |

The first three ask for a sign-in of the last five minutes. The framework's `SecretAccessLog` has each read of an encrypted
field, with the user, the record and the service: a line of one of these services is someone who asked for a whole number.
The numbers of `PartyIdentification`, a security code and a PIN are answered whole to nobody by any page.

A whole number still leaves in what cannot be done without it:

| What | Why | Who |
| --- | --- | --- |
| A bank file: NACHA, positive pay (`NachaServices`, `PositivePayServices`) | The bank pays, or honours a check, by the account's number | `PAYMENT_RUN_APPROVE` or `PAYMENT_EDIT`; a payment run's asks for a recent sign-in as it is written |
| The line at the foot of a check (`PaymentServices.get#PaymentDocumentInfo`, `PctCheckImage`) | The bank reads it | Treasury: `PAYMENT_VIEW` with `PAYMENT_EDIT` or `ACCOUNTING_ADMIN` |
| W-2 and 1099 forms, their electronic files and a 1099's export | The tax authority matches a taxpayer by the number; BOSS's page of a 1099 has the last four digits | `PAYROLL_VIEW`, `TAX_STATEMENT_EDIT` |
| The invoice of a garnishment that the older payroll makes (`PayrollServices.process#TimePeriodPay`, which no page of BOSS or Marble starts) | The court or agency matches the payment to a person by it | Who reads that invoice |

### Fields by the state of the record

Who may change a record may change its fields in the states below and not in the others; reading is the same in every
state. A record that is not named here has no such rule: its fields change in any state, by the permission for it, and
only its status itself goes by the steps of its status flow.

| Record | Its fields change | After that |
| --- | --- | --- |
| Sales order: lines, terms, addresses, payments | While it is placed, in processing or on hold | Once approved or sent, by a proposed change (`ORDER_APPROVED`, `mantle/order/SalesOrderEdits.js`, `ApprovedOrders.js`); with the approval setting on, so once it is in processing |
| Purchase order | Until it is approved, where the buying policy's `approvalGateEnabled` is `Y` | By a revision or an order change, or taken back to placed |
| Sales quote | While it is a draft (`QUOTE_NOT_DRAFT`) | The quote is revised, and drafted again |
| Purchase agreement | While it is a draft or active | A change of one that was sent or approved counts a revision, which takes no release until it is approved |
| Invoice and bill | While it is a draft (`INVOICE_NOT_DRAFT`) | A posted one is corrected by a linked credit; its issued document is not replaced |
| Payment run | Until it is executed or cancelled (`RUN_CLOSED`) | Never |
| Ledger entry | Until it is posted | Never; another entry corrects it |
| Expense claim | While it is a draft, or returned (`CLAIM_LOCKED`) | It is withdrawn or returned first |
| Time entry | Until its timesheet is submitted, unless the timesheet policy leaves it open | The timesheet is returned first |
| Job offer: its terms and pay | Until it is issued (`OFFER_LOCKED`) | The offer keeps its terms |
| A file kept as evidence: an issued invoice, an approved agreement, a report of an intervention | Never (`RECORD_CONTENT_IMMUTABLE`) | Never |

## Acts that need a second person

The acts of high value, and what decides whether another person must agree. In each, who drafted, changed or asked for it is
not that other person unless the setting named, or a rule's `selfApprovalAllowed`, allows it, and an approval allowed that way is marked as one's own. Rules by
amount, group, number of approvers and order of steps are rows of `ApprovalPolicy`, one kind for each act
(`mantle/approval/Approvals.js`).

| Act | A second person | As shipped |
| --- | --- | --- |
| Executing a payment run | Always; `PartyAcctgPreference.allowAccountingSelfApproval` lets its drafter approve | Needed |
| Sending a single payment out | Above `AccountingPolicy.paymentApprovalAmount`, in the base currency; with 0, every one. Payments that are each within the amount are not added up, so only 0 leaves no way around it | Not set: not needed |
| Issuing an invoice, approving a bill | `PartyAcctgPreference.invoiceApprovalRequired`, or an approval policy; `allowAccountingSelfApproval` lets its drafter approve | `N`: not needed |
| A credit with no goods received | Refused to the one who settles it, unless `allowAccountingSelfApproval` | Needed |
| Approving a pay run, a change of pay inputs or of a pay rule | Always | Needed |
| Approving a budget | Always; `allowAccountingSelfApproval` as above | Needed |
| Approving a product's cost | `allowCostSelfApproval` of the catalog policy lets its drafter do it; turning it on takes `PRODUCT_COST_SELF_APPROVAL` | Needed |
| Approving a purchase order | The buying policy's `approvalGateEnabled`, with the bands of the approval policies; its `selfApprovalAllowed`, or a step's | `N`: not needed |
| Buying from a new supplier | The buying policy's `supplierApprovalRequired` | `N`: not needed |
| Approving a sales order | `SalesPolicy.orderApprovalRequired`; discounts and free lines of a quote by approval policies | Not needed |
| A change of an approved order; an exception to the return or warranty policy | Always; `ServicePolicy.orderChangeSelfApproval`, `returnExceptionSelfApproval`, `warrantyExceptionSelfApproval` | Needed |

An organization that wants a second person for each of them sets `paymentApprovalAmount` to 0, `invoiceApprovalRequired`,
`approvalGateEnabled`, `supplierApprovalRequired` and `orderApprovalRequired` to `Y`, and leaves the settings for one's own
approval off. Raising or removing the payment amount, and turning on self approval in accounting, take
`ACCOUNTING_SELF_APPROVAL`, beside the right to administer accounting. An approval names the revision it is of, so a
record changed since is approved again.

## What a decision looks at besides the user

| Attribute | Where | What it changes |
| --- | --- | --- |
| The device | The kiosk, check-in and wall displays | Only a registered device's display account may do the act |
| Wrong tries, and the time since | The kiosk | A pause, a lock, a stop |
| Requests in the last hour, and the email address given | The public request form: 30 a form unless set, 5 an address | Refused until later |
| The time since the public request form was shown, signed by the server | The form, where `mantle@request-form-min-seconds` is set (0, off, as shipped) | One sent sooner makes nothing, and may be sent again |
| The active organization | Every application | Narrows what is read and written |
| The time since the sign-in | Actions that need a recent one ([Recent-Auth](https://github.com/moqui/mr-moqui/blob/master/docs/security/Recent-Auth.md)) | Asks for a sign-in again |

## Scripts from another host

No page of BOSS loads a script, style, font or frame from another host, but one, and only where the deployer turned it on:
Google's reCAPTCHA (`https://www.google.com/recaptcha/api.js`), on a public request form (`/r/<token>`) that asks for a
check (`captcha`), once the site key preference is set. None is set as shipped.

The decision to take it unpinned and with no hash: Google serves one address, with no version in it, and changes what is
behind it, so a hash would break the form at the next change; and a copy kept here does not work, as the check is
Google's. What a deployment that sets the key accepts: the script runs in a page of the business host, so it could act as
whoever is signed in there in the same browser, and Google sees each visitor of the form. What the form has without it: a
rate limit for each client and address, a field that only a robot fills, and the limits on its files. Set the key
only when those do not hold the spam off. Nothing else is to be set: the content policy names Google's hosts on that form's
page alone, and only with a key (the framework's `PublicShell.xml`), so leave the policy of the other pages as it is.

A payment provider's browser script (Authorize.Net's Accept.js, PayTrace's Protect.js) is loaded by no page here. Mantle's REST
answers its address to a checkout page of the deployer's own, which has the same choice to make: both are served without a
version, and the card rules want them from the provider's host, on a page that shows nothing else.

## Records of events

Besides the framework's [logs](https://github.com/moqui/mr-moqui/blob/master/docs/security/Logs.md):

| Record | What is in it | Read by | Kept |
| --- | --- | --- | --- |
| `KioskAttempt` | A refused proof at a kiosk: device, time, reason, badge | HR and access administrators are told of a burst; no screen lists the rows | 90 days, `prune_KioskAttempts` |
| Lines "Invitation ..." of the server log | One sent, sent again, revoked, its link shown, or accepted: its id, who, and the organization when it is sent | As the server log | As the server log |
| Admin's audit and access log | The framework's, for the organizations a person administers; values left out | `ADMIN_AUDIT_VIEW` | A view: it keeps nothing |

## What the deployer decides

Which request forms take files and how large; whether the server has a malware scanner; how long
records are kept, those of applicants and former employees among them (two jobs, off as shipped:
[Data-Classes](https://github.com/moqui/mr-mantle/blob/master/docs/security/Data-Classes.md#applicants-and-former-employees)); which acts need a second person ([above](#acts-that-need-a-second-person)); the least time a public
request form takes.
