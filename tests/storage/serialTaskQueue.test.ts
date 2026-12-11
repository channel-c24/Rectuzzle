import { createSerialTaskQueue } from '../../src/storage/serialTaskQueue';

describe('createSerialTaskQueue', () => {
  it('executes asynchronous tasks in submission order', async () => {
    const queue = createSerialTaskQueue();
    const events: string[] = [];

    const first = queue.run(async () => {
      events.push('first:start');
      await Promise.resolve();
      events.push('first:end');
      return 'first';
    });
    const second = queue.run(async () => {
      events.push('second:start');
      return 'second';
    });
    const third = queue.run(async () => {
      events.push('third:start');
      return 'third';
    });

    await expect(Promise.all([first, second, third])).resolves.toEqual([
      'first',
      'second',
      'third',
    ]);
    expect(events).toEqual([
      'first:start',
      'first:end',
      'second:start',
      'third:start',
    ]);
  });

  it('delivers each task result to its own caller', async () => {
    const queue = createSerialTaskQueue();

    const first = queue.run(async () => 1);
    const second = queue.run(async () => 2);
    const third = queue.run(async () => 3);

    await expect(first).resolves.toBe(1);
    await expect(second).resolves.toBe(2);
    await expect(third).resolves.toBe(3);
  });

  it('recovers after a task rejects', async () => {
    const queue = createSerialTaskQueue();

    const rejected = queue.run(async () => {
      throw new Error('first failed');
    });
    const afterRejection = queue.run(async () => 'still running');

    await expect(rejected).rejects.toThrow('first failed');
    await expect(afterRejection).resolves.toBe('still running');
  });

  it('runs a subsequent task only after the prior task rejects', async () => {
    const queue = createSerialTaskQueue();
    const events: string[] = [];

    const rejected = queue.run(async () => {
      events.push('first:start');
      await Promise.resolve();
      events.push('first:reject');
      throw new Error('first failed');
    });
    const second = queue.run(async () => {
      events.push('second:start');
      return 'second';
    });

    await expect(rejected).rejects.toThrow('first failed');
    await expect(second).resolves.toBe('second');
    expect(events).toEqual(['first:start', 'first:reject', 'second:start']);
  });
});
