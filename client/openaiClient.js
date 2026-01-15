const { AzureOpenAI } = require('openai');
const logger = require('../utils/logger');

const client = new AzureOpenAI({
    apiKey: process.env.AZURE_OPENAI_API_KEY,
    azureEndpoint: process.env.AZURE_OPENAI_ENDPOINT,
    apiVersion: process.env.AZURE_OPENAI_API_VERSION,
    deployment: 'gpt-4o-mini',
    fetch: async (url, init) => {
      const gatewayEndpoint = process.env.AZURE_GATEWAY_ENDPOINT;
      if (!gatewayEndpoint) return fetch(url, init);

      const originUrl = new URL(url);
      const gatewayUrl = `${gatewayEndpoint}${originUrl.pathname}${originUrl.search}`;

      return fetch(gatewayUrl, {
        ...init,
        headers: {
          ...init?.headers,
          'Content-type': 'application/json',
          'purl': url,
          'appname': process.env.AZURE_APP_NAME,
          'api-key': process.env.AZURE_OPENAI_API_KEY,
        }
      })
    }

});

module.exports = client;