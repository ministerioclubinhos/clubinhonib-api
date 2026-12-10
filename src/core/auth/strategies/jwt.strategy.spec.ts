import { ConfigService } from '@nestjs/config';
import { GetUsersService } from 'src/core/user/services/get-user.service';
import {
  AppForbiddenException,
  AppNotFoundException,
  AppUnauthorizedException,
  ErrorCode,
} from 'src/shared/exceptions';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const users = { findOne: jest.fn() };
  const config = {
    getOrThrow: () => 'segredo-de-teste',
  } as unknown as ConfigService;
  const strategy = new JwtStrategy(config, users as unknown as GetUsersService);
  const payload = { sub: 'u1', email: 'a@b.c', role: 'admin', name: 'Ana' };

  beforeEach(() => jest.resetAllMocks());

  it('usa o papel atual do banco, não o do token', async () => {
    users.findOne.mockResolvedValue({
      id: 'u1',
      email: 'a@b.c',
      role: 'teacher',
      name: 'Ana',
      active: true,
    });
    await expect(strategy.validate(payload)).resolves.toEqual({
      userId: 'u1',
      email: 'a@b.c',
      role: 'teacher',
      name: 'Ana',
    });
  });

  it('conta desativada com token ainda válido recebe USER_INACTIVE', async () => {
    users.findOne.mockResolvedValue({ id: 'u1', role: 'admin', active: false });
    const error = await strategy.validate(payload).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppForbiddenException);
    expect((error as AppForbiddenException).code).toBe(ErrorCode.USER_INACTIVE);
  });

  it('conta removida invalida a sessão', async () => {
    users.findOne.mockRejectedValue(
      new AppNotFoundException(ErrorCode.USER_NOT_FOUND, 'x'),
    );
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      AppUnauthorizedException,
    );
  });
});
