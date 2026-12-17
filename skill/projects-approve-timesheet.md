---
name: projects-approve-timesheet
title: Reviewing a timesheet for approval
description: Use when an approver reviews a weekly timesheet, asks which weeks wait or are missing, or how to approve, return or reopen a week.
kind: procedure
aliases: [approve the timesheet, review the timesheet, timesheets to approve, return the timesheet, reopen the week, missing timesheets, weekly hours, time sheet, flags on the timesheet, submit my week]
screens: [/qapps/Projects/Time/Timesheets, /qapps/Projects/Time/TimesheetDetail, /qapps/People/Time/Timesheets, /qapps/People/Time/TimesheetDetail]
risk: confirm
---
Each person has one timesheet a week, which they submit and an approver approves, on the timesheet screen of Projects (or
People's Time & leave) as the signed-in user. Who approves is the organization's time setting (the projects' managers, the
line manager, or a project manager who may approve time), and nobody approves their own week. Never press Approve, Return,
Reopen, Remind or Submit week for the user, and never change an entry to make a week pass.

## Steps
1. Open the week: `screen go=/qapps/Projects/Time/TimesheetDetail?timesheetId=<the timesheet>`, or find it on Timesheets
   (To approve, Mine, Returned, Missing, Approved, All).
2. Read the state (Open, Submitted, Returned, Approved), the person and week, the entries by day and the totals by project,
   against the working hours: a day below its hours is marked.
3. Read the Flags and say each in one line: entries without a comment where one is wanted, time on no work item, time on a
   day off or on a closed item, days over 12 hours. Name only what the page shows; rates and amounts show only to those who
   manage project money, and pay only to those who may see pay.
4. Say what the approver may do: Approve, or Return with what to change (the reason goes to the person and the week opens
   again for changes). Reopen takes an approved week back to Open and is refused once an entry is invoiced or payroll paid
   the week.
5. For the Missing list, Remind tells the people whose week is not submitted; that is the user's to press.

## After
Once submitted, a week's hours, days, work items and comments are locked until it is returned or reopened. The person and
the approvers are told when a week waits, is returned or is approved.
