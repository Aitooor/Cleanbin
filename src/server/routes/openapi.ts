import { Hono } from 'hono';
import { OPENAPI_SPEC } from './openapiSpec.js';

export const openapiRoutes = new Hono();

openapiRoutes.get('/api/openapi.json', (c) => {
  return c.json(OPENAPI_SPEC);
});
