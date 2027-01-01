## Files, drives and sharing

Files keeps documents in **drives**. The rail lists **My files** (your own drive), the shared drives you are a member
of, **Records** (the files of the records you may see, by kind of record), **Shared with me**, **Shared by me**,
**Recent**, **Favorites**, your tags, **Trash** and the open drive's storage used.

### Working with files

A folder shows as a list or a grid, with sort, a type filter and **Search files** (this folder and below, or every
drive). **Upload** takes files or a whole folder, also by dropping them on the page. When a file of the same name is
already there you choose **Replace** (the old file stays as a [version](#versions)), **Keep both** or **Skip them**. **New** makes a
folder, a text file or a markdown note. Each item's menu has **Open** (**Preview** for a file), **Download** (a folder
as a zip), **Share**, **Copy a link to it** (for those who may see it), **Edit** for a text file (**Edit as text** for a CSV, TSV or SVG), **Rename**, **Move**,
**Copy**, **Add to favorites**, **Tags** and **Move to the trash**. A file that one of your apps can open or import has that
too, also under **Open with** in its preview: the app opens with the file chosen, and saves nothing until you do. These are **Open in CalcGrid** ([Spreadsheets](#spreadsheets)), **Make a page** ([Documents as pages](#documents-as-pages)), **Add to a calendar** (ICS), **Import contacts**
(VCF, CSV), **Import into mail** (EML, MBOX), **Show on a map** (GPX, KML, GeoJSON and other map files) and **Add to a board** (pictures,
PDF, Excalidraw drawings and Mermaid diagrams). The details pane shows a preview with the
details, the **Sharing**, the **Versions** and the **Activity**.

When someone else saved the file while you had it open in **Edit**, **Save** does not write over theirs: the editor says
so and keeps your text until you save it or press **Cancel**. **Compare** shows what differs between the file as it is and your
text, also after you edited it further, and **Save anyway** makes yours the newest [version](#versions) (theirs stays as one). When the
file was moved or deleted meanwhile, **Save anyway** makes it again where it was. A text file that is not in UTF-8 does not
open in **Edit**, as saving it would lose characters: download it.

**Edit** opens any file that is text by its name, up to 2 MB: notes, tables, web pages, configuration, source code, and
calendar, contact and EDI files. The line ends stay as the file has them. Where it has both kinds, a line you do not change keeps its own, in a file of up to 50,000 lines. Markdown has a preview, plain text a simple editor, and
the rest an editor with line numbers and colors. A Word, PowerPoint, Excel or Outlook file of the older kind (DOC, PPT,
XLS, MSG) has no preview: the page says which newer kind to save it as.

The preview of an archive (ZIP, TAR and the like) lists the names and sizes in it, and that of a SQLite database shows the first
rows of each table under a tab. A document, spreadsheet, archive, message or database file that cannot be shown says why: it is
too large, has a password, is damaged or is not what its name says, or this server does not read its kind. When the server was only busy or the file took too
long, **Try again** asks once more. A preview that shows the first part of a file says so.

### Files in a terminal

In the [terminal](https://github.com/moqui/mr-moqui/blob/master/docs/ui/TUI.md) Files lists the drives and folders, and a file's name opens it: a text, the first
rows of a sheet or a table, the names in an archive, or why there is nothing to show. **Download** and the apps that open the
file are above it. Pictures, PDF files and recordings are not shown there.

A text file you may change is edited where it is shown, and Ctrl+S or **Save** saves it as a new version with its line ends kept. When
someone else saved the file meanwhile, your text stays in the editor and nothing is saved: F5 shows theirs beside yours, and **Save
anyway when someone else changed the file** makes yours the newest. When the file was moved or deleted, or may not be edited here
any more, F5 leaves your text in the editor and says so. With **Save anyway when someone else changed the file**, a file that is
gone is made again. These are shown and not edited, and the page says which it is: a file
over 64 KB or 5,000 lines, one not in UTF-8, one with characters that a terminal does not show (a byte order mark, a form feed, a lone
carriage return, marks that turn the direction of the text), and a record's file. A tab shows as one space and stays a tab; the Tab key
adds spaces.

In a folder you may change, a picture's menu and its preview have **Mark up**: draw on the picture with a color, freely or with
lines, rectangles and ellipses, and **Save a copy** keeps the result beside it as "name (marked).png". The picture stays as it was.
A picture from a phone or a scanner (HEIC, HEIF, TIFF) or a BMP also has **Save as PNG**, for a copy that every browser and program
shows: at full size, so often larger than the picture, and of the first page where a TIFF has several. A HEIC, HEIF or TIFF is
marked up at up to 2048 pixels a side; for full size, save it as PNG first.

### Spreadsheets

**Open in CalcGrid**, on an XLSX, XLSM, XLSB, ODS, CSV or TSV file, also one attached to a message or a page, opens it
as a sheet to read, calculate and edit, up to 32 MB. The page says what of the file is not in the sheet. Your changes are not in the
file until you press **Save to Files**. Until then they are only on the server, which keeps them while the page is open, for up to
twelve hours after your last change, and for 20 minutes after you go to another screen: open CalcGrid again and choose the
sheet under **Left with changes that are not saved**. They are lost when you close or reload the tab, when your computer
sleeps for more than 20 minutes, and 20 minutes after your sign-in ends, as it does when you do nothing for an hour.
**A copy** goes beside the file as an XLSX, or to My files when you may not write
there, and **A new version of** the file is offered for an XLSX read whole that you may change. It is kept as a
[version](#versions), but print settings, data validation and protection may be lost. When the file changed since you
opened it, nothing is saved until you choose a copy or **Save anyway**. A sheet opened here holds no data of the
business; for that, open the file in Insights.

### Documents as pages

**Make a page**, on a DOCX, ODT, RTF, EPUB, PPTX, ODP, HTML, Markdown or text file, also one attached to a message or a page,
makes a page of its text with its pictures. For a file of your own device use **From a file**, in **New page** of Knowledge
or beside **New note** in Notes.

The page goes to your notes unless you choose another space, and the list says who may read each. **Under** puts it below
another page of that space. With no **Page name** it has the title of the document, and a number when a page has that name
already: no page is written over. The file itself is kept with the page unless you say otherwise, but for Markdown and text.

A book (EPUB) becomes a page for each chapter, at most 200, below one with the list of them, or **One page**. In your notes it
is always one page. After it is made a message says what the page does not have as the file has it, such as comments, headers
and footers, or pictures that are too large. The file does not change, and later changes of it do not reach the page.

### Drives

Files > Drives (**Manage drives** in the rail) lists your drives with their storage, members, space used and your
permission. **New drive** makes a shared drive of one of three kinds:

- **Folder**: each file keeps its own versions.
- **Version-controlled in the database**: every change is a commit, and it is in the backup.
- **Version-controlled on disk**: a git repository on the server that can be cloned.

A drive has **Members**, who may **View**, **Edit (add, change, share)** or **Manage the drive**, a **Quota in MB** and
**Most files** (each empty for none). An upload that would go over either is refused whole. A drive's **Settings** change
its name, description, limits and members, show its addresses for a desktop or phone app (WebDAV, SFTP and, for a
version-controlled drive, git), export it, and **Archive** it: it becomes read only and leaves the rail until **Bring
back**. The owner and managers change a drive; system administrators also add a read-only mirror of a git repository
with **Add mirror**.

**Add a directory** makes a drive of a directory that is on the server already, for an administrator who may manage its
database (`DATABASE_ADMIN`). Give its full path. The files stay where they are: a change in the drive is a change there, and
other programs' changes show in the drive. They keep no earlier versions, and hidden files and links are not shown. Choose
whether the files **can be changed** or are **read only for everyone**, and the members, who may only view unless you choose
more. In HOME only such an administrator sees the button. A path that the server cannot reach is refused with the system's reason. The drive's Settings show the path to such
an administrator only.

### Import a folder tree

**New** > **Import a zip file** unpacks a zip (or a tar, also gzipped) into the folder you are in, with the folders in it. The
zip itself is not kept. **New** > **Import a directory of the server** copies a directory that is on the server, by its full
path, for an administrator who may manage its database (`DATABASE_ADMIN`); the directory stays as it is, and later changes
there do not follow. For a folder on your own device use **Upload a folder**.

Both go into a folder of their own name unless you clear that, and a file that is there already is left as it is unless you
choose **Replace it** or **Keep both**. A message counts what was added, replaced, skipped and left out. Links are left
out, and so are the hidden files of a directory. One import takes at most 100,000 files and folders, 32 folders deep and 4 GB, and what
the drive's limits allow; past that nothing is imported.

### Versions

Each save of a file is a version, with an optional note of what changed. Versions lists them; **Compare with the one
before** or **with the current one** shows the lines that changed in a text file, **Download this version** gets it,
and **Restore this version** makes it the newest version; the others stay.

A drive that is a directory of the server keeps no versions: there **Replace**
and **Save anyway** write over the file that is there for good.

### Trash

**Move to the trash** takes a file or folder out of its folder with its whole history. The trash is per drive; items
there keep their history, and **Restore** puts them back where they were, unless something else is there now.
**Delete forever** and **Empty trash** remove them for good and cannot be undone (on a version-controlled drive the
file stays in the drive's history). What stays in a trash longer than the period the system keeps it (30 days
unless your administrator changed it) is deleted on its own.

A file removed from a record goes to the trash of Records. Restore puts it back on its record, with its versions,
when you may still change that record's files; Records' trash has no Delete forever or Empty trash.

### Sharing with people

**Share** gives people or groups **View** or **Edit** on a file or folder, or **Add files only** on a folder. They are
told, and the item shows under their Shared with me, which, like Files > Shares, has **Accept** and **Decline**.
**Stop sharing** ends it; those who had it can no longer open it. Only those who may change an item may share it, and
with a group only one they are in, unless they manage the drive. Its creator or a manager of the drive stops a share.

### Links

A link lets anyone open the file or folder without signing in, so add a password and an end date for anything
private. **Visitors may** **View and download**; on a folder also **Only add files (a file drop)** or **View, download
and add files**. The link has an optional **Label**, **Password** and **Until** date. Copy the link when it is made:
it is shown only once. Only a manager of the drive makes a link.

The visitor gives the password if there is one, then sees the file with its preview and download, or the folder's
list with a download of all as a zip. On a file-drop link they see only an upload form, with their name, and none of
the folder's files; an uploaded file never replaces another. Files > Shares lists your links with how often and when
each was opened; **Revoke** ends one at once, as its end date does.

### Files on a record

A record's **Files** panel (on a task, a request, an order, a contact) lists its files: **Upload** or drop them, **Add
from Files** (copies are added; the files stay where they are), preview, download, see and restore versions, upload a
new version, and **Open in Files**. A click on a file shows it as Files does, an archive's names too, or says why it cannot; one of
another kind is downloaded. The same files are in Records, by kind of record, read only there. Who may add and
remove a record's files is the record's own rule: who sees an asset or a maintenance record may add a file
to it and remove the ones they added, and replacing a file or removing another's needs the permission to change the record: to
adjust stock for a stock asset, to edit maintenance resources for equipment and its maintenance.
