# Vendored code

Files in this directory are copied unchanged from upstream releases. Do not
edit them; replace them with a newer release instead and update this file.

## cally.js

| | |
| --- | --- |
| Package | [`cally`](https://www.npmjs.com/package/cally) |
| Version | 0.8.0 |
| Source | <https://github.com/WickyNilliams/cally> |
| File | `dist/cally.js` from the npm tarball, byte-identical |
| SHA-256 | `dac89cb32147cdc2d381f845b847b28305a174ea3f1ece31616b0f6d4eddfc84` |
| Licence | MIT, Copyright 2024-present Nick Williams ([text](licenses/cally-LICENSE)) |

The build bundles [Atomico](https://github.com/atomicojs/atomico), which Cally
depends on (`atomico@^1.76.1` in cally 0.8.0's `package.json`). Atomico is MIT,
Copyright (c) 2021 Matias Alexander Trujillo Olivares
([text](licenses/atomico-LICENSE)).

To check the file against upstream:

```sh
npm pack cally@0.8.0 && tar xzf cally-0.8.0.tgz
shasum -a 256 package/dist/cally.js vendor/cally/cally.js
```

To upgrade, copy `package/dist/cally.js` from the new release over
`vendor/cally/cally.js`, then update the version, hash and licence text above.
