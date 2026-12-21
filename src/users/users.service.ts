import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { hash } from 'bcryptjs';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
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
      this.throwDatabaseError('User registration failed.', error);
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
      this.throwDatabaseError('User registration failed.', error);
    }
  }

  async findAll() {
    try {
      const users = await this.userModel.find().exec();
      return users.map((user) => this.toResponse(user));
    } catch (error) {
      this.throwDatabaseError('Unable to retrieve users.', error);
    }
  }

  async findOne(id: string) {
    this.validateId(id);

    try {
      const user = await this.userModel.findById(id).exec();
      if (!user) {
        throw new NotFoundException('User not found.');
      }
      return this.toResponse(user);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.throwDatabaseError('Unable to retrieve the user.', error);
    }
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    this.validateId(id);
    if (Object.keys(updateUserDto).length === 0) {
      throw new BadRequestException('At least one field must be provided.');
    }

    const update: Partial<CreateUserDto> = {};
    if (updateUserDto.name !== undefined) {
      update.name = updateUserDto.name;
    }
    if (updateUserDto.email !== undefined) {
      update.email = updateUserDto.email;
    }
    if (updateUserDto.password !== undefined) {
      update.password = updateUserDto.password;
    }
    if (update.password) {
      update.password = await hash(update.password, 12);
    }

    try {
      const user = await this.userModel
        .findByIdAndUpdate(id, update, { new: true, runValidators: true })
        .exec();
      if (!user) {
        throw new NotFoundException('User not found.');
      }
      return this.toResponse(user);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (isDuplicateKeyError(error)) {
        throw new ConflictException('This email is already registered.');
      }
      this.throwDatabaseError('Unable to update the user.', error);
    }
  }

  async remove(id: string) {
    this.validateId(id);

    try {
      const user = await this.userModel.findByIdAndDelete(id).exec();
      if (!user) {
        throw new NotFoundException('User not found.');
      }
      return { id: user._id.toString(), deleted: true };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.throwDatabaseError('Unable to delete the user.', error);
    }
  }

  private validateId(id: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid user id.');
    }
  }

  private toResponse(user: {
    _id: Types.ObjectId;
    name: string;
    email: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private throwDatabaseError(message: string, error: unknown): never {
    this.logger.error(
      message,
      error instanceof Error ? error.stack : undefined,
    );
    throw new InternalServerErrorException(
      'A database error prevented the request from completing.',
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
