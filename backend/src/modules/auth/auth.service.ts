import { User, UserRole } from '@prisma/client';
import { AppError } from '../../shared/errors/AppError';
import { AuthRepository } from './auth.repository';
import { hashPassword, verifyPassword } from './password';
import { signAccessToken } from './jwt';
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

  private buildAuthResult(user: User): AuthResult {
    const accessToken = signAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role
    });

    return {
      user: toSafeUserDto(user),
      accessToken
    };
  }
}
