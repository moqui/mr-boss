---
name: products-catalog-import
title: Importing catalog records
description: Use when the user imports products, prices, categories or reorder rules from a file in Products, or asks why import rows fail.
kind: procedure
aliases: [import products, import catalog, import prices, price list upload, bulk price change, load products from a file, catalog import errors, why did rows fail, map the columns, apply the import]
screens: [/qapps/Products/ProductImport, /qapps/Products/Home]
risk: confirm
---
Catalog records are loaded on Products' import wizard (Import catalog on Products' Home), as the signed-in user, in five steps:
upload, map, validate, review and apply, results. Each import is a run of the user's own that resumes where it was, and each
kind needs the access its records need (catalog editing, price editing, supplier price editing, stock planning). Validation
changes nothing; Apply saves. Never press Stage import, Apply or retry for the user, and never change a mapping or a value
they have not asked for.

## Steps
1. Open the wizard: `screen go=/qapps/Products/ProductImport`. A run left earlier resumes from this page.
2. Upload: the Import kind (Download sample CSV gives its columns), the file (the page names the formats, sizes and rows it
   takes), the Delimiter and the Update mode (create or update, create only, update only). A file with a column of
   passwords, factors or tokens is refused.
3. Map columns and values: which source column fills each field, defaults for missing cells, value mappings, date and number
   formats. By default an empty cell keeps the existing value; only the optional fields chosen for clearing are cleared.
   Check the mapping with the user before Validate.
4. Validate, and read what each row would change and the rows that need attention, each with its error. Say them grouped by
   cause in a few lines. Validate again after any change of a mapping or option.
5. Review and apply: the user applies the ready rows, or only the row ids they list, after a confirmation. Each row is
   checked again and saved on its own: a failing row is named and the others are saved.

## After
Rows and results gives each row's result; All results CSV and Error CSV download them, and a retry skips rows already
applied. Price changes are saved as dated prices, as a price edit is. A notification gives the import's result.
