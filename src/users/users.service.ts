import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { hash } from 'bcryptjs';
import { CreateUserDto } from './dto/create-user.dto.js';
import { User } from './entities/user.entity.js';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async register(createUserDto: CreateUserDto) {
    const email = createUserDto.email.trim().toLowerCase();

    try {
      if (await this.userModel.exists({ email })) {
        throw new ConflictException('This email is already registered.');
      }
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      this.throwDatabaseError(error);
    }

    const password = await hash(createUserDto.password, 12);

    try {
      const user = await this.userModel.create({
        name: createUserDto.name,
        email,
        password,
      });

      return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('This email is already registered.');
      }
      this.throwDatabaseError(error);
    }
  }

  private throwDatabaseError(error: unknown): never {
    this.logger.error(
      'User registration failed because of a database error.',
      error instanceof Error ? error.stack : undefined,
    );
    throw new InternalServerErrorException(
      'Unable to register the user right now.',
    );
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}
