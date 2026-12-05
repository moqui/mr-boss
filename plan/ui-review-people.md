# IronStone BOSS — UI review: People

Prepare the first live review of People from its [app root](../screen/People.xml) at `/qapps/People`. The inventory and activities were checked against mr-boss `320ea2e8` on December 4, 2026. The December 4 live outcomes are in §5.

## 1. Scope and setup

[Admin](ui-review-admin.md) handles staff access and lifecycle operations. [Accounting](ui-review-accounting.md) owns the finance handoff. The personal payslip and self-service views are also reachable from [Commons](ui-review-drawers-commons.md).

Use the [design](design-people.md) for intent and the [implementation record](impl-people.md) for ownership. Prepare separate disposable records for activities that change state. Start from [42Users](../data/demo/42Users.xml), [26People](../data/demo/26People.xml). Check the [browser walk](../test/client/People/PeopleHireWalk.spec.js) and [client suite fixtures](../test/client/suite.js) for the first activity. Record the actual login, organization, record and date before starting.

## 2. Activities

Start with **PPL-01** using the client fixture above. Prepare fresh records for the recovery branches. Record the current result in §5.

### PPL-01 — Hire an employee and request a transfer

- **Start.** `people.hr`, Ziziwork Retail, a new synthetic person, Store Operations and Merchandising.
- **Actions.** Verify an empty directory search, hire the person in Store Operations, open Employee360 and request a transfer to Merchandising. Reload the employment history.
- **Expected result.** The new employment appears once, and the transfer identifies its future effective date and waiting approver.
- **Recovery.** Cancel once at the confirmation step and check the employee’s existing department. Compare the employee’s own view.

### PPL-02 — Move a candidate through hiring

- **Start.** `people.recruiter`, an open position and a synthetic applicant, plus the appointed interviewer.
- **Actions.** Open the applicant pipeline, schedule the interview, record the interviewer’s decision and open the offer letter.
- **Expected result.** The application’s stage, interview and offer remain linked to the same position.
- **Recovery.** Withdraw from a stage change before saving. Check the interviewer gets only their assigned interview.

### PPL-03 — Approve leave without losing shift context

- **Start.** `people.employee` and `people.manager`, employee with a dated roster, scheduled hours and leave balance.
- **Actions.** Request leave from the employee’s account. Open the team calendar, decide the request and compare the roster and balance after returning.
- **Expected result.** Approved leave belongs to the same employee and dates. The manager sees only the appropriate team.
- **Recovery.** Try an overlapping request and cancel it. Compare browser and terminal calendar or roster at the same date.

### PPL-04 — Submit and settle an expense claim

- **Start.** `people.employee` and a manager with the approval grant, a draft claim with two disposable expense lines.
- **Actions.** Submit the claim, review the lines and receipt as the manager, record the decision and inspect the print view and finance handoff.
- **Expected result.** Printed and visible totals agree and the employee can identify the claim state and next owner.
- **Recovery.** Return the claim for correction, cancel an edit and verify the submitted evidence remains attached.

### PPL-05 — Reconcile a preview pay run

- **Start.** `people.payroll`, `people.payapprover` and `people.employee`, a demo pay group with approved hours and synthetic pay inputs.
- **Actions.** Open Payroll → Pay runs, prepare the preview, inspect its adjustments and payslip, then check that the employee’s Self-service lists only issued slips. Use PPL-10 for the issued fixture.
- **Expected result.** Preview is clearly identified. The payroll rate and finance-owned labor cost have distinct sources and audiences.
- **Recovery.** Use missing input or a held adjustment and follow the explanation. Leave statutory finalization outside this review.

### PPL-06 — Complete and release an employee review

- **Start.** `people.develop`, employee and manager, a review cycle with an assigned review and development goal.
- **Actions.** Open the assigned review, inspect the form and goal, complete it under the designated roles and release the result. Follow the resulting development item.
- **Expected result.** Release changes what the employee sees while preserving the review’s author and cycle.
- **Recovery.** Before release, compare the employee’s view. On a narrow viewport check the skills matrix and its terminal counterpart.

### PPL-07 — Explain the workforce shown to a manager

- **Start.** `people.hr` (People Reports) and `people.admin`; `people.analyst` for the Insights workforce dashboard (the analyst opens no People screen). An employer with employees in two departments.
- **Actions.** Open Reports, select employer and period, export the CSV and compare totals. Reports offers no drill to an employee, so open one from the directory separately and return. Inspect the policy or organization setting that explains the scope.
- **Expected result.** The report and export keep the selected employer, period and visible headcount.
- **Recovery.** Use an empty department and compare a restricted manager. Open View map only from an address their role may read.

### PPL-08 — Keep an employee concern within its audience

- **Start.** `people.employee`, `people.case` and `people.reader` (standing in for IT, as in the fixture), the employee’s account and a disposable request with synthetic notes.
- **Actions.** File a concern through Grievances and find it in the intake queue. Add a note and ask IT for one follow-up task. Inspect the task as its assignee.
- **Expected result.** The employee can follow their case and IT receives the task without case notes or files. The handler retains the case history.
- **Recovery.** Compare the same dossier from the employee’s manager (`people.manager`), `people.hr` and `people.admin` and record the visible state; an unrelated manager needs a prepared account. [Source and fixture](../test/acceptance/People/PeopleCasesUsable.spec.js).

### PPL-09 — Clock a shift from a registered kiosk

- **Start.** `people.hr`, Admin’s identity operator (`admin.users.identity`, for the display account), `admin.access` and a Retail employee, registered disposable tablet identity, employee badge and active shift.
- **Actions.** Issue the badge, open the permitted time kiosk, clock in and out and inspect attendance for the employee. Follow any device registration step to Admin.
- **Expected result.** The event is attributed to the employee and the intended site. No previous employee’s details remain on the kiosk.
- **Recovery.** Use a badge from another employer and a cancelled scan. Record the device type and whether a real scanner was available. [Source and fixture](../test/acceptance/People/PeopleKioskUsable.spec.js).

### PPL-10 — Deliver an issued payslip to its employee

- **Start.** `people.payroll` and `people.employee`, an issued synthetic original and correction prepared separately from the preview run.
- **Actions.** Inspect both slips in Payroll. Switch to the employee’s Self-service, open each issued slip and compare the correction with the original.
- **Expected result.** The employee sees their own issued slips. The notification discloses no pay amount and a preview is not presented as an issued slip.
- **Recovery.** Compare a different employee’s view and verify cancelled navigation returns to Self-service. [Source and fixture](../test/acceptance/People/PeoplePayslipsUsable.spec.js).

### PPL-S — Supporting inspection

Inspect the listed dialogs, hidden routes, embedded screens and custom render variants as part of their parent activity. For the shared conversation and file panels, open a permitted People record, follow an attachment or reply and return to that record. Compare a reader’s available controls. The [drawers and Commons plan](ui-review-drawers-commons.md) owns the shared controls.

Open View map on a permitted address, facility or asset. Check the label, available actions and return path with a mapped and an unmapped record. Keep the app entry here and use the [framework Maps review](../../../../../plans/ui-review-maps.md) for the map controls.

## 3. Screen and mount inventory

Routes below are relative to `/qapps/People`. Each group names its activities. A route with a different source name is a mount; its listed owner supplies the screen. A mounted subtree belongs to the same supporting inspection as its entry. Follow links visible to the named actor, including Back and an unavailable-record branch. For dialogs check the opening control, focus, validation, cancellation and return.

### People · PPL-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `/` | [People.xml](../screen/People.xml) | Open the default child `Home` and return to the area. |

### Approvals · PPL-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Approvals` | [Approvals.xml](../screen/People/Approvals.xml) | Open the default child `Notifications` and return to the area. |
| `Approvals/Notifications` | [screen/Commons/Notifications.xml](../screen/Commons/Notifications.xml) | Dialogs — Refuse · Render modes — qvt, tui |

### Chatter · PPL-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Chatter` | [screen/Shared/Chatter.xml](../screen/Shared/Chatter.xml) | Render modes — html, qvt, qvue, tui · [Chatter.qvue](../screen/Shared/Chatter.qvue). Inherited entries include `ChatterTui`. Inspect the available descendants in the consuming role. |

### Development · PPL-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Development` | [Development.xml](../screen/People/Development.xml) | Open the default child `SkillsMatrix` and return to the area. |
| `Development/AssessmentForms` | [AssessmentForms.xml](../screen/People/Development/AssessmentForms.xml) | Open the default child `List` and return to the area. |
| `Development/AssessmentForms/FormDetail` | [screen/Shared/SurveyFormDetail.xml](../screen/Shared/SurveyFormDetail.xml) | Dialogs — Publish, Rename, Add question, Edit, End · Render modes — html, qvt, tui |
| `Development/AssessmentForms/List` | [screen/Shared/SurveyForms.xml](../screen/Shared/SurveyForms.xml) | Dialogs — New (label depends on form type) · Render modes — html, qvt, tui |
| `Development/Qualifications` | [Qualifications.xml](../screen/People/Development/Qualifications.xml) | Dialogs — Add qualification, Reject, Revoke, Change, Renew · Render modes — html, qvt, tui |
| `Development/SkillsMatrix` | [SkillsMatrix.xml](../screen/People/Development/SkillsMatrix.xml) | Render modes — html, qvt, qvue, tui · [SkillsMatrix.qvue](../screen/People/Development/SkillsMatrix.qvue) |
| `Development/SkillsMatrixTui` | [SkillsMatrixTui.xml](../screen/People/Development/SkillsMatrixTui.xml) | Dialogs — Evaluate a skill, Find available |
| `Development/Training` | [Training.xml](../screen/People/Development/Training.xml) | Dialogs — Schedule session, Ask for a place, New course, Change · Render modes — html, qvt, tui |
| `Development/TrainingCertificate` | [TrainingCertificate.xml](../screen/People/Development/TrainingCertificate.xml) | Render modes — html, html-print, qvt, tui |
| `Development/TrainingDetail` | [TrainingDetail.xml](../screen/People/Development/TrainingDetail.xml) | Dialogs — Ask for a place, Enroll a person, Change session, Cancel session, Approve, Refuse, Attendance · Render modes — html, qvt, tui |

### Employees · PPL-01, PPL-08, PPL-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Employees` | [Employees.xml](../screen/People/Employees.xml) | Open the default child `List` and return to the area. |
| `Employees/BadgePrint` | [BadgePrint.xml](../screen/People/Employees/BadgePrint.xml) | Render modes — html, html-print, qvt, tui |
| `Employees/ChecklistTemplates` | [ChecklistTemplates.xml](../screen/People/Employees/ChecklistTemplates.xml) | Dialogs — New checklist, Rename, End, Add step, Edit · Render modes — html, qvt, tui |
| `Employees/Employee360` | [screen/Shared/Employee360.xml](../screen/Shared/Employee360.xml) | Dialogs — Edit personal information, View map, Add resume line, Approve, Refuse, Withdraw (label depends on state), Request access again, Issue letter, Issue a new badge / Issue badge, Reset PIN, Revoke badge, Change salary / Set salary · Render modes — html, qvt, tui |
| `Employees/EmployeeImport` | [EmployeeImport.xml](../screen/People/Employees/EmployeeImport.xml) | Open the default child `Index` and return to the area. |
| `Employees/EmployeeImport/Index` | [screen/Shared/DataImport.xml](../screen/Shared/DataImport.xml) | Dialogs — Column defaults, Value mappings, Formats and clearing |
| `Employees/EmploymentChange` | [EmploymentChange.xml](../screen/People/Employees/EmploymentChange.xml) | Open the default child `Change` and return to the area. |
| `Employees/EmploymentChange/Change` | [Change.xml](../screen/People/Employees/EmploymentChange/Change.xml) | Inspect `EmploymentChangeForm`. |
| `Employees/EmploymentChange/ImpactAndConfirm` | [ImpactAndConfirm.xml](../screen/People/Employees/EmploymentChange/ImpactAndConfirm.xml) | Render modes — html, qvt, tui |
| `Employees/EmploymentLetter` | [EmploymentLetter.xml](../screen/People/Employees/EmploymentLetter.xml) | Render modes — html, html-print, qvt, tui |
| `Employees/EquipmentDetail` | [screen/Shared/EquipmentDetail.xml](../screen/Shared/EquipmentDetail.xml) | Dialogs — Capitalize, Adjust book, Dispose, Repair acquire cost, Reverse · Render modes — html, qvt, tui. Inherited entries include `Assignments`, `Book`, `Conversation`, `Files`, `Hierarchy`, `Identity`, `InsightsRecord`, `Maintenance`, `Meters`, `Registrations`, `Schedule`. Inspect the available descendants in the consuming role. |
| `Employees/Grievances` | [Grievances.xml](../screen/People/Employees/Grievances.xml) | Dialogs — Raise a concern · Render modes — html, qvt, tui |
| `Employees/HireEmployee` | [HireEmployee.xml](../screen/People/Employees/HireEmployee.xml) | Open the default child `Identity` and return to the area. |
| `Employees/HireEmployee/ConfirmHire` | [ConfirmHire.xml](../screen/People/Employees/HireEmployee/ConfirmHire.xml) | Render modes — html, qvt, tui |
| `Employees/HireEmployee/EmploymentTerms` | [EmploymentTerms.xml](../screen/People/Employees/HireEmployee/EmploymentTerms.xml) | Inspect `HireTerms`. |
| `Employees/HireEmployee/Identity` | [Identity.xml](../screen/People/Employees/HireEmployee/Identity.xml) | Inspect `AcceptedOfferRows`, `HireIdentity`. |
| `Employees/List` | [List.xml](../screen/People/Employees/List.xml) | Render modes — html, qvt, tui |
| `Employees/OrgChart` | [OrgChart.xml](../screen/People/Employees/OrgChart.xml) | Dialogs — Change manager · Render modes — html, qvt, tui |
| `Employees/OrgStructure` | [OrgStructure.xml](../screen/People/Employees/OrgStructure.xml) | Dialogs — New unit, Edit, Close unit, Add member, End · Render modes — html, qvt, tui |
| `Employees/RequestDetail` | [screen/Shared/RequestDetail.xml](../screen/Shared/RequestDetail.xml) | Dialogs — Comment, Reassign, Edit, Make work item, Link work item, Assign, Set project, Resolve, Convert to project · Render modes — qvt, tui |

### Expenses · PPL-04

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Expenses` | [Expenses.xml](../screen/People/Expenses.xml) | Open the default child `ExpenseClaims` and return to the area. |
| `Expenses/EmployeeAdvances` | [EmployeeAdvances.xml](../screen/People/Expenses/EmployeeAdvances.xml) | Dialogs — Approve, Refuse · Render modes — html, qvt, tui |
| `Expenses/ExpenseClaimDetail` | [ExpenseClaimDetail.xml](../screen/People/Expenses/ExpenseClaimDetail.xml) | Dialogs — Approve, Return, Refuse, Read receipt, Add expense, Edit · Render modes — html, qvt, tui |
| `Expenses/ExpenseClaimPrint` | [ExpenseClaimPrint.xml](../screen/People/Expenses/ExpenseClaimPrint.xml) | Render modes — html, html-print, qvt, tui |
| `Expenses/ExpenseClaims` | [ExpenseClaims.xml](../screen/People/Expenses/ExpenseClaims.xml) | Render modes — html, qvt, tui |

### Home · PPL-01

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Home` | [Home.xml](../screen/People/Home.xml) | Inspect `HomeScope`, `DueWorkRows`. |

### LocalMap · PPL-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LocalMap` | [screen/Shared/LocalMap.xml](../screen/Shared/LocalMap.xml) | Embeds [LocalMap](../../../base/tools/screen/Maps/LocalMap.xml) |

### LogNote · PPL-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `LogNote` | [LogNote.xml](../screen/People/LogNote.xml) | Inspect `LogNoteForm`. |

### MyInterview · PPL-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `MyInterview` | [screen/Shared/PeopleMyInterview.xml](../screen/Shared/PeopleMyInterview.xml) | Inspect `InterviewFacts`, `SharedFiles`, `MyScorecard`, `MyAnswers`. |

### MyPayslip · PPL-05, PPL-10

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `MyPayslip` | [screen/Shared/PeopleMyPayslip.xml](../screen/Shared/PeopleMyPayslip.xml) | Inspect `MySlipLines`, `MyYearToDateLines`, `MyChainList`, `MyInputList`. |

### MyTeam · PPL-03

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `MyTeam` | [MyTeam.xml](../screen/People/MyTeam.xml) | Render modes — html, qvt, tui |

### Payroll · PPL-05, PPL-10

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Payroll` | [Payroll.xml](../screen/People/Payroll.xml) | Open the default child `PayRuns` and return to the area. |
| `Payroll/InvoiceDetail` | [screen/Shared/InvoiceDetail.xml](../screen/Shared/InvoiceDetail.xml) | Dialogs — Send again / Send, Edit |
| `Payroll/PayAdjustments` | [PayAdjustments.xml](../screen/People/Payroll/PayAdjustments.xml) | Dialogs — New adjustment, Refuse, Edit, Withdraw, Correct · Render modes — html, qvt, tui |
| `Payroll/PayAssignments` | [PayAssignments.xml](../screen/People/Payroll/PayAssignments.xml) | Dialogs — Assign pay, End, Edit tax profile, Add benefit, Add payroll bank account, Change · Render modes — html, qvt, tui |
| `Payroll/PayComponentDetail` | [PayComponentDetail.xml](../screen/People/Payroll/PayComponentDetail.xml) | Dialogs — Publish, Approve, Refuse, Start a draft, Edit name, End component, Edit calculation / Set calculation, Add example, Edit, Remove · Render modes — html, qvt, tui |
| `Payroll/PayComponents` | [PayComponents.xml](../screen/People/Payroll/PayComponents.xml) | Dialogs — New component · Render modes — html, qvt, tui |
| `Payroll/PayGroups` | [PayGroups.xml](../screen/People/Payroll/PayGroups.xml) | Dialogs — New pay group, Edit policy, End group, Prepare periods · Render modes — html, qvt, tui |
| `Payroll/PayRecovery` | [PayRecovery.xml](../screen/People/Payroll/PayRecovery.xml) | Inspect `Employers`, `EditSettings`. |
| `Payroll/PayRunDetail` | [PayRunDetail.xml](../screen/People/Payroll/PayRunDetail.xml) | Dialogs — Cancel run, Bring in step with the group, Exclude, Include again, Prepare inputs, Calculate, Finalize again / Finalize, Ask for approval, Approve, Return · Render modes — html, qvt, tui |
| `Payroll/PayRuns` | [PayRuns.xml](../screen/People/Payroll/PayRuns.xml) | Dialogs — New pay run · Render modes — html, qvt, tui |
| `Payroll/PayStructureDetail` | [PayStructureDetail.xml](../screen/People/Payroll/PayStructureDetail.xml) | Dialogs — Publish, Approve, Refuse, Edit, Copy, End structure, Add component, Remove, End · Render modes — html, qvt, tui |
| `Payroll/PayStructures` | [PayStructures.xml](../screen/People/Payroll/PayStructures.xml) | Dialogs — New structure · Render modes — html, qvt, tui |
| `Payroll/PayrollExchange` | [PayrollExchange.xml](../screen/People/Payroll/PayrollExchange.xml) | Dialogs — Reconcile / Reconcile again · Render modes — html, qvt, tui |
| `Payroll/PayslipDetail` | [PayslipDetail.xml](../screen/People/Payroll/PayslipDetail.xml) | Dialogs — Issue statement, Correct pay · Render modes — html, qvt, tui |
| `Payroll/Payslips` | [Payslips.xml](../screen/People/Payroll/Payslips.xml) | Render modes — html, qvt, tui |
| `Payroll/Rates` | [screen/Projects/Billing/Rates.xml](../screen/Projects/Billing/Rates.xml) | Dialogs — Which rate, New rate, Edit the rate (icon) |

### Performance · PPL-06

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Performance` | [Performance.xml](../screen/People/Performance.xml) | Open the default child `Reviews` and return to the area. |
| `Performance/Goals` | [Goals.xml](../screen/People/Performance/Goals.xml) | Dialogs — Add goal, Update progress, Change, Close, Cancel goal · Render modes — html, qvt, tui |
| `Performance/ReviewCycles` | [ReviewCycles.xml](../screen/People/Performance/ReviewCycles.xml) | Dialogs — New cycle, Change, Close, New template · Render modes — html, qvt, tui |
| `Performance/ReviewDetail` | [ReviewDetail.xml](../screen/People/Performance/ReviewDetail.xml) | Dialogs — Acknowledge, Approve, Ask for feedback, Return self assessment, Return reviewer's assessment, Refuse, Change reviewer, Exclude, Withdraw, Add note · Render modes — html, qvt, tui |
| `Performance/ReviewForms` | [ReviewForms.xml](../screen/People/Performance/ReviewForms.xml) | Open the default child `List` and return to the area. |
| `Performance/ReviewForms/FormDetail` | [screen/Shared/SurveyFormDetail.xml](../screen/Shared/SurveyFormDetail.xml) | Dialogs — Publish, Rename, Add question, Edit, End · Render modes — html, qvt, tui |
| `Performance/ReviewForms/List` | [screen/Shared/SurveyForms.xml](../screen/Shared/SurveyForms.xml) | Dialogs — New (label depends on form type) · Render modes — html, qvt, tui |
| `Performance/ReviewRelease` | [ReviewRelease.xml](../screen/People/Performance/ReviewRelease.xml) | Render modes — html, html-print, qvt, tui |
| `Performance/Reviews` | [Reviews.xml](../screen/People/Performance/Reviews.xml) | Render modes — html, qvt, tui |

### RecordFiles · PPL-S

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `RecordFiles` | [screen/Shared/RecordFiles.xml](../screen/Shared/RecordFiles.xml) | Render modes — html, qvt, qvue, tui · [RecordFiles.qvue](../screen/Shared/RecordFiles.qvue). Inherited entries include `RecordFilesTui`. Inspect the available descendants in the consuming role. |

### Reports · PPL-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Reports` | [Reports.xml](../screen/People/Reports.xml) | Render modes — csv, html, qvt, tui |

### SelfService · PPL-03, PPL-04, PPL-05, PPL-10

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `SelfService` | [screen/Shared/PeopleSelfService.xml](../screen/Shared/PeopleSelfService.xml) | Dialogs — Set my PIN / Change my PIN · Render modes — html, qvt, tui |

### SendMessage · PPL-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `SendMessage` | [SendMessage.xml](../screen/People/SendMessage.xml) | Inspect `SendMessageForm`. |

### Settings · PPL-07

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Settings` | [Settings.xml](../screen/People/Settings.xml) | Open the default child `SettingsHome` and return to the area. |
| `Settings/ApprovalPolicies` | [ApprovalPolicies.xml](../screen/People/Settings/ApprovalPolicies.xml) | Dialogs — New rule, Change, End · Render modes — html, qvt, tui |
| `Settings/FormDetail` | [screen/Shared/SurveyFormDetail.xml](../screen/Shared/SurveyFormDetail.xml) | Dialogs — Publish, Rename, Add question, Edit, End · Render modes — html, qvt, tui |
| `Settings/Forms` | [screen/Shared/SurveyForms.xml](../screen/Shared/SurveyForms.xml) | Dialogs — New (label depends on form type) · Render modes — html, qvt, tui |
| `Settings/Lookups` | [Lookups.xml](../screen/People/Settings/Lookups.xml) | Dialogs — Add value, Edit, End · Render modes — html, qvt, tui |
| `Settings/Preferences` | [Preferences.xml](../screen/People/Settings/Preferences.xml) | Dialogs — Change |
| `Settings/SettingsHome` | [SettingsHome.xml](../screen/People/Settings/SettingsHome.xml) | Render modes — html, qvt, tui |

### Staffing · PPL-02

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Staffing` | [Staffing.xml](../screen/People/Staffing.xml) | Open the default child `Positions` and return to the area. |
| `Staffing/ApplicantDetail` | [ApplicantDetail.xml](../screen/People/Staffing/ApplicantDetail.xml) | Dialogs — Create offer, Schedule interview, Move to stage, Edit application, Choose what the panel reads, Change, Cancel · Render modes — html, qvt, tui |
| `Staffing/ApplicantPipeline` | [ApplicantPipeline.xml](../screen/People/Staffing/ApplicantPipeline.xml) | Dialogs — Add application, Move to stage · Render modes — html, qvt, tui |
| `Staffing/InterviewsCalendar` | [InterviewsCalendar.xml](../screen/People/Staffing/InterviewsCalendar.xml) | Render modes — html, qvt, qvue, tui · [Calendar.qvue](../screen/Commons/Calendar.qvue) |
| `Staffing/InterviewsCalendar/EventDetail` | [screen/Commons/Calendar/EventDetail.xml](../screen/Commons/Calendar/EventDetail.xml) | Dialogs — With a note, Send invitations (count) / Send again, Cancel event / Delete, Restore this event · Render modes — qvt, tui |
| `Staffing/InterviewsCalendarTui` | [InterviewsCalendarTui.xml](../screen/People/Staffing/InterviewsCalendarTui.xml) | Inspect `InterviewAgenda`. |
| `Staffing/JobClassDetail` | [JobClassDetail.xml](../screen/People/Staffing/JobClassDetail.xml) | Dialogs — Edit profile, Add skill, Change · Render modes — html, qvt, tui |
| `Staffing/JobClasses` | [JobClasses.xml](../screen/People/Staffing/JobClasses.xml) | Dialogs — New job class · Render modes — html, qvt, tui |
| `Staffing/OfferDetail` | [OfferDetail.xml](../screen/People/Staffing/OfferDetail.xml) | Dialogs — Approve, Record acceptance, Refuse, Declined by the candidate, Edit terms, Set pay, Withdraw · Render modes — html, qvt, tui |
| `Staffing/OfferLetter` | [OfferLetter.xml](../screen/People/Staffing/OfferLetter.xml) | Render modes — html, html-print, qvt, tui |
| `Staffing/Openings` | [Openings.xml](../screen/People/Staffing/Openings.xml) | Dialogs — New opening, Edit · Render modes — html, qvt, tui |
| `Staffing/PayGrades` | [PayGrades.xml](../screen/People/Staffing/PayGrades.xml) | Dialogs — New pay grade, New band · Render modes — html, qvt, tui |
| `Staffing/PositionDetail` | [PositionDetail.xml](../screen/People/Staffing/PositionDetail.xml) | Dialogs — Approve, Request activation, Edit terms, Refuse, End position · Render modes — html, qvt, tui |
| `Staffing/Positions` | [Positions.xml](../screen/People/Staffing/Positions.xml) | Dialogs — New position · Render modes — html, qvt, tui |

### Tasks · PPL-06, PPL-08

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Tasks` | [Tasks.xml](../screen/People/Tasks.xml) | Open the default child `WorkItemDetail` and return to the area. |
| `Tasks/WorkItemDetail` | [screen/Shared/WorkItemDetail.xml](../screen/Shared/WorkItemDetail.xml) | Dialogs — Reassign, Set due, Edit, Repeat rule / Repeat, Move to project, Add label, Add link, Create branch, Add time · Render modes — qvt, tui |

### Time · PPL-03, PPL-09

| Route | Screen source | Inspect within the activity |
|---|---|---|
| `Time` | [Time.xml](../screen/People/Time.xml) | Open the default child `Timesheets` and return to the area. |
| `Time/Attendance` | [Attendance.xml](../screen/People/Time/Attendance.xml) | Dialogs — Correct a missed day, Correct, Refuse, Turn clocking on, Employer's default, Turn off, Follow the employer · Render modes — html, qvt, tui |
| `Time/Clock` | [Clock.xml](../screen/People/Time/Clock.xml) | Supporting inspection. |
| `Time/ClockingKiosk` | [ClockingKiosk.xml](../screen/People/Time/ClockingKiosk.xml) | Render modes — html |
| `Time/HolidayCalendars` | [HolidayCalendars.xml](../screen/People/Time/HolidayCalendars.xml) | Dialogs — Add holiday, New calendar, Rename, Change |
| `Time/HoursForPay` | [HoursForPay.xml](../screen/People/Time/HoursForPay.xml) | Dialogs — Prepare inputs, Resolve a day · Render modes — html, qvt, tui |
| `Time/Import` | [screen/Projects/Time/Import.xml](../screen/Projects/Time/Import.xml) | Open the default child `Source` and return to the area. Inherited entries include `Preview`, `Result`, `Source`. Inspect the available descendants in the consuming role. |
| `Time/ImportProgress` | [screen/Projects/Time/ImportProgress.xml](../screen/Projects/Time/ImportProgress.xml) | Render modes — qvue, tui · [ImportProgress.qvue](../screen/Commons/Contacts/ImportProgress.qvue) · [ImportProgress.tui.json](../screen/Commons/Contacts/ImportProgress.tui.json) |
| `Time/LeaveAllocations` | [LeaveAllocations.xml](../screen/People/Time/LeaveAllocations.xml) | Dialogs — Allocate · Render modes — html, qvt, tui |
| `Time/LeaveBalances` | [LeaveBalances.xml](../screen/People/Time/LeaveBalances.xml) | Render modes — html, qvt, tui |
| `Time/LeavePolicies` | [LeavePolicies.xml](../screen/People/Time/LeavePolicies.xml) | Dialogs — New policy · Render modes — html, qvt, tui |
| `Time/LeavePolicyDetail` | [LeavePolicyDetail.xml](../screen/People/Time/LeavePolicyDetail.xml) | Dialogs — Assign, Run accrual, Edit terms, Close policy, Add step, Change, End, Add blocked days, Cancel · Render modes — html, qvt, tui |
| `Time/LeaveRequestDetail` | [LeaveRequestDetail.xml](../screen/People/Time/LeaveRequestDetail.xml) | Dialogs — Approve, Refuse, Withdraw, Ask to cancel, Cancel leave · Render modes — html, qvt, tui |
| `Time/LeaveRequests` | [LeaveRequests.xml](../screen/People/Time/LeaveRequests.xml) | Render modes — html, qvt, tui |
| `Time/MyTime` | [screen/Projects/Time/MyTime.xml](../screen/Projects/Time/MyTime.xml) | Render modes — html, qvt, qvue, tui · [MyTime.qvue](../screen/Projects/Time/MyTime.qvue) |
| `Time/MyTimeTui` | [screen/Projects/Time/MyTimeTui.xml](../screen/Projects/Time/MyTimeTui.xml) | Dialogs — Start timer, Log time, Return, Reopen, Edit |
| `Time/ShiftRoster` | [ShiftRoster.xml](../screen/People/Time/ShiftRoster.xml) | Render modes — html, qvt, qvue, tui · [Timeline.qvue](../screen/Projects/WorkItems/Timeline.qvue) |
| `Time/ShiftRosterPrint` | [ShiftRosterPrint.xml](../screen/People/Time/ShiftRosterPrint.xml) | Supporting inspection. |
| `Time/ShiftRosterTui` | [ShiftRosterTui.xml](../screen/People/Time/ShiftRosterTui.xml) | Dialogs — Shift, Remove shift · Render modes — html, qvt, tui |
| `Time/TeamCalendar` | [TeamCalendar.xml](../screen/People/Time/TeamCalendar.xml) | Render modes — html, qvt, qvue, tui · [Calendar.qvue](../screen/Commons/Calendar.qvue) |
| `Time/TeamCalendarTui` | [TeamCalendarTui.xml](../screen/People/Time/TeamCalendarTui.xml) | Inspect `TeamAgenda`. |
| `Time/TeamTimesheet` | [screen/Projects/Time/TeamTimesheet.xml](../screen/Projects/Time/TeamTimesheet.xml) | Render modes — html-print, qvt, tui |
| `Time/TimeEntries` | [screen/Projects/Time/TimeEntries.xml](../screen/Projects/Time/TimeEntries.xml) | Dialogs — Log time, Move, Work type, Edit entry (icon; titled Time entry ‹id›) · Render modes — qvt, tui. Inherited entries include `EditEntry`. Inspect the available descendants in the consuming role. |
| `Time/TimeImport` | [TimeImport.xml](../screen/People/Time/TimeImport.xml) | Render modes — html, qvt, tui |
| `Time/TimesheetDetail` | [screen/Projects/Time/TimesheetDetail.xml](../screen/Projects/Time/TimesheetDetail.xml) | Dialogs — Return, Reopen · Render modes — qvt, tui |
| `Time/TimesheetPrint` | [screen/Projects/Time/TimesheetPrint.xml](../screen/Projects/Time/TimesheetPrint.xml) | Render modes — html-print, qvt, tui |
| `Time/Timesheets` | [screen/Projects/Time/Timesheets.xml](../screen/Projects/Time/Timesheets.xml) | Dialogs — Return · Render modes — qvt, tui |
| `Time/WorkingScheduleDetail` | [WorkingScheduleDetail.xml](../screen/People/Time/WorkingScheduleDetail.xml) | Dialogs — Assign, Edit schedule, End schedule, Add working hours, Change, End, End for employee · Render modes — html, qvt, tui |
| `Time/WorkingSchedules` | [WorkingSchedules.xml](../screen/People/Time/WorkingSchedules.xml) | Dialogs — New schedule, Copy · Render modes — html, qvt, tui |

### Forms and dialogs supplied by templates

Inspect the shared form or dialog through the listed areas and their activities above. The template owns its fields and layout.

| Source | Consuming areas |
|---|---|
| [PeopleClock.xml](../template/PeopleClock.xml) | SelfService, Settings, Time |
| [PeopleEmergencyContacts.xml](../template/PeopleEmergencyContacts.xml) | Employees, SelfService |
| [PeopleRoster.xml](../template/PeopleRoster.xml) | Time |

## 4. Verification and design reconciliation

The first activity uses [PeopleHireWalk](../test/client/People/PeopleHireWalk.spec.js) as a fixture and navigation reference. Related scenario sources are [PeopleLifecycleUsable](../test/acceptance/People/PeopleLifecycleUsable.spec.js), [PeoplePayHandoffUsable](../test/acceptance/People/PeoplePayHandoffUsable.spec.js), [PeoplePayslipsUsable](../test/acceptance/People/PeoplePayslipsUsable.spec.js), [PeopleSelfServiceUsable](../test/acceptance/People/PeopleSelfServiceUsable.spec.js). See the [suite inventory](../test/README.md) for other scenarios and the distinction between regression and acceptance.

Use the [framework review method](../../../../../docs/dev/UI-Review.md). Check the main desktop flow at 1920 × 1080 in light and dark themes. Sample keyboard, 1280 px and 390 px where an activity’s layout or controls change. Exercise custom terminal views in the terminal. Capture the measured viewport or terminal width, role, before and after states, and persisted result. For delivery, inspect the captured output. Record a missing device, provider, fixture or renderer against the affected branch.

| Design-only candidates | Disposition |
|---|---|
| Live statutory payroll, travel requests and talent pools | Deferred in the [implementation record](impl-people.md#7-later). Reconcile a subsequently mounted route when the inventory changes. |

## 5. Coverage and findings

| Activity | Current status | Result, evidence and finding |
|---|---|---|
| PPL-01 — Hire an employee and request a transfer | exercised | HR previewed Tomas’s transfer to Merchandising, discarded the draft at Impact and confirm, and reopened his unchanged employment. Tomas opened his own Self-service page with his existing team and role. [PPL-01-transfer-draft](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-01-transfer-draft.json) · [PPL-01-self-service](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-01-self-service.json) |
| PPL-02 — Move a candidate through hiring | exercised | Two appointed interviewers scored their own interview. Payroll and HR handled the offer; the recruiter issued it, recorded acceptance, and HR hired from the accepted offer once with the approved salary. The earlier live walk covered cancellation before a stage change. [people-career scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/people-career-scenarios.json) |
| PPL-03 — Approve leave without losing shift context | exercised | HR opened the same December 7–13 Retail roster in Chromium and the 120 × 40 terminal. Both showed Tomas with four shifts totalling 30 hours, including Friday at 10:00. The terminal identified Wednesday as Leave. The shift on leave and the overlapping half-day were refused; cancelling the half-day returned its balance. [PPL-03-week](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-03-week.json) · [people-career scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/people-career-scenarios.json) |
| PPL-04 — Submit and settle an expense claim | exercised | Tomas attached a $12 rail receipt, submitted the claim, received the manager’s correction request and resubmitted. The original receipt downloaded byte-for-byte. A separate finance-approved two-line claim reconciled on screen and in print to $100 total, $40 applied and $60 unpaid. Its downloaded PDF opened as a PDF document. [PPL-04-receipt-correction](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-04-receipt-correction.json) · [PPL-04-print](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-04-print.json) |
| PPL-05 — Reconcile a preview pay run | exercised | Payroll corrected Leon’s missing salary and recalculated only him. A bonus waited for independent approval; preparing the period again kept one input per source. Payroll could read explained preview slips while the employee saw only issued slips. [people-pay scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/people-pay-scenarios.json) · [Regression results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/supporting-regressions.json) |
| PPL-06 — Complete and release an employee review | exercised | After release and acknowledgement the employee agreed a development goal. The 390 × 844 skills matrix stayed within its viewport. Separate skills and reviewer scenarios checked the verified qualification, the resulting gap and the employee’s own assessment. [PPL-06-narrow-matrix](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-06-narrow-matrix.json) · [people-career scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/people-career-scenarios.json) |
| PPL-07 — Explain the workforce shown to a manager | exercised | HR grouped November Retail headcount by department. Both the rendered report and its CSV retained Store Operations and Merchandising and omitted the separately created department with no employees. The ordinary manager was refused the employer-wide report but could open My team. HR returned from Tomas’s record to the directory and the administrator opened employer preferences. [PPL-07-departments](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-07-departments.json) · [PPL-07-role-and-return](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-07-role-and-return.json) · [Additional checks](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/additional-checks.json) |
| PPL-08 — Keep an employee concern within its audience | exercised | The intake handler uploaded a synthetic case file and found it on reload. The employee’s manager and a separately granted manager outside intake each saw no such dossier in Grievances. The named case scenario checked the other roles, case note, file record and separate IT task. [PPL-08-file](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-08-file.json) · [people-career scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/people-career-scenarios.json) |
| PPL-09 — Clock a shift from a registered kiosk | exercised | A registered software tablet handled badge and PIN, refused another employer’s badge and stopped after revocation. A second 800 × 1024 browser paired through /Device. Escape retained three unsubmitted digits; clearing the field and reopening left it blank with zero punch requests. No physical scanner was available. [PPL-09-cancel-scan](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-09-cancel-scan.json) · [people-pay scenarios](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/people-pay-scenarios.json) · [Regression results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/supporting-regressions.json) |
| PPL-10 — Deliver an issued payslip to its employee | exercised | Payroll and Tomas each opened the issued November original and correction. Tomas saw $235.20 original net, $58.80 correction and $294.00 net effect, and returned to Self-service from both. The two notification texts named the period without an amount. A separate fixture showed Hannah had no issued slip and Tomas downloaded his issued PDF. |
| PPL-S — Supporting inspection | exercised / partial | HR logged a synthetic Employee360 note; the text persisted after reload. A separate reader session reached the directory but the initial selection opened a different employee (PPL-UI-002). A same-record reader and attachment or map comparison remain open. |

**PPL-UI-001 — P1, fixed and retested December 4.** In Pay runs, `people.payroll` selected Walk monthly staff, run 100000. The list rendered `//People/Payroll/PayRunDetail` as a plain URL. Chromium interpreted People as a hostname and left the application. The detail’s Pay runs link had the same defect. People’s shared screen paths now use the screen URL resolver on the affected links, including the corresponding claims, leave, review and payslip links. The same operator subsequently opened the run and returned to the list on the original host. The approver’s HTML regression checks the route and run identifier. December 5 review: seven more such links are resolved too, fixed December 5 (798ef5c5, 79710020). PeopleReviews, PeopleEmployees and PeopleAccess pass. The December 5 browser results below identify the links exercised. They were Goals’ Back to the review, Clock’s Request leave, Attendance’s Time import, a claim’s invoice and, in Employee360, Qualifications, Skills matrix and a review’s cycle; Home’s counts now take Employees from the shared links. Renders through the web root check the hrefs of Goals, Employee360 and Home; Clock, Attendance and the claim have no render where their link shows, so they wait for the activity retest. The literal paths left are read outside the screen’s resolver: Today, palette, notice and record links, the self-service links Commons also mounts, the calendars’ event data, and the print links of the `/apps` workaround. December 5: the print links are screen links again (d53ede7b), since the framework leaves a new-window link to the browser and sends a `/qapps` print on to `/apps` (mr-moqui merge 87b9bbf99): ReviewDetail's Released review, TrainingDetail's Certificate, OfferDetail's Preview the letter, ExpenseClaimDetail's Print and Employee360's letter preview, with the print screens' own qvt and tui links built by `sri.buildUrl`; PeopleOffers and PeopleExpenses check their links' screen, html-print and target, and Marketing's report prints went the same way (MarketingReports). ReviewDetail's Released review, TrainingDetail's Certificate and Employee360's letter preview have no regression render where the link shows: they wait for the activity retest. The same day's sweep made 31 such plain links in Sales, Commerce and the shared AgreementDetail screen links (9b733635; SalesReports, SalesAgreements, SalesQuotes and CommerceOrders find no `//` href). [Before and after](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/PPL-routing.json) · [Related regression results](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/targeted-regressions.txt).

**PPL-UI-002 — P2, closed as not reproduced in the December 5 browser recheck.** In PPL-S a separate reader session reached the directory, and its first selection opened a different employee. The record names neither the row chosen nor the employee opened. As `people.reader` and as `people.hr`, through the web root, every directory row’s link (seven rows) opened the Employee360 of the person it named in html, and the qvt render carries each row’s own `partyId` in its link. The browser pass below records the row, destination and filter state for both roles.

**December 5, R8 links follow-up.** People's remaining literal /qapps paths come from the resolver (4ccfb203):
TeamCalendar's and InterviewsCalendar's event URLs (Calendar.qvue opens them through setUrl), ShiftRoster's Print
(sri.buildUrl('../ShiftRosterPrint') with the roster's days, not people.webBase), and Self-service's task and leave
request links (//Commons/Tasks/TaskDetail, //People/Time/LeaveRequestDetail). Regressions: PeopleLeave (the absence's
URL) and PeopleRoster (the Print address). Left: ExpenseClaimDetail's /fop/apps PDF (no resolver form and no sharedLinks
key), Employee360's BadgePrint POST form, and the links People.js builds (get#SelfServiceContext, palette, record
links). The interviews calendar and Self-service's two links have no regression check that shows them; the print links
batch E converted (d53ede7b) and D2's plain //People links were not redone; activity retest pending.

## 6. Batch record

December 4, 2026 — Source inventory and activity preparation only. For each live batch record its date, revision, actors, activity IDs, evidence location, findings, and any blocked or partial continuations.

## Live review · December 4, 2026

Framework `5ecb33cae`, mr-boss `e8a8f1d9`, Mantle `8bf3624c`. A fresh disposable demo database was loaded with local email capture. The review used named roles in Chromium at 1920 × 1080 unless a different size is stated. [Run receipts](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss/coordinator/PPL.md).

## Branch continuation · December 4, 2026

The December 7 roster comparison used the same Retail fixture and time zone in both clients. The downloaded finance claim also preserved all three displayed balances in its PDF. [Terminal roster](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-03-terminal.txt) · [Expense PDF](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/PPL-04-claim.pdf)

[Continuation evidence and review conditions](../../../../../../mr-moqui-info/ui-review/2026-12-04-boss-continuation/coordinator/README.md).

## December 5 verification of finding fixes

PPL-UI-001 passed for the original payroll round trip. The payroll operator opened Walk monthly staff (run 100000) and returned to Pay runs on the same host. HR followed Qualifications and Skills matrix from Tomas’s employee record and Time import from Attendance. Tomas opened his leave request from Self-service, his claim from the expense list, and his released review from Goals. [Pay run](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/payrun.json) · [HR destinations](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-destinations.json) · [Employee leave and claim](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-self-leave.json) · [Released review and Goals](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-released-review.json)

For PPL-UI-002, the reader and HR each opened all seven visible employees from the unfiltered directory, checked the name and party ID against the selected link, then used Back. Each filtered the directory to Tomas and opened the sole result. All 16 selections matched. The earlier report did not identify the mismatched row. The separate attachment and map comparisons in PPL-S remain open. [Reader selections](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/employee-reader.json) · [HR selections](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/employee-hr.json)

The roster’s Print opened December 7–20 with the requested fourteen days. Tomas’s released review, certificate and expense claim opened in separate print windows with the expected record contents. Payroll opened the hired candidate’s issued PDF. On a separate fresh fixture, the recruiter opened the draft offer’s Preview the letter in a new window showing Spec Offeree. HR opened Issue letter for Ines Varga’s separation and previewed her letter in its own window. Both links preserved their record IDs and rendered html-print. [Draft offer](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-draft-offer.json) · [Employee360 letter](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-employment-letter.json)

The review-cycle link, claim invoice, conditional Clock link, interview and team-calendar event clicks, Self-service task click, and Home count comparison remain outside this browser sample. [Two-week roster](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-roster-print.json) · [Training certificate](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-certificate-print.json) · [Issued offer](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/people-offer-letter.json) · [Named scenario and regression results](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-verification/people-projects/checks.json)

## December 5 branch audit

All ten primary activities have a recorded execution. The December 4 checkpoint predates the later transfer, receipt, roster, pay, review and case evidence. The supporting employee-file and map comparison was still partial when the December 5 findings were retested. That comparison now has a named employee, two roles and a downloaded file. [Browser observations](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/people-browser.json) · [Terminal skills matrix](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/skills-terminal.txt) · [Named scenario outcomes](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/scenario-results.json)

| Activity | Latest branch evidence and any remaining limit |
| --- | --- |
| PPL-01 | The retained transfer draft left Tomas’s employment unchanged. HR’s Home showed seven people and seven employments. Each link opened seven directory rows. The scoped reader and HR previously opened the correct employee in all 16 directory selections. |
| PPL-02 | The recruiter clicked Lena Mailer’s December 8 interview in the agenda. It opened event 100025 for the spring Sales associate interview. The two board members’ independent scorecards are covered by PeopleRecruitingUsable. Draft and issued offer letters were verified earlier. |
| PPL-03 | The December 7 team agenda showed Tomas as Out. Its link opened his approved December 9 one-day Annual leave request. The no-clock reader’s Request leave opened the leave form. The earlier browser and terminal roster, overlapping request and cancellation checks remain applicable. |
| PPL-04 | John opened the approved claim’s invoice 100053, which named Tomas and showed Finance approved. The employee’s corrected claim retained the downloaded receipt. The scenario compared the approval, advance, settlement and payment. On returned claim 100052 Tomas attached a 58-byte receipt, changed the description and dismissed the editor. The original description and byte-identical receipt survived reopening, and Tomas resubmitted the claim. |
| PPL-05 | Missing salary, held input, recalculation, deduplication and preview-versus-issued access were exercised in the pay scenarios cited above. Statutory finalization is outside the activity. |
| PPL-06 | The development user clicked Store Operations 2026 in Tomas’s Employee360 and reached his review 100002. The native terminal matrix filtered to Tomas and showed one person with skill, level, requirement and state. The narrow Chromium result and release/acknowledgement scenario remain cited above. |
| PPL-07 | HR’s headcount matched the destination list. On Tomas’s work-address map HR and the directory reader saw the same recorded point. The unmapped home address offered a map only to HR. Both roles returned to Tomas. The earlier empty-department and restricted-manager checks remain applicable. |
| PPL-08 | The intake handler’s upload, separate case-reader/manager exclusions and separate IT task were exercised as recorded above. |
| PPL-09 | Registered software tablet, declined cross-employer badge, revoked device and cancelled scan have receipts above. Physical barcode-scanner operation remains unverified. |
| PPL-10 | The original and correction, employee/other-employee comparison, PDF and Self-service return all have earlier live results. |
| PPL-S | HR uploaded a 48-byte text file to Tomas’s employment and downloaded the identical contents after reopening. A directory reader opened that same employee without the files panel or Upload. HR opened both work and home maps; the directory reader had only the mapped work address. The newly invited employee selected her own Sign the staff handbook task, reached Commons task 100012 and returned to Self-service. |

[Exact local follow-ups and device or provider limits](../../../../../../mr-moqui-info/ui-review/2026-12-05-boss-branches/people-projects/remaining-branches.md).
