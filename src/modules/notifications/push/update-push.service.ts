import { Injectable } from '@nestjs/common';
import {
  AppInternalException,
  AppValidationException,
  ErrorCode,
} from 'src/shared/exceptions';
import { GetPushService } from './get-push.service';
import { PushRepository } from './push.repository';
import { allowedEndpoint } from './push.config';
import { PushSubscriptionDto } from './push.dto';

@Injectable()
export class UpdatePushService {
  constructor(
    private readonly repository: PushRepository,
    private readonly access: GetPushService,
  ) {}
  async register(userId: string, input: PushSubscriptionDto) {
    if (
      input.owner === userId &&
      allowedEndpoint(input.endpoint) &&
      (!input.expirationTime || input.expirationTime > Date.now()) &&
      input.applicationKey === (await this.access.key(userId))
    ) {
      // Never propagate a driver error containing subscription parameters.
      const result = await this.repository.register(userId, input).catch(() => {
        throw new AppInternalException(
          ErrorCode.INTERNAL_ERROR,
          'Não foi possível registrar o dispositivo.',
        );
      });
      if (result) return result;
    }
    throw new AppValidationException(
      ErrorCode.INVALID_INPUT,
      'Inscrição de notificações inválida ou indisponível.',
    );
  }
}
