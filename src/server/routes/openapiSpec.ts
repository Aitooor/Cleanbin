export const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'Cleanbin API',
    version: '2.7.0',
    description: 'REST API for creating, reading, managing, and sharing pastes on Cleanbin.',
    license: { name: 'MIT' },
  },
  servers: [{ url: '/' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', description: 'Personal API token (cb_...)' },
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'auth-token' },
    },
  },
  paths: {
    '/api/health': {
      get: { summary: 'Health & database connectivity check', responses: { '200': { description: 'OK' }, '503': { description: 'Degraded' } } },
    },
    '/api/openapi.json': {
      get: { summary: 'OpenAPI 3.1 specification', responses: { '200': { description: 'JSON spec' } } },
    },
    '/raw': {
      post: {
        summary: 'Upload raw text paste from CLI / curl',
        parameters: [
          { name: 'X-TTL', in: 'header', schema: { type: 'string', enum: ['1h', '24h', '7d', '30d', 'burn', 'permanent'] } },
          { name: 'X-Visibility', in: 'header', schema: { type: 'string', enum: ['public', 'private'] } },
          { name: 'X-Name', in: 'header', schema: { type: 'string' } },
          { name: 'X-Slug', in: 'header', schema: { type: 'string' } },
        ],
        requestBody: { required: true, content: { 'text/plain': { schema: { type: 'string' } } } },
        responses: { '201': { description: 'Created URL' }, '400': { description: 'Invalid input' }, '401': { description: 'Auth required' }, '409': { description: 'Slug taken' } },
      },
    },
    '/raw/{id}': {
      get: {
        summary: 'Fetch raw plain text of a paste',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Plain text' }, '400': { description: 'E2EE paste' }, '404': { description: 'Not found' } },
      },
    },
    '/api/paste': {
      post: {
        summary: 'Create paste via JSON',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: {
                  content: { type: 'string' },
                  name: { type: 'string' },
                  slug: { type: 'string' },
                  tags: { type: 'array', items: { type: 'string' }, maxItems: 5 },
                  ttl: { type: 'string', enum: ['1h', '24h', '7d', '30d', 'burn', 'permanent'] },
                  visibility: { type: 'string', enum: ['public', 'private'] },
                  permanent: { type: 'boolean' },
                  burnAfterRead: { type: 'boolean' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Created' }, '400': { description: 'Invalid input' }, '401': { description: 'Auth required' }, '409': { description: 'Slug taken' } },
      },
    },
    '/api/paste/{id}': {
      get: { summary: 'Get paste JSON metadata & content', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'OK' }, '404': { description: 'Not found' } } },
      patch: { summary: 'Update paste content or lifecycle state', security: [{ bearerAuth: [] }, { cookieAuth: [] }], responses: { '200': { description: 'Updated' }, '403': { description: 'Forbidden' }, '409': { description: 'Version conflict' } } },
      delete: { summary: 'Delete paste', security: [{ bearerAuth: [] }, { cookieAuth: [] }], responses: { '200': { description: 'Deleted' }, '403': { description: 'Forbidden' } } },
    },
    '/api/paste/{id}/revisions': {
      get: { summary: 'List up to 5 previous content revisions', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'OK' }, '404': { description: 'Not found' } } },
    },
    '/api/paste/{id}/revisions/{version}': {
      get: { summary: 'Get a specific revision snapshot', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'version', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: 'OK' }, '404': { description: 'Not found' } } },
    },
    '/api/pastes': {
      get: { summary: 'List & search accessible pastes', security: [{ bearerAuth: [] }, { cookieAuth: [] }], responses: { '200': { description: 'Paged list' } } },
      delete: { summary: 'Bulk delete pastes', security: [{ bearerAuth: [] }, { cookieAuth: [] }], responses: { '200': { description: 'Deleted count' } } },
    },
    '/api/tokens': {
      get: { summary: 'List personal API tokens & quota usage', security: [{ cookieAuth: [] }], responses: { '200': { description: 'OK' } } },
      post: { summary: 'Create personal API token', security: [{ cookieAuth: [] }], responses: { '201': { description: 'Created' }, '429': { description: 'Rate limited' } } },
    },
    '/api/auth': {
      get: { summary: 'Get current session state', responses: { '200': { description: 'OK' } } },
      post: { summary: 'Sign in with email and password', responses: { '200': { description: 'OK or 2FA challenge' }, '401': { description: 'Invalid credentials' } } },
    },
    '/api/settings': {
      get: { summary: 'Read public or admin instance settings', responses: { '200': { description: 'OK' } } },
      patch: { summary: 'Update instance settings (admin)', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Updated' }, '403': { description: 'Admin only' } } },
    },
  },
} as const;
