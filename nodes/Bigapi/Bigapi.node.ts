import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

const BASE_URL = 'https://api.bigapi.dev';

interface BigapiOp {
	op: string;
	path: string;
	input?: string;
	summary?: string;
	price_cents?: number;
	unit?: string;
	params?: Array<{ name: string; type?: string; required?: boolean }>;
}

// Operations that take several files in one field (e.g. merge) use "files[]".
function fileFieldFor(op: BigapiOp | undefined, path: string): string {
	const multi = op?.params?.find((p) => p.type === 'file[]');
	if (multi) return `${multi.name}[]`;
	const single = op?.params?.find((p) => p.type === 'file');
	if (single) return single.name;
	return path.endsWith('/pdf/merge') ? 'files[]' : 'file';
}

function multipartBody(
	files: Array<{ field: string; name: string; mime: string; data: Buffer }>,
	fields: IDataObject,
): { body: Buffer; contentType: string } {
	const boundary = `----bigapi${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
	const parts: Buffer[] = [];
	const esc = (s: string) => s.replace(/"/g, '%22').replace(/[\r\n]/g, ' ');
	for (const [key, value] of Object.entries(fields)) {
		if (value === undefined || value === null) continue;
		const text = typeof value === 'string' ? value : JSON.stringify(value);
		parts.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${esc(key)}"\r\n\r\n${text}\r\n`,
			),
		);
	}
	for (const f of files) {
		parts.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${esc(f.field)}"; filename="${esc(f.name)}"\r\nContent-Type: ${f.mime}\r\n\r\n`,
			),
		);
		parts.push(f.data, Buffer.from('\r\n'));
	}
	parts.push(Buffer.from(`--${boundary}--\r\n`));
	return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

const EXTENSIONS: Array<[string, string]> = [
	['spreadsheetml', 'xlsx'],
	['wordprocessingml', 'docx'],
	['presentationml', 'pptx'],
	['pdf', 'pdf'],
	['png', 'png'],
	['jpeg', 'jpg'],
	['webp', 'webp'],
	['avif', 'avif'],
	['svg', 'svg'],
	['zip', 'zip'],
	['markdown', 'md'],
	['csv', 'csv'],
	['xml', 'xml'],
	['html', 'html'],
	['text/plain', 'txt'],
];

export class Bigapi implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'BiGapi',
		name: 'bigapi',
		icon: { light: 'file:../../icons/bigapi.svg', dark: 'file:../../icons/bigapi.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["resource"] === "account" ? "Get balance" : $parameter["operation"]}}',
		description:
			'File operations for workflows and AI agents: PDF, OCR, Office, images, e-invoices, Markdown and C2PA. $0.01 per operation, 100 free.',
		defaults: { name: 'BiGapi' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'bigapiApi',
				required: true,
				displayOptions: { show: { operation: ['run', 'getBalance'] } },
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'File Operation', value: 'fileOperation' },
					{ name: 'Account', value: 'account' },
				],
				default: 'fileOperation',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['fileOperation'] } },
				options: [
					{
						name: 'Run',
						value: 'run',
						description: 'Run a file operation such as merge, compress, OCR or convert',
						action: 'Run a file operation',
					},
					{
						name: 'Find',
						value: 'find',
						description: 'Describe a task in plain words and get the matching operation (free, no key)',
						action: 'Find the right operation',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List many available operations with price and parameters (free, no key)',
						action: 'Get many operations',
					},
				],
				default: 'run',
			},
			{
				displayName: 'Operation Name or ID',
				name: 'opPath',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getOperations' },
				required: true,
				default: '',
				description:
					'The bigapi operation to run. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				displayOptions: { show: { resource: ['fileOperation'], operation: ['run'] } },
			},
			{
				displayName: 'Input Binary Fields',
				name: 'binaryFields',
				type: 'string',
				required: true,
				default: 'data',
				placeholder: 'data, data2',
				description:
					'Names of the binary fields to upload, separated by commas. For operations without a file, like render or QR code, the fields are skipped when the item carries no such file.',
				displayOptions: { show: { resource: ['fileOperation'], operation: ['run'] } },
			},
			{
				displayName: 'Parameters',
				name: 'parameters',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Parameter',
				default: {},
				description:
					'Parameters of the operation, e.g. level = high for compress. The Find operation lists the parameters of each operation. Values that are valid JSON (numbers, true/false, objects) are sent as JSON.',
				displayOptions: { show: { resource: ['fileOperation'], operation: ['run'] } },
				options: [
					{
						displayName: 'Parameter',
						name: 'parameter',
						values: [
							{
								displayName: 'Name',
								name: 'name',
								type: 'string',
								default: '',
								placeholder: 'level',
							},
							{
								displayName: 'Value',
								name: 'value',
								type: 'string',
								default: '',
								placeholder: 'high',
							},
						],
					},
				],
			},
			{
				displayName: 'Output Binary Field',
				name: 'outputField',
				type: 'string',
				required: true,
				default: 'data',
				description: 'Name of the binary field that receives a file result',
				displayOptions: { show: { resource: ['fileOperation'], operation: ['run'] } },
			},
			{
				displayName: 'Task',
				name: 'query',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. remove customer names from a contract',
				description: 'What you want to do with your file, in plain words (English or German)',
				displayOptions: { show: { resource: ['fileOperation'], operation: ['find'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['fileOperation'], operation: ['find', 'getAll'] } },
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['account'] } },
				options: [
					{
						name: 'Get Balance',
						value: 'getBalance',
						description: 'Remaining credit, free operations left and monthly cap',
						action: 'Get the account balance',
					},
				],
				default: 'getBalance',
			},
		],
	};

	methods = {
		loadOptions: {
			async getOperations(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const res = (await this.helpers.httpRequest({
					method: 'GET',
					url: `${BASE_URL}/v1/ops`,
					json: true,
				})) as { ops?: BigapiOp[] };
				return (res.ops ?? [])
					.map((o) => ({
						name: o.op,
						value: o.path,
						description: (o.summary ?? '').slice(0, 200),
					}))
					.sort((a, b) => a.name.localeCompare(b.name));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		let catalogue: BigapiOp[] | undefined;

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'account') {
					const res = (await this.helpers.httpRequestWithAuthentication.call(this, 'bigapiApi', {
						method: 'GET',
						url: `${BASE_URL}/v1/balance`,
						json: true,
					})) as IDataObject;
					returnData.push({ json: res, pairedItem: { item: i } });
					continue;
				}

				if (operation === 'find') {
					const query = this.getNodeParameter('query', i) as string;
					const limit = this.getNodeParameter('limit', i) as number;
					const res = (await this.helpers.httpRequest({
						method: 'GET',
						url: `${BASE_URL}/v1/discover`,
						qs: { q: query, limit },
						json: true,
					})) as IDataObject & { matches?: IDataObject[] };
					const matches = Array.isArray(res.matches) ? res.matches : [];
					if (!matches.length) {
						returnData.push({ json: { query, ...res }, pairedItem: { item: i } });
						continue;
					}
					matches.forEach((m, rank) => {
						returnData.push({ json: { query, rank: rank + 1, ...m }, pairedItem: { item: i } });
					});
					continue;
				}

				if (operation === 'getAll') {
					const limit = this.getNodeParameter('limit', i) as number;
					const res = (await this.helpers.httpRequest({
						method: 'GET',
						url: `${BASE_URL}/v1/ops`,
						json: true,
					})) as { ops?: IDataObject[] };
					for (const o of (res.ops ?? []).slice(0, limit)) {
						returnData.push({ json: o, pairedItem: { item: i } });
					}
					continue;
				}

				// operation === 'run'
				const path = this.getNodeParameter('opPath', i) as string;
				if (!path.startsWith('/v1/')) {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${path}`, { itemIndex: i });
				}
				const rawParams = this.getNodeParameter('parameters.parameter', i, []) as Array<{
					name: string;
					value: string;
				}>;
				const params: IDataObject = {};
				for (const { name, value } of rawParams) {
					if (!name) continue;
					try {
						params[name] = JSON.parse(value) as IDataObject;
					} catch {
						params[name] = value;
					}
				}
				const binaryFields = (this.getNodeParameter('binaryFields', i, '') as string)
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean);
				const outputField = this.getNodeParameter('outputField', i, 'data') as string;

				const request: IHttpRequestOptions = {
					method: 'POST',
					url: `${BASE_URL}${path}`,
					encoding: 'arraybuffer',
					returnFullResponse: true,
					ignoreHttpStatusErrors: true,
				};

				if (!catalogue) {
					const res = (await this.helpers.httpRequest({
						method: 'GET',
						url: `${BASE_URL}/v1/ops`,
						json: true,
					})) as { ops?: BigapiOp[] };
					catalogue = res.ops ?? [];
				}
				const opInfo = catalogue.find((o) => o.path === path);
				// Operations that take JSON (render, qr, chart ...) run without a file when the item has none.
				const takesJson = String(opInfo?.input ?? '').includes('json');
				const presentFields = binaryFields.filter((name) => items[i].binary?.[name] !== undefined);
				const uploadFields = takesJson ? presentFields : binaryFields;

				if (uploadFields.length) {
					const field = fileFieldFor(opInfo, path);
					const files = [];
					for (const name of uploadFields) {
						const meta = this.helpers.assertBinaryData(i, name);
						const data = await this.helpers.getBinaryDataBuffer(i, name);
						files.push({
							field,
							name: meta.fileName ?? name,
							mime: meta.mimeType ?? 'application/octet-stream',
							data,
						});
					}
					const mp = multipartBody(files, params);
					request.body = mp.body;
					request.headers = { 'Content-Type': mp.contentType };
				} else {
					request.body = JSON.stringify(params);
					request.headers = { 'Content-Type': 'application/json' };
				}

				const res = (await this.helpers.httpRequestWithAuthentication.call(
					this,
					'bigapiApi',
					request,
				)) as { body: ArrayBuffer | Buffer; headers: Record<string, string>; statusCode: number };

				const buffer = Buffer.from(res.body as ArrayBuffer);
				const contentType = String(res.headers['content-type'] ?? 'application/octet-stream');
				const billing: IDataObject = {
					cost_cents: res.headers['x-bigapi-cost'] !== undefined ? Number(res.headers['x-bigapi-cost']) : undefined,
					charged_from: res.headers['x-bigapi-charged-from'],
					balance_cents:
						res.headers['x-bigapi-balance'] !== undefined ? Number(res.headers['x-bigapi-balance']) : undefined,
					free_operations_remaining:
						res.headers['x-bigapi-free-ops'] !== undefined ? Number(res.headers['x-bigapi-free-ops']) : undefined,
				};

				if (res.statusCode >= 400) {
					let body: JsonObject = { error: `http_${res.statusCode}` };
					try {
						body = JSON.parse(buffer.toString('utf8')) as JsonObject;
					} catch {
						// keep the generic error
					}
					throw new NodeApiError(this.getNode(), body, {
						httpCode: String(res.statusCode),
						message: String(body.error ?? `HTTP ${res.statusCode}`),
						description: body.hint ? String(body.hint) : undefined,
						itemIndex: i,
					});
				}

				if (contentType.includes('application/json')) {
					const json = JSON.parse(buffer.toString('utf8')) as IDataObject;
					returnData.push({ json: { ...json, _bigapi: billing }, pairedItem: { item: i } });
					continue;
				}

				const disposition = String(res.headers['content-disposition'] ?? '');
				const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
				const ext = EXTENSIONS.find(([k]) => contentType.includes(k))?.[1] ?? 'bin';
				const fileName = match ? decodeURIComponent(match[1]) : `bigapi-result.${ext}`;
				const binary = await this.helpers.prepareBinaryData(buffer, fileName, contentType.split(';')[0]);
				returnData.push({
					json: { operation: path, fileName, mimeType: contentType.split(';')[0], ...billing },
					binary: { [outputField]: binary },
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
