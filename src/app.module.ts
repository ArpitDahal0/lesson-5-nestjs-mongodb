import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { MongooseError } from 'mongoose';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { MyFeatureModule } from './My feature/my-feature.module.js';
import { UsersModule } from './users/users.module.js';
import { MongooseModule } from '@nestjs/mongoose';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

const mongoLogger = new Logger('MongoDB');

@Module({
  imports: [
    MyFeatureModule,
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const uri = configService.getOrThrow<string>('MONGODB_URI');

        if (!uri.startsWith('mongodb+srv://')) {
          throw new Error(
            'MONGODB_URI must use the mongodb+srv:// protocol for MongoDB Atlas.',
          );
        }

        if (uri.includes('YOUR_MONGODB_ATLAS_PASSWORD')) {
          throw new Error(
            'Replace YOUR_MONGODB_ATLAS_PASSWORD in the project .env file before starting the application.',
          );
        }

        return {
          uri,
          serverSelectionTimeoutMS: 5000,
          connectionErrorFactory: () =>
            new MongooseError(
              'Unable to connect to MongoDB Atlas. Check MONGODB_URI, Atlas network access, and database credentials.',
            ),
          onConnectionCreate: (connection) => {
            connection.on('connected', () =>
              mongoLogger.log('Connected to MongoDB Atlas.'),
            );
            connection.on('error', () =>
              mongoLogger.error(
                'MongoDB Atlas connection error. Check Atlas network access and MONGODB_URI configuration.',
              ),
            );
          },
        };
      },
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend-37c',
    }),
    UsersModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
