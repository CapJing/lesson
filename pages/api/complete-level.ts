import type { NextApiRequest, NextApiResponse } from 'next';
import { completeWebLevel } from '../../src/server/web-service';
import type {
  WebCompleteRequest,
  WebCompleteResponse,
} from '../../src/shared/web';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<WebCompleteResponse | { error: string }>,
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  try {
    const body = req.body as WebCompleteRequest;
    if (!body || typeof body.levelSlug !== 'string') {
      res.status(400).json({ error: '缺少 levelSlug' });
      return;
    }
    res.status(200).json(await completeWebLevel(body));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
}
