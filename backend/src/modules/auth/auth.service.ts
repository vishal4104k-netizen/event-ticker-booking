import { User, UserRole } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import { AuthRepository } from './auth.repository';
import { hashPassword, verifyPassword } from './password';
import { hashRefreshToken, signAccessToken, signRefreshToken, verifyRefreshToken } from './jwt';
import { LoginInput, RegisterInput } from './auth.validation';

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface AuthResult {
  user: SafeUserDto;
  accessToken: string;
  refreshToken: string;
}

function toSafeUserDto(user: User): SafeUserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

export class AuthService {
  constructor(private readonly authRepository: AuthRepository = new AuthRepository()) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const normalizedEmail = input.email.toLowerCase();
    const existing = await this.authRepository.findUserByEmail(normalizedEmail);

    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.authRepository.createUser({
      name: input.name,
      email: normalizedEmail,
      passwordHash,
      role: 'USER'
    });

    return this.buildAuthResult(user);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const normalizedEmail = input.email.toLowerCase();
    const user = await this.authRepository.findUserByEmail(normalizedEmail);

    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isValid = await verifyPassword(input.password, user.passwordHash);
    if (!isValid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    return this.buildAuthResult(user);
  }

  async refresh(rawRefreshToken: string): Promise<AuthResult> {
    let payload: { userId: string };
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch {
      throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHENTICATED');
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const stored = await this.authRepository.findRefreshTokenByHash(tokenHash);

    if (!stored || stored.revokedAt || stored.expiresAt <= new Date()) {
      throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHENTICATED');
    }

    const user = await this.authRepository.findUserById(payload.userId);
    if (!user) {
      throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHENTICATED');
    }

    await this.authRepository.revokeRefreshTokenByHash(tokenHash);
    return this.buildAuthResult(user);
  }

  async logout(rawRefreshToken: string): Promise<void> {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    await this.authRepository.revokeRefreshTokenByHash(tokenHash);
  }

  private async buildAuthResult(user: User): Promise<AuthResult> {
    const accessToken = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role
    });
    const refreshToken = signRefreshToken(user.id);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.authRepository.saveRefreshToken({
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt
    });

    return {
      user: toSafeUserDto(user),
      accessToken,
      refreshToken
    };
  }
}
