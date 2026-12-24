import type { NextApiRequest, NextApiResponse } from 'next';
import { getWebBootstrap } from '../../src/server/web-service';
import type { WebBootstrap } from '../../src/shared/web';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<WebBootstrap | { error: string }>,
): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  try {
    res.status(200).json(await getWebBootstrap());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
}
