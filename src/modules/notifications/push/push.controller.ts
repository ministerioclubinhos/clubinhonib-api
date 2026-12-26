import { UpdatePushService } from './update-push.service';
import { DeletePushService } from './delete-push.service';
import {
  Controller,
  UseGuards,
  Req,
  Get,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AuthRequest } from 'src/core/auth/auth.types';
import { JwtAuthGuard } from 'src/core/auth/guards/jwt-auth.guard';
import { GetPushService } from './get-push.service';
import { PushSubscriptionDto } from './push.dto';
@Controller('notifications/me/push')
@UseGuards(JwtAuthGuard)
export class PushController {
  constructor(
    private readonly push: GetPushService,
    private readonly update: UpdatePushService,
    private readonly revoke: DeletePushService,
  ) {}
  @Get('config') async config(@Req() req: AuthRequest) {
    return { publicKey: await this.push.key(req.user.userId) };
  }
  @Put() register(@Req() req: AuthRequest, @Body() input: PushSubscriptionDto) {
    return this.update.register(req.user.userId, input);
  }
  @Delete(':id') remove(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.revoke.remove(req.user.userId, id);
  }
}
