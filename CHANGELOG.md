# Changelog

## 0.1.1

- Find returns one item per matching operation, best match first, so the next node can use the top result directly.
- Credential hint: BiGapi keys start with `bigapi_`.
- Smaller package: build info file no longer shipped.

## 0.1.0

- First release: File Operation (Run, Find, Get Many) and Account (Get Balance).
- Operation list loaded live from bigapi.dev, so new operations appear without an update.
- Binary input and output, several files per operation, cost and remaining credit in the output.
