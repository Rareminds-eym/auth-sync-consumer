import { afterEach, describe, expect, it, vi } from 'vitest';
import { processSsoMessage } from '../src/handlers/event-processor';
import { sortMessagesByDependency } from '../src/handlers/message-router';

afterEach(() => vi.unstubAllGlobals());

const payload = { user_id: '00000000-0000-4000-8000-000000000001', email: 'teacher@example.test', school_id: '00000000-0000-4000-8000-000000000002' };

describe('teacher.created (bulk CSV teacher import)', () => {
  it.each([
    [200, 'ack'],
    [404, 'retry'],
    [400, 'ack'],
  ])('delivers to /sync/teacher and settles HTTP %s with %s', async (status, outcome) => {
    const request = vi.fn().mockResolvedValue(new Response('{}', { status }));
    vi.stubGlobal('fetch', request);
    const message = { body: { type: 'teacher.created', payload }, ack: vi.fn(), retry: vi.fn() };
    await processSsoMessage(message as never, 'https://application.example', 'synthetic-secret');
    expect(request).toHaveBeenCalledWith('https://application.example/sync/teacher', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ action: 'created', data: payload }),
      headers: expect.objectContaining({ Authorization: 'Bearer synthetic-secret' }),
    }));
    expect(message[outcome as 'ack' | 'retry']).toHaveBeenCalledTimes(1);
  });

  it('runs after users and organizations (dependent group)', async () => {
    const msg = (type: string) => ({ body: { type, payload: {} }, ack: vi.fn(), retry: vi.fn() });
    const [entities, dependents] = await sortMessagesByDependency([msg('teacher.created'), msg('user.created')] as never);
    expect(entities.map((m: { body: { type: string } }) => m.body.type)).toEqual(['user.created']);
    expect(dependents.map((m: { body: { type: string } }) => m.body.type)).toEqual(['teacher.created']);
  });
});
