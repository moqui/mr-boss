---
name: manufacturing-release-work-order
title: Releasing and starting a production work order
description: Use when the user asks why a production work order cannot be released, started or completed, what is short on it, or how to release it.
kind: procedure
aliases: [release the work order, release the production run, staged release, components short, why can't I release, start production, complete the production run, production order, manufacturing order, what blocks the release]
screens: [/qapps/Manufacturing/WorkOrders/Find, /qapps/Manufacturing/WorkOrders/WorkOrderDetail]
risk: confirm
---
A production work order makes a quantity of a product from its bill of materials and routing, on Manufacturing's work order
screen as the signed-in user. Its Lifecycle lists each action open from the status, with what it would do or why it is
refused now, and every action is made at the revision the user saw. A planner releases; a supervisor starts, holds,
completes and approves a staged release. Never press Release, Request staged release, Approve staged release, Start or
Complete for the user, and never move a work order's status any other way.

## Steps
1. Open the work order: `screen go=/qapps/Manufacturing/WorkOrders/WorkOrderDetail?workEffortId=<the work order>`. This is
   Manufacturing's production work order, not a Maintenance work order.
2. Read the header (status, Released with its time or Not released, the revision, a staged release approved) and the
   Lifecycle dialog: for each action, allowed or the reason it is not.
3. For a draft, say what Release checks: the product can be produced, the method is valid and released as of the work order's
   method date (if it was released again since, the draft can be re-exploded as of now and stays a draft to review), each
   operation's quality template is published, and the stock. A product with no released BOM needs a method approver to release
   one first.
4. When components are short, the planner may Request staged release, and a supervisor decides it with Approve staged
   release (with no request waiting, its Asked by names the planner who asked), unless the production policy allows staged
   release without approval. The short lines then stay blocked for issue until stock covers them. Never approve one for the user.
5. For Complete, name what refuses it: output held awaiting disposition, a loss waiting for approval, an inspection pending or
   failed, an operation running or paused. The Quantities tab's Complete takes the choices for output still to produce,
   material not issued and operations not reported.

## After
Close is not an action here: Accounting's cost close closes a completed work order. A started work order is ended on its
Changes tab by a reviewed plan. Operations start on the shop floor only while the work order is Running.
