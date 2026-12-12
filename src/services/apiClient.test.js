import { apiClient } from './apiClient';

const originalFetch = global.fetch;

describe('apiClient request timeout', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    global.fetch = originalFetch;
  });

  it('aborts a request at its configured timeout and reports a timeout error', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    global.fetch = jest.fn(
      (_, config) =>
        new Promise((resolve, reject) => {
          config.signal.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        })
    );

    const request = apiClient('/slow', { timeout: 25 });
    const result = expect(request).rejects.toMatchObject({
      name: 'TimeoutError',
      message: 'Request timed out after 25ms.',
    });

    jest.advanceTimersByTime(25);
    await result;

    expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true);
  });
});
