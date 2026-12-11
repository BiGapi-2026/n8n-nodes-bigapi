# n8n-nodes-bigapi

This is an n8n community node for [BiGapi](https://bigapi.dev). It lets your workflows and AI agents run more than 65 file operations: merge, split, compress, protect, redact and compare PDFs, OCR scans, convert Word, Excel and PowerPoint to PDF, turn PDFs, Office files and web pages into clean Markdown, chunk text for RAG, read and validate e-invoices (XRechnung, ZUGFeRD), check print files (preflight), convert and resize images, create QR codes and charts, and sign AI images with C2PA.

**Pricing:** $0.01 per operation, flat. 100 free operations with every new key, and they never expire. No subscription, no signup. Failed calls cost nothing.

**Privacy:** files are processed in Germany and deleted right after delivery.

[Installation](#installation) · [Operations](#operations) · [Credentials](#credentials) · [Usage](#usage) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation and install `n8n-nodes-bigapi`.

## Operations

**File Operation**

- **Run:** run any BiGapi operation. Pick it from the list (loaded live from bigapi.dev, so new operations show up without updating this node), pass one or more binary fields and optional parameters. A file result comes back as binary data, a data result as JSON. Cost and remaining credit are added to the output.
- **Find:** describe a task in plain words, such as "remove customer names from a contract" or "convert png to webp", and get the matching operations with their parameters, one item per match, best first. Free, no key needed.
- **Get Many:** list all operations with price and parameters. Free, no key needed.

**Account**

- **Get Balance:** remaining credit, free operations left and monthly cap.

## Credentials

You need a BiGapi API key. Get one free at [bigapi.dev](https://bigapi.dev): it comes with 100 operations and needs no signup. In n8n, create a new **BiGapi API** credential and paste the key (it starts with `bigapi_`).

## Usage

1. Add a node that provides a file as binary data, for example **Read/Write Files from Disk**, **HTTP Request** or a Google Drive download. Its binary field is usually called `data`.
2. Add the **BiGapi** node, choose **File Operation → Run** and pick an operation, for example `pdf/compress`.
3. Leave **Input Binary Fields** at `data`. For operations with several files, such as `pdf/merge`, list the fields separated by commas: `data, data2`.
4. Add parameters if needed, for example name `level`, value `high`. Values that are valid JSON (numbers, `true`, objects) are sent as JSON. Not sure which parameters an operation takes? Use **Find** first.
5. The result file is in the binary field `data` (configurable in **Output Binary Field**).

Operations without a file input, such as `render` (HTML or Markdown to PDF) or `qr`, simply ignore **Input Binary Fields** when the item carries no file.

The node can also be used as a tool by n8n AI agents.

## Compatibility

Built with the official n8n node CLI (`@n8n/node-cli`). No runtime dependencies.

## Resources

- [BiGapi](https://bigapi.dev) and [operation guides](https://bigapi.dev/guides/)
- [API reference](https://api.bigapi.dev/docs)
- [MCP server for Claude, Cursor and other agents](https://github.com/BiGapi-2026/bigapi-mcp)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## Version history

See [CHANGELOG.md](CHANGELOG.md).
