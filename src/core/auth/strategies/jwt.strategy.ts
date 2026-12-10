import { Injectable, Logger } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { GetUsersService } from 'src/core/user/services/get-user.service';
import {
  AppForbiddenException,
  AppNotFoundException,
  AppUnauthorizedException,
  ErrorCode,
} from 'src/shared/exceptions';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  /** Ausente em tokens emitidos antes de o nome entrar no payload. */
  name?: string;
}

/** Usuário autenticado que os guards e controllers recebem em `request.user`. */
export interface JwtAuthenticatedUser {
  userId: string;
  email: string;
  role: string;
  name?: string;
}

/**
 * Valida o token e confere a conta no banco a cada requisição.
 *
 * O token de acesso vale dias: confiar só nas claims deixava uma conta
 * desativada (ou rebaixada) operando com o papel antigo até ele vencer.
 * Por isso `active` e `role` vêm sempre do banco: conta desativada recebe
 * `403 USER_INACTIVE` na hora, e conta removida, `401`.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    configService: ConfigService,
    private readonly users: GetUsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<JwtAuthenticatedUser> {
    const user = await this.users
      .findOne(payload.sub)
      .catch((error: unknown) => {
        if (error instanceof AppNotFoundException)
          throw new AppUnauthorizedException(
            ErrorCode.TOKEN_INVALID,
            'Sessão inválida. Entre novamente.',
          );
        throw error;
      });

    if (!user.active)
      throw new AppForbiddenException(
        ErrorCode.USER_INACTIVE,
        'Sua conta está desativada.',
      );

    if ((user.role as string) !== payload.role)
      this.logger.debug(
        `Papel do token difere do banco (userId: ${user.id}); vale o do banco`,
      );

    return {
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    };
  }
}
