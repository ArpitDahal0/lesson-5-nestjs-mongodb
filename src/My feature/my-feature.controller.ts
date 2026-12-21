import { Controller, Get } from '@nestjs/common';

@Controller('my-feature')
export class MyFeatureController {
  @Get()
  getFeature(): { name: string } {
    return { name: 'My feature' };
  }
}