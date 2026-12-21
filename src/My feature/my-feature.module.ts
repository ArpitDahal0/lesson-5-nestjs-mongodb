import { Module } from '@nestjs/common';
import { MyFeatureController } from './my-feature.controller.js';

@Module({
  controllers: [MyFeatureController],
  providers: [],
})
export class MyFeatureModule {}