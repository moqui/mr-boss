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

**Guessing at the kiosk** (`mantle/humanres/KioskIdentity.js`, constants, no setting). The fifth wrong PIN in a row
locks the badge for 15 minutes, twice as long each time after, until a right PIN. The twentieth in a day stops the
badge until HR resets its PIN or issues a new one. A device with many refusals waits up to 5 seconds before its next
proof, and is never shut out for longer.

**Locking someone out on purpose.** Whoever has or can type a worker's badge number, at a registered kiosk, can stop
that badge with twenty wrong PINs; the number is random, so it has to be seen, not guessed. The lock holds the badge
alone: other workers clock on, the worker's account still signs in, and HR and the worker are told when it stops.

## Files

| Where | Types | Size | A file that is refused |
| --- | --- | --- | --- |
| The public request form (`/r`) | png, jpg, gif, webp, bmp, pdf, txt, log, csv, md, json, xml, office documents, rtf, zip, gz, eml, by the name | 10 MB unless the form sets up to 50; 5 files unless it sets up to 10 | The whole request, naming the file |
| Expense receipts | png, jpg, gif, webp, heic, heif, pdf, txt by the name, and an image, PDF or text by the declared type; never SVG or HTML | 10 MB | The receipt |
| Time and payroll imports | A CSV file or a spreadsheet | 1 MiB, 5000 rows, 30 columns | The import, with the reason |
| Exchange rates and opening balances | CSV | 2 MiB | The import |
| Files of records, drives and mail | Any | The framework's `web-protection/requests@max-upload`, 2 GiB | - |

No file is scanned for malware, and an archive is not unpacked on the way in, so what is inside it is not looked at. A
user's file is sent back with the headers that keep a browser from running it in the application's origin
([Files](https://github.com/moqui/mr-moqui/blob/master/docs/security/Attack-Surface-Files.md)); who opens one on their
own machine relies on that machine's protection.

## Heavy work

| Work | Runs | Held in by |
| --- | --- | --- |
| Supply planning | When a person starts it, or by `run_ScheduledSupplyPlans` each 15 minutes | 500 products a plan; past it the plan says so |
| Calculating a pay run | In a transaction of at most 10 minutes | 10,000 employees a pay group |
| Closing a period | In a transaction of at most 30 minutes | The permission to close |
| Recalculating account summaries | An hourly job | One at a time for an organization (a semaphore); 30 minutes |
| Product feeds | An hourly job | The pool of job workers |
| Committing a store channel's import | In a transaction of at most 30 minutes | - |
| Searches of Insights and dashboards | In requests | `search-facade@query-timeout-seconds`, 10, for a search with no budget of its own |

A request ends at `web-protection/requests@request-timeout`, 300 seconds, though a pay run or a close is allowed longer:
one that needs more is not answered, and whether it was done is seen on the record. How many requests run at once, and
what a full server answers, is in
[External-Systems](https://github.com/moqui/mr-moqui/blob/master/docs/security/External-Systems.md#the-servers-own-pools).

## Fields with a rule of their own

A field is read and changed with its record, by the permission for the record, but for these:

| Field | Rule |
| --- | --- |
| Pay, payslips and what tells of pay | `PAYROLL_VIEW` of the employer, and `PAYROLL_EDIT` for a change; a worker reads their own issued payslips |
| Whole card and bank account numbers | `PAYMENT_NUMBER_VIEW`, or the owner; a card number is entered with `CARD_NUMBER_EDIT` |
| Identification numbers | Their last four characters; a tax identification never |
| The cost behind a price floor | Read on the server for the rule, and not answered |

## What a decision looks at besides the user

| Attribute | Where | What it changes |
| --- | --- | --- |
| The device | The kiosk, check-in and wall displays | Only a registered device's display account may do the act |
| Wrong tries, and the time since | The kiosk | A pause, a lock, a stop |
| Requests in the last hour, and the email address given | The public request form: 30 a form unless set, 5 an address | Refused until later |
| The active organization | Every application | Narrows what is read and written |
| The time since the sign-in | Actions that need a recent one ([Recent-Auth](https://github.com/moqui/mr-moqui/blob/master/docs/security/Recent-Auth.md)) | Asks for a sign-in again |

## Records of events

Besides the framework's [logs](https://github.com/moqui/mr-moqui/blob/master/docs/security/Logs.md):

| Record | What is in it | Read by | Kept |
| --- | --- | --- | --- |
| `KioskAttempt` | A refused proof at a kiosk: device, time, reason, badge | HR and access administrators are told of a burst; no screen lists the rows | 90 days, `prune_KioskAttempts` |
| Lines "Invitation ..." of the server log | One sent, sent again, revoked, its link shown, or accepted: its id, who, and the organization when it is sent | As the server log | As the server log |
| Admin's audit and access log | The framework's, for the organizations a person administers; values left out | `ADMIN_AUDIT_VIEW` | A view: it keeps nothing |

## What the deployer decides

Which request forms take files and how large; whether files are scanned, by a program of the deployer's; how long
records are kept.
