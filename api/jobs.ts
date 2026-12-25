import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleJobsApiRequest } from '../server/jobsProxy.ts';

/**
 * Serverless API endpoint (/api/jobs) for Vercel / Node hosting.
 * Keeps GOOGLE_SHEET_ID and raw sheet data strictly server-side so
 * visitors never see Google Sheets URLs or IDs in browser network calls.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleJobsApiRequest(req, res, { isProd: true });
}
