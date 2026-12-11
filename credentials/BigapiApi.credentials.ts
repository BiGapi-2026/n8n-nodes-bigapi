import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class BigapiApi implements ICredentialType {
	name = 'bigapiApi';

	displayName = 'BiGapi API';

	icon: Icon = { light: 'file:../icons/bigapi.svg', dark: 'file:../icons/bigapi.dark.svg' };

	documentationUrl = 'https://bigapi.dev/guides/';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Your bigapi key (starts with bigapi_live_). Get one free with 100 operations at https://bigapi.dev, no signup.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.bigapi.dev',
			url: '/v1/balance',
			method: 'GET',
		},
	};
}
