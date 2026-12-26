import { Injectable } from '@nestjs/common';
import { request } from 'node:https';
import { parse } from 'ipaddr.js';
import { PushSubscriptionEntity } from './push.entity';
import { allowedEndpoint, pushConfig } from './push.config';
import { lookup } from 'node:dns';

@Injectable()
export class PushProvider {
  async send(
    subscription: PushSubscriptionEntity,
    id: string,
    ttl: number,
  ): Promise<{ status: number; retryAfter?: number }> {
    const vapidDetails = pushConfig();
    const { endpoint, p256dh, auth } = subscription;
    if (!vapidDetails || !allowedEndpoint(endpoint)) return { status: 400 };
    const { generateRequestDetails } = await import('web-push');
    const details = generateRequestDetails(
      { endpoint, keys: { auth, p256dh } },
      JSON.stringify({ id, installation: subscription.id }),
      { TTL: ttl, vapidDetails, topic: id.replaceAll('-', '') },
    );
    // Resolve once at connection time. Never redirect or reuse an unchecked socket.
    return new Promise((resolve, reject) => {
      const req = request(
        endpoint,
        {
          method: 'POST',
          headers: details.headers,
          agent: false,
          family: 4,
          signal: AbortSignal.timeout(10000),
          lookup(host, _options, callback) {
            lookup(host, 4, (error, address) => {
              if (error || parse(address).range() !== 'unicast')
                return callback(
                  new Error('Destino de push indisponível'),
                  '',
                  4,
                );
              callback(null, address, 4);
            });
          },
        },
        (response) => {
          response.resume();
          const delay = response.headers['retry-after'];
          const retryAfter = delay
            ? /^\d+$/.test(delay)
              ? Number(delay) * 1000
              : Date.parse(delay) - Date.now()
            : 0;
          resolve({ status: response.statusCode ?? 503, retryAfter });
        },
      );
      req.on('error', reject);
      req.end(details.body);
    });
  }
}
