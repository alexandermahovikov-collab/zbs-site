# Design sync — canvas «zbskz2 ver0-1» → this site

Decision (Alexandr, 2026-12-11): the canvas «zbskz2 ver0-1» is the only design source for this site.
Design changes are made on the canvas; the site takes them only from there. Other canvases (P17 and the
rest) are never a source and are never edited by a sync.

## Baseline

| Field | Value |
|---|---|
| Canvas | «zbskz2 ver0-1», slug `8e7665af-bead-49e4-8af6-d746e726b0d4` |
| Synced canvas version | `1796973257-e71c` (2026-12-11; page files identical to `1796915691-0b9c`, the TZ-01 source) |

Page files of the baseline (sha256 of `project/<file>`):

| File | sha256 |
|---|---|
| Main.dc.html | 73a5d65911a0d318c65145b72ebabf1ed2257531947f1257a17e14a34f2b8f1e |
| about.dc.html | 57c0a14a1ad99582b503586bba9227a3b24d554b0c60927a2cb16de935afa5f8 |
| contacts.dc.html | 478aefc0f8333f38b5a44d4d7803ad9138da987c0cefbba8592026d378a65959 |
| partners.dc.html | 92df1d4bfbcf62549bfb7bb99bfccf211c9d158afcb4031fdf94ab4d7bdd586d |
| policy.dc.html | fed145e48c12f21dd5c1012c0cebd83b907533892a9d9b408cc088582126dc09 |
| s1-storage.dc.html | 1d5b55d2f2b47d69a7058aff364c05444de304e80c4b90885771509f1a586695 |
| s2-personal-data.dc.html | 605b46db85f8b14fc3f5a9d5a05ed69739a56f1d9ffcf0c058b05791f6da15b3 |
| s3-payment-security.dc.html | c8c29cbdeea3110224e60fc548c6eb572107aecd5565fce2bd97e841077da38a |
| s4-information.dc.html | 22cf75c8c20a5d22744cf57494abea2bc13bd57dce6a5fd8d3f2dd5b91ff0a53 |
| s5-servers.dc.html | 48ecf198e1116bf577ddd0042af8236e5833a50e0936f04747aec4db924aa381 |
| s6-telecom.dc.html | 9f2548673db7ba984b39c6b02a988c399fcbcda4042a9211418f1d7bb8a0a79a |
| s7-virtualization.dc.html | 1a6dedbae27cbc2600a6e6c1b1a7c80a1091a4d4bd017a4e47c52a6ee27b014f |
| s8-datacenter.dc.html | 8e73bd8ad125af4428d7b9186fef6022b06b8bbc5426f2da9666acfd4a46e0bc |
| s9-support.dc.html | 77e4afa300137573b00b5a6dd23d788d8418563b55e1826e2571b66fc5539a7f |

## Procedure (on Alexandr's «синхронизируй сайт»)

1. Read the canvas's live version and file hashes (`list_files`); compare with the baseline above. Unchanged
   files need nothing.
2. For each changed page: diff the new file against the baseline copy (markup, the CSS block, the DCLogic
   component, assets) and port only that difference into the site's code. Never re-run the one-shot
   converter over the whole canvas: it would wipe the production fixes (sticky pinset, Safari snap grid,
   SEO, assets pipeline).
3. Production fixes stay: where a canvas change touches code the site has deliberately changed, keep the
   site's mechanism and carry the design intent over.
4. Checks as for TZ-01: `test:scroll`, `test:behaviour`, `test:compare` against a fresh reference render of
   the new canvas version; a small PR, merged after green checks.
5. Update the baseline table in the same PR.
