## Product Import

**Import catalog** on Products' Home loads catalog records from a CSV file or a
workbook in five steps: upload, map, validate, review
and apply, results. Each import is kept as a run of its own: leave the page and come back, and it resumes where it was.
Only you see your runs.

### What can be imported

Choose the **Import kind**: products, product identifiers, category memberships, product features, selling prices,
supplier prices or reorder rules. **Download sample CSV** gives a file with the columns of that kind. A product row may
carry an identifier; the product and its identifier are saved together or not at all.

A file is at most 2 MiB and 5,000 rows: a CSV in UTF-8, uploaded or pasted, or an Excel (`.xlsx`) or OpenDocument
workbook, of which one sheet is read. A file with a column of passwords, factors or tokens is refused.

### The steps

1. **Upload a file**: the kind, the file, the **Sheet** of a workbook (empty reads the first), the **Delimiter** of a CSV
   (comma, semicolon or tab) and the **Update mode**: create or update, create only, or update only. **Stage import** reads the file; nothing is changed yet. Uploading the same file
   again resumes its run unless you start a separate one.
2. **Map columns and values**: which source column fills each field, a default for missing cells, source values mapped to
   the values to import, and the date and number formats. By default an empty cell keeps the existing value; choose the
   optional fields an empty cell should clear.
3. **Validate**: checks every mapped row and shows what it would change. Validation changes nothing. Validate again after
   changing a mapping or option.
4. **Review and apply**: applies the rows that are ready, or only the row IDs you list, after a confirmation. Each row is
   checked again first, and each is saved on its own: a row that fails is named and the others are still saved.
5. **Rows and results**: each row's result, changes, warnings and error. **All results CSV** and **Error CSV** download
   them; fix the errors and apply again. Rows already applied are skipped on a retry.

Price changes are saved as dated prices, the way a price edit is. When an import has been applied, a notification
gives its result. The staged rows are removed after a time; the results are kept.

### Who may import

Each kind needs the access its records need: catalog editing for products, identifiers, categories and features, price
editing for selling prices, supplier price editing for supplier prices, and stock planning for reorder rules. The
records are saved for the organization chosen for the import.
