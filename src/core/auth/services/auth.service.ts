import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';
import {
  Injectable,
  Logger,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { CreateUserService } from 'src/core/user/services/create-user.service';
import { UserEntity } from 'src/core/user/entities/user.entity';
import { OAuth2Client } from 'google-auth-library';
import { MyProfileResponseDto } from 'src/core/user/dto/my-profile-response.dto';
import { GetUsersService } from 'src/core/user/services/get-user.service';
import { UpdateUserService } from 'src/core/user/services/update-user.service';
import { AuthRepository } from '../auth.repository';
import { CompleteUserDto } from '../dto/complete-register.dto';
import { RegisterUserDto } from '../dto/register.dto';
import { LoginDto } from '../dto/login.dto';
import { UserRole, JwtPayload, RegistrationTokenPayload } from '../auth.types';
import {
  REGISTRATION_TOKEN_EXPIRES_IN,
  REGISTRATION_TOKEN_INVALID_MESSAGE,
  REGISTRATION_TOKEN_SECRET_SUFFIX,
} from '../constants';
import { EmailVerificationService } from './email-verification.service';
import { UpdateTeacherProfilesService } from 'src/modules/teacher-profiles/services/update-teacher-profiles.service';
import { NotificationService } from 'src/shared/providers/notification/notification.service';
import { RequestContextService } from 'src/core/request-context/request-context.service';
import { actorDisplayName } from 'src/core/request-context/utils';
import { normalizeRole } from '../role.utils';
import {
  AppUnauthorizedException,
  AppNotFoundException,
  AppConflictException,
  ErrorCode,
  logRequestFailure,
} from 'src/shared/exceptions';
import {
  AuthGoogleLoginResponseDto,
  AuthLoginResponseDto,
  AuthLogoutResponseDto,
  AuthRegisterResponseDto,
  AuthTokensResponseDto,
  AuthUserDto,
  LinkClubResponseDto,
} from '../dto/auth-response.dto';

@Injectable()
export class AuthService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient: OAuth2Client;

  constructor(
    private readonly authRepo: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly createUserService: CreateUserService,
    private readonly updateUserService: UpdateUserService,
    private readonly getUsersService: GetUsersService,
    private readonly emailVerificationService: EmailVerificationService,
    @Inject(forwardRef(() => UpdateTeacherProfilesService))
    private readonly updateTeacherProfilesService: UpdateTeacherProfilesService,
    private readonly notificationService: NotificationService,
    @Optional() private readonly requestContext?: RequestContextService,
  ) {
    this.googleClient = new OAuth2Client(
      configService.getOrThrow<string>('GOOGLE_CLIENT_ID'),
    );
  }

  /**
   * Informa ao contexto quem acabou de ser identificado.
   *
   * Login, cadastro e refresh são as únicas ações em que o ator só é conhecido
   * depois do boundary; sem isto a auditoria as gravaria como anônimas. Saem
   * daqui o UUID, o papel e o nome de exibição — nunca token ou e-mail.
   */
  private announceActor(user: UserEntity): void {
    this.requestContext?.assignActor({
      actorId: user.id,
      actorRole: normalizeRole(user.role) ?? null,
      actorName: actorDisplayName(user.name),
    });
  }

  private generateTokens(user: UserEntity) {
    this.announceActor(user);
    // O nome vai no token para a auditoria mostrar quem agiu sem consultar o banco.
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: actorDisplayName(user.name) ?? undefined,
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.getOrThrow<string>(
        'JWT_REFRESH_EXPIRES_IN',
      ),
    });

    return { accessToken, refreshToken };
  }

  private registrationTokenSecret(): string {
    return (
      this.configService.getOrThrow<string>('JWT_SECRET') +
      REGISTRATION_TOKEN_SECRET_SUFFIX
    );
  }

  /** Comprova que quem completa o cadastro passou pelo Google daquela conta. */
  private signRegistrationToken(userId: string): string {
    const payload: RegistrationTokenPayload = { sub: userId };

    return this.jwtService.sign(payload, {
      secret: this.registrationTokenSecret(),
      expiresIn: REGISTRATION_TOKEN_EXPIRES_IN,
    });
  }

  private assertRegistrationToken(token: string, userId: string): void {
    let subject: string | undefined;
    try {
      subject = this.jwtService.verify<RegistrationTokenPayload>(token, {
        secret: this.registrationTokenSecret(),
      }).sub;
    } catch {
      subject = undefined;
    }

    if (subject !== userId) {
      throw new AppUnauthorizedException(
        ErrorCode.TOKEN_INVALID,
        REGISTRATION_TOKEN_INVALID_MESSAGE,
      );
    }
  }

  async login({ email, password }: LoginDto): Promise<AuthLoginResponseDto> {
    const user = await this.authRepo.validateUser(email);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new AppUnauthorizedException(
        ErrorCode.INVALID_CREDENTIALS,
        'Credenciais inválidas',
      );
    }

    const emailVerification =
      await this.emailVerificationService.sendIfPending(user);

    if (!user.active) {
      return {
        message:
          'User is inactive. Please verify your email to activate your account.',
        user: this.buildUserResponse(user),
        emailVerification,
      };
    }

    const tokens = this.generateTokens(user);
    await this.updateRefreshToken(user.id, tokens.refreshToken);

    return {
      message: 'Login successful',
      user: this.buildUserResponse(user),
      ...tokens,
      emailVerification,
    };
  }

  async googleLogin(token: string): Promise<AuthGoogleLoginResponseDto> {
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: token,
        audience: this.configService.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      });

      const payload = ticket.getPayload();
      if (!payload?.email || !payload?.name) {
        throw new AppUnauthorizedException(
          ErrorCode.TOKEN_INVALID,
          'Token do Google inválido',
        );
      }

      const { email, name } = payload;
      let user = await this.getUsersService.findByEmail(email);

      if (!user) {
        user = await this.createUserService.create({
          email,
          name,
          password: '',
          phone: '',
          active: false,
          completed: false,
          commonUser: false,
          role: UserRole.COORDINATOR,
        });

        const emailVerification =
          await this.emailVerificationService.sendIfPending(user);

        await this.notificationService.notifyNewUserRegistration(
          user,
          'google',
        );

        return {
          email,
          name,
          completed: user.completed,
          commonUser: user.commonUser,
          newUser: true,
          registrationToken: this.signRegistrationToken(user.id),
          emailVerification,
        };
      }

      if (!user.completed) {
        const emailVerification =
          await this.emailVerificationService.sendIfPending(user);
        return {
          email,
          name,
          completed: false,
          commonUser: user.commonUser,
          newUser: true,
          registrationToken: this.signRegistrationToken(user.id),
          emailVerification,
        };
      }

      if (!user.active) {
        const emailVerification =
          await this.emailVerificationService.sendIfPending(user);
        return {
          message: 'User is inactive',
          active: false,
          completed: user.completed,
          commonUser: user.commonUser,
          newUser: false,
          emailVerification,
        };
      }

      const emailVerification =
        await this.emailVerificationService.sendIfPending(user);

      const tokens = this.generateTokens(user);
      await this.updateRefreshToken(user.id, tokens.refreshToken);

      return {
        message: 'Login successful',
        isNewUser: false,
        user: this.buildUserResponse(user),
        ...tokens,
        emailVerification,
      };
    } catch (error: unknown) {
      const err = error as Error;
      logRequestFailure(
        this.logger,
        error,
        `Error during Google login: ${err.message}`,
        err.stack,
      );

      if (
        err.message?.includes('Token used too late') ||
        err.message?.includes('expired')
      ) {
        throw new AppUnauthorizedException(
          ErrorCode.TOKEN_EXPIRED,
          'Token do Google expirado. Por favor, tente novamente.',
        );
      }

      if (err.message?.includes('Invalid token')) {
        throw new AppUnauthorizedException(
          ErrorCode.TOKEN_INVALID,
          'Token do Google inválido. Por favor, tente novamente.',
        );
      }

      throw new AppUnauthorizedException(
        ErrorCode.TOKEN_INVALID,
        'Falha na autenticação com Google. Por favor, tente novamente.',
      );
    }
  }

  async refreshToken(token: string): Promise<AuthTokensResponseDto> {
    if (!token) {
      throw new AppUnauthorizedException(
        ErrorCode.TOKEN_MISSING,
        'Refresh token é obrigatório',
      );
    }

    try {
      const payload = this.jwtService.verify<JwtPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });

      const user = await this.getUsersService.findOne(payload.sub);
      if (!user || user.refreshToken !== token) {
        throw new AppUnauthorizedException(
          ErrorCode.REFRESH_TOKEN_INVALID,
          'Refresh token inválido',
        );
      }

      const tokens = this.generateTokens(user);
      await this.updateRefreshToken(user.id, tokens.refreshToken);

      return tokens;
    } catch {
      throw new AppUnauthorizedException(
        ErrorCode.REFRESH_TOKEN_INVALID,
        'Refresh token inválido',
      );
    }
  }

  async logout(userId: string): Promise<AuthLogoutResponseDto> {
    await this.updateRefreshToken(userId, null);
    return { message: 'User logged out' };
  }

  /**
   * Perfil de quem está logado.
   *
   * Delega ao dono do contrato: `/auth/me` e `GET /profile` respondem a mesma
   * coisa, e antes cada um montava a sua versão — `/auth/me` esquecia
   * `active`, `completed`, `createdAt` e `updatedAt`.
   */
  async getMe(userId: string): Promise<MyProfileResponseDto> {
    return this.getUsersService.findOneForProfile(userId);
  }

  async completeRegister(
    data: CompleteUserDto,
  ): Promise<AuthRegisterResponseDto> {
    const user = await this.getUsersService.findByEmail(data.email);
    // Conta inexistente responde como comprovante inválido: a rota é pública e
    // não deve revelar quais e-mails têm cadastro.
    this.assertRegistrationToken(data.registrationToken, user?.id ?? '');
    if (!user) {
      throw new AppNotFoundException(
        ErrorCode.USER_NOT_FOUND,
        'Usuário não encontrado',
      );
    }

    if (user.completed) {
      throw new AppConflictException(
        ErrorCode.USER_ALREADY_EXISTS,
        'Usuário já completou o cadastro',
      );
    }

    this.announceActor(user);
    await this.updateUserService.update(user.id, {
      name: data.name,
      phone: data.phone,
      password: data.password,
      completed: true,
      role: data.role,
    });

    if (!user.active)
      await this.inbox?.publish({
        type: Notice.USER_REGISTRATION_PENDING,
        key: user.id,
        actorId: null,
      });
    const emailVerification =
      await this.emailVerificationService.sendIfPending(user);

    return {
      message: 'Registration completed successfully',
      emailVerification,
    };
  }

  async register(data: RegisterUserDto): Promise<AuthRegisterResponseDto> {
    const existingUser = await this.getUsersService.findByEmail(data.email);
    if (existingUser) {
      throw new AppConflictException(
        ErrorCode.EMAIL_ALREADY_IN_USE,
        'Este email já está em uso',
      );
    }

    const user = await this.createUserService.create({
      email: data.email,
      name: data.name,
      password: data.password,
      phone: data.phone,
      active: false,
      completed: true,
      commonUser: true,
      role: data.role,
    });

    this.announceActor(user);
    const emailVerification =
      await this.emailVerificationService.sendIfPending(user);

    await this.inbox?.publish({
      type: Notice.USER_REGISTRATION_PENDING,
      key: user.id,
      actorId: null,
    });
    await this.notificationService.notifyNewUserRegistration(user, 'normal');

    return {
      message: 'Registration successful',
      user: this.buildUserResponse(user),
      emailVerification,
    };
  }

  private buildUserResponse(user: UserEntity): AuthUserDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      active: user.active,
      completed: user.completed,
      commonUser: user.commonUser,
      phone: user.phone,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      role: user.role,
    };
  }

  async updateRefreshToken(
    userId: string,
    token: string | null,
  ): Promise<void> {
    await this.updateUserService.updateRefreshToken(userId, token);
  }

  async linkTeacherToClub(
    userId: string,
    clubNumber: number,
  ): Promise<LinkClubResponseDto> {
    const profile = await this.updateTeacherProfilesService.linkOwnClubByNumber(
      userId,
      clubNumber,
    );
    return {
      message: `Professor vinculado ao clubinho #${profile.club?.number ?? clubNumber} com sucesso.`,
    };
  }
}
