## Pay runs, payslips and corrections

Payroll here is generic. It has no country's tax, social insurance or other statutory rules: only a demonstration
localization, which is synthetic and never live. So a pay group that is calculated here is **preview only**: a pay run
can be prepared, calculated, reviewed and approved, and its payslips read, but it cannot be finalized. No payslip is
issued to an employee, and no pay invoice or payment is made. To pay for real, a group needs a localization for its
country, or an external processor that calculates it (**Calculated**, By an external processor), whose results are
imported in **Payroll exchange**; then **Live pay** can be turned on for it. Payroll statements and statutory reports
are not built.

### Setting up

Under People > Payroll, **Pay components** are the earnings, deductions and employer contributions with their
calculations; **Pay structures** group components; **Pay groups** set the pay frequency, periods and pay dates; and
**Pay assignments** put each employee on a structure and a group. **Rates** holds employees' pay rates; your own is set and ended by
another payroll editor. The rate of somebody who works for several employers names the employer it is of. Components and
structures take effect when a payroll approver approves them.

### Pay runs

**Pay runs** lists runs by pay group and state; **Needs attention** shows runs with an employee in error or pending,
returned by the approver, or whose approval no longer holds. **New pay run** takes a pay group's prepared period, its
pay date and an optional **Source cutoff** (time and leave approved after it wait for the next run), and a kind:

- **Regular** pays the period. A period has one regular run.
- **Off-cycle** pays only the period's approved pay adjustments that no run has taken, on any pay date.
- A **Correction** run is made from a payslip, with **Correct pay**.

A run is **Draft**, **Calculating**, **Review**, **Approved** or **Cancelled**; its chip also says **Waiting for
approval**, **Returned** with the reason, or **Approval no longer holds**. **Finalizing** and **Finalized** apply only
to a live pay group.

### The run's steps

1. **Population**: the employees the group pays in the period. **Exclude** takes a reason, which the approver sees;
   **Include again** reverses it. **Bring in step with the group** adds and removes employees after assignments change.
2. **Inputs**: the period's approved hours, leave, pieces and expense claims payroll took become pay inputs once,
   with **Prepare inputs**. An employee with time to approve or attendance to resolve is left out and named; Hours
   for pay resolves them. Only approved pay adjustments are paid.
3. **Calculate and review**: **Calculate** works out each employee on their own; one in error is named and the others
   go on, and a long run is calculated in parts (calculate again to go on). Each employee shows gross, deductions,
   net, employer cost and the change from the last run; opened, each line with how it was worked out.
4. **Approval**: **Ask for approval** sends a run in review once every employee is calculated or excluded. A payroll
   approver who neither selected nor calculated the run may **Approve** it or **Return** it with a reason. Approval
   makes the run's payslips. Any later change to the population or the inputs needs approval again.

**Cancel run**, with a reason, is possible until the run is approved: its inputs are released and the period may be
run again. Nothing in these steps pays or posts anything. While its pay group is not live, the run's **Finalize** step
says why, and the run stays a preview.

Approving or finalizing a run, approving a pay adjustment and changing a payroll bank account ask for your password when you
signed in more than five minutes ago. Your own payroll bank account, as your own pay, is changed by another payroll editor.

### Payslips

**Payslips** lists the slips of approved runs: **Preview** (what the run would pay; payroll's alone), **Withdrawn** (a
preview the run no longer stands behind, as when it is calculated again), and, for a live group only, **Final** and
**Issued**. **Corrections** and **Historical pay records** (pay recorded before People, never recalculated) are their
own views. A payslip shows its **Pay breakdown** line by line with each rule and how it was worked out, the totals,
the year to date and the inputs it paid. Employees see only their own issued payslips, on their self-service page.

### Corrections and overpayment recovery

**Correct pay** on a payslip, with what changed and a pay date, makes a correction run of its own: it recalculates
that employee's period as the sources and rules are now and pays the change on a new slip linked to the original,
which stays as it was. A slip has one correction open at a time. The run is calculated and approved like any other.

**Overpayment recovery** holds, by employer, the deduction through which a correction that pays less than was paid is
recovered on the employee's next regular runs, and the most recovered a period: an amount, a percentage of net pay,
or both. It applies once a live pay group's run is finalized; from someone who has left it is a receivable.

### Pay adjustments

**Pay adjustments** are payroll's reasoned inputs: an earning or a deduction for an employee, once or each period
through an end date, or **Recover an advance** paid to them. Each waits for a payroll approver who did not make it:
**Waiting for approval**, then **Approved** or **Refused**; **Voided** once withdrawn with a reason; **Finalized**
once paid by a live pay group's final run. A waiting one can be edited; a finalized one is never changed, and
**Correct** makes a linked adjustment of the difference.

**Payroll exchange** exports a period's approved inputs for an outside payroll processor, and imports pay history
and a processor's results, each previewed and reconciled before it is done.

### Who may do what

Payroll operators set up pay, prepare and calculate runs, make adjustments and corrections; payroll approvers approve
runs, adjustments and setup changes, never their own. Pay amounts are kept from Assist.
