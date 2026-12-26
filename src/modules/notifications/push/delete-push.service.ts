import { Injectable } from '@nestjs/common';
import { PushRepository } from './push.repository';

@Injectable()
export class DeletePushService {
  constructor(private readonly repository: PushRepository) {}
  remove(userId: string, id: string) {
    return this.repository.remove(userId, id);
  }
}
