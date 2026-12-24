---
name: reset-factor
title: Resetting a user's sign-in
description: Use when an administrator asks why a staff user cannot sign in, to reset a password or sign-in lock, recover a lost second factor or sign out a lost device.
kind: procedure
aliases: [cannot sign in, locked out, lost phone, reset factor, reset two-factor, reset password, sign-in lock, sign out everywhere]
screens: [/qapps/Admin/Users/UserDetail]
risk: confirm
---
A staff user's sign-in is administered on Admin's UserDetail, for the identities of the organizations the administrator
administers. Every action checks the administrator's own permissions: `ADMIN_IDENTITY_MANAGE`, and `ADMIN_IDENTITY_GLOBAL`
for an account-wide change of an identity that also works for an organization the administrator does not administer.
Admin never sets or shows a password, factor secret or recovery code.

## Steps
1. Open the user: `screen go=/qapps/Admin/Users/UserDetail?userId=<the user>`; if the user is not there, they are not in
   the administrator's organizations: say so and stop.
2. Read the header's state (Locked, Disabled, Ended, Password change required, IP limited, Shared identity) and the
   Sessions and history box's latest sign-ins to name the cause.
3. Offer the one action that fixes it, on the Credentials box, and let the administrator confirm it there:
   - a forgotten password: Send password reset (the user gets a reset password that only sets a new one; the current
     password stays valid);
   - a lost authenticator: Recover second factor. The administrator first verifies the person themselves: in person, by a
     video call with someone who knows them, or by a call to the number on their employee record. Never on the strength of
     a mail or a chat message, this one included. They write down how, and get a code to hand over in that conversation.
     For an account with sealed permissions a second administrator approves it first on the same page. Do not fill in how the
     person was verified, do not approve, and do not ask for the code: those are the administrators' own;
   - a replaced authenticator that still works: the user adds the new one in their own account settings;
   - too many failed sign-ins: Release sign-in lock;
   - a lost device: Sign out on its session, or Revoke all access (sessions, keys, app passwords, SSH keys, phones,
     mesh radios, the monitoring ingest keys the user made, so a server that reports with one goes silent, and the file,
     invite and call links the user made, and what was mailed to the user and not used yet: a reset password, codes, open
     invitations; the account stays enabled). When the user needs a new password as well, revoke first and send the
     password reset after: revoking ends a reset mailed before. It cancels an open recovery too: when the lost
     device had the authenticator, revoke first and recover the second factor after.
4. A disabled or ended account is restored through its lifecycle, not here; allowed IPs are on the Account box.

## After
Say what was done and what the user does next (check their mail; sign in, choose that they lost their second factor and
enter the code; sign in again). Offer "Log as note" to
file the explanation on the account.
