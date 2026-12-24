import type { NextApiRequest, NextApiResponse } from 'next';
import { applyMenuAction } from '../../src/server/web-service';
import type { MenuAction } from '../../src/shared/ipc';
import type { WebBootstrap } from '../../src/shared/web';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<WebBootstrap | { error: string }>,
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  try {
    const action = req.body as MenuAction;
    res.status(200).json(await applyMenuAction(action));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  }
}
