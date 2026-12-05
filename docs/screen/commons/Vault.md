## Vault and vault key

A vault keeps passwords, one-time codes, notes, cards, identities, private contacts and other secrets under a key the
server does not hold. Items are sealed and opened in your browser (or the desktop and mobile apps): the server keeps
each vault's id, lock, owner, members and roles, item counts, sizes and dates, and ciphertext. It never sees a vault's
name, an item's name, type or value, your key passphrase, a vault password or key. **What the server sees**, under
More, lists the limits: this page runs code the server sends, so a server that was changed could send code that takes
your passphrase; while a vault is open, a script on any page of this server could ask this tab for its items; the
server could hold back an item or give an older copy (the browser warns when an item comes back older than it saw);
and someone with a copy of the database can try to guess a vault password offline, so use a long one or a generated
key.

### The two locks

When you make a vault you choose its lock, and it never changes:

- **Shared key**: opened by your vault key (below). You can share it, and each member keeps access of their own.
- **Single secret**: one password or generated key, yours only. It cannot be shared, and nobody can recover it for
  you. Only that password or key opens the vault; it is never sent to the server and not stored anywhere, so if you
  lose it, everything in the vault is lost for good. Keep it in a password manager you already trust that is not on
  this server, or on paper with your important papers, in two copies in two places, never only inside this vault. A
  password is typed twice and checked for strength; a generated key is shown to download or print, and you type its
  last 8 characters back. **I have stored it outside this server** comes before the vault is made. A single-secret
  vault not opened for 30 days reminds you to open it once, to show the password is still kept.

Under a vault's own **More**, a manager (or a single-secret vault's owner) may **Rename** it, its new name sealed as
the first was, or **Delete the vault**.

### Items

**New item** adds a login, one-time code, note, card, identity, private contact or another type. A login's websites
say where the desktop and mobile apps fill it (its site with any subdomain, this host only, this exact address and
port, pages that start with it, or never). The search looks over the items of the open vaults: their names, types,
websites, tags and the fields that are not hidden. An item's
hidden values show only with **Show**; **Copy** clears the clipboard after 30 seconds. An item also has **History**
(its earlier versions), **Edit**, **Send a copy**, **Copy to another vault** and **Delete**. A passkey is made by a
site in the desktop app and is read only here. **Codes** lists the one-time codes of the open vaults, as an
authenticator app does; **Add a code** scans or reads a site's QR code, or takes its setup key.

### Members and fingerprints

A shared-key vault's **Members** have **Manage**, **Write** or **Read**. Before you add someone, or send them an item,
compare their key's fingerprint, six words, with them on a call or in person, not by email or chat: it must be exactly
the words shown. When someone's key changes, it is compared again before it gets access. **Remove** gives the vault a
new key the removed member never receives; a copy they made of an item before stays theirs, so change those
passwords at their source. Under **Organization recovery** a manager may **Turn recovery on**, when the organization
has a recovery key: then a member who loses both their passphrase and their recovery code can be given access again
by enough of the recovery key's holders acting together, who could open the vault that way, and every member is told
of a recovery. Off, only the members can do that.

**Send a copy** seals an item to one person's vault key; only they open it, and they file it from **Sent to you** into
a vault of their own.

### Import, export and lock

**Import** reads a Bitwarden export (JSON, not encrypted), a KeePass export (XML or CSV) or an encrypted vault export,
at most 10 MB, in your browser; delete an unencrypted export file once it is imported. **Export, encrypted** saves a
vault under a password of its own; it is your own backup, since the server cannot restore a vault without your keys.

**Lock** forgets every key in the tab. The vault also locks after 15 minutes without use (your administrator may set
another time), when the tab is hidden for a while, when you sign out, when you go to a screen other than the vault
screens and Contacts, and when the tab closes. In the desktop and mobile apps the key can be remembered on the device
for a time you choose; Lock makes the device forget it too.

### Settings > Vault key

Your vault key opens the vaults you share and lets people send you items. It is made in your browser under a **key
passphrase**, which is not your sign-in password and never reaches the server. Setting it up shows a **recovery code**
once: print or save it with your important papers, then type one group of it back. Setting up, opening and changing
the key need a recent sign-in with a second factor, SSO or a paired device: the page asks you to confirm who you are
when yours is not recent, and an account without a second factor sets one up in Account first.

Here you also unlock the key, **Change the passphrase**, **Use the recovery code** when you forgot the passphrase, and
see your **Fingerprint**, the **Keys you checked** and the **Devices that remember your key**. **Make a new key** is
only for when both the passphrase and the recovery code are lost: your shared vaults stay closed to the new key until
another member compares it and gives it access again, and your single-secret vaults are not changed.
