import { UpdatePushService } from './update-push.service';
import { allowedEndpoint, PUSH_TTL_MS } from './push.config';
import { PushWorker } from './push.worker';
import { PushDeliveryEntity } from './push.entity';
import { GetPushService } from './get-push.service';
import { PushRepository } from './push.repository';
import { PushProvider } from './push.provider';

describe('Web Push', () => {
  it.each([
    'https://localhost/test',
    'http://fcm.googleapis.com/test',
    'https://fcm.googleapis.com.evil.com/x',
    'https://127.0.0.1/push',
    'https://u@fcm.googleapis.com/a',
    'https://fcm.googleapis.com:8443/a',
    'invalid',
  ])('rejects %s', (url) => expect(allowedEndpoint(url)).toBe(false));
  it('allows provider URLs', () =>
    expect(allowedEndpoint('https://fcm.googleapis.com/fcm/send/token')).toBe(
      true,
    ));
  const setup = () => {
    const job = {
      id: 'job',
      attempts: 1,
      createdAt: new Date(),
    } as PushDeliveryEntity;
    const subscription = {
      userId: 'user',
      id: 'device',
      applicationKey: 'key',
      expiresAt: new Date(Date.now() + 86400000),
    };
    const notice = { id: 'notice', recipientId: 'user', readAt: null };
    const repository = {
      finish: jest.fn(),
      remove: jest.fn(),
      load: jest.fn().mockResolvedValue({ notice, subscription }),
    };
    const push = { key: jest.fn().mockResolvedValue('key') };
    const provider = { send: jest.fn().mockResolvedValue({ status: 201 }) };
    const worker = new PushWorker(
      repository as unknown as PushRepository,
      push as unknown as GetPushService,
      provider as PushProvider,
    );
    return { job, worker, repository, push, provider, notice };
  };
  it.each([
    [201, 'accepted'],
    [429, 'pending'],
    [503, 'pending'],
    [302, 'failed'],
    [403, 'failed'],
  ])('classifies %i', async (status, state) => {
    const { worker, job, provider, repository } = setup();
    provider.send.mockResolvedValue({ status });
    await worker.deliver(job);
    expect(repository.finish).toHaveBeenCalledWith(
      job,
      state,
      state === 'pending' ? 15000 : 0,
    );
  });
  it.each([404, 410])('revokes gone endpoint %i', async (status) => {
    const { worker, job, provider, repository } = setup();
    provider.send.mockResolvedValue({ status });
    await worker.deliver(job);
    expect(repository.remove).toHaveBeenCalledWith('user', 'device');
  });
  it('skips stale, foreign, disabled and removed notices', async () => {
    const { worker, job, provider, push, notice, repository } = setup();
    job.createdAt = new Date(Date.now() - PUSH_TTL_MS);
    await worker.deliver(job);
    job.createdAt = new Date();
    notice.recipientId = 'other';
    await worker.deliver(job);
    notice.recipientId = 'user';
    push.key.mockResolvedValue(null);
    await worker.deliver(job);
    repository.load.mockResolvedValue(null);
    await worker.deliver(job);
    expect(provider.send).not.toHaveBeenCalled();
  });
  it('bounds retries and respects retry-after', async () => {
    const { worker, job, provider, repository } = setup();
    provider.send.mockResolvedValue({ status: 429, retryAfter: 80000 });
    await worker.deliver(job);
    expect(repository.finish).toHaveBeenCalledWith(job, 'pending', 80000);
    job.attempts = 5;
    await worker.deliver(job);
    expect(repository.finish).toHaveBeenLastCalledWith(job, 'failed', 0);
  });
});

describe('Push registration', () => {
  const user = '7ba8a983-6913-4174-b3eb-47034be45fe0';
  const input = {
    owner: user,
    applicationKey: 'key',
    auth: 'secret',
    p256dh: 'public',
    endpoint: 'https://fcm.googleapis.com/device',
  };
  const register = jest.fn();
  const key = jest.fn();
  const service = new UpdatePushService(
    { register } as unknown as PushRepository,
    { key } as unknown as GetPushService,
  );
  beforeEach(() => {
    register.mockReset();
    key.mockReset().mockResolvedValue('key');
  });
  it('refuses cross-account, stale and disabled registration', async () => {
    await expect(service.register('another', input)).rejects.toThrow();
    await expect(
      service.register(user, { ...input, expirationTime: 1 }),
    ).rejects.toThrow();
    key.mockResolvedValue(null);
    await expect(service.register(user, input)).rejects.toThrow();
    expect(register).not.toHaveBeenCalled();
  });
  it('does not propagate driver errors containing sensitive subscription fields', async () => {
    register.mockRejectedValue(new Error(input.auth));
    await expect(service.register(user, input)).rejects.toThrow(
      'Não foi possível registrar o dispositivo.',
    );
  });
});
