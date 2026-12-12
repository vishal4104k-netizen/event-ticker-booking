import { User, UserRole } from '@prisma/client';
import { prisma } from '../../config/database';

export interface CreateUserParams {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export class AuthRepository {
  async findUserByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { email }
    });
  }

  async createUser(params: CreateUserParams): Promise<User> {
    return prisma.user.create({
      data: {
        name: params.name,
        email: params.email,
        passwordHash: params.passwordHash,
        role: params.role
      }
    });
  }
}
