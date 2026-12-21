import { Controller, Get, Param } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
// http://localhost:3000/greet

  @Get('/greet')
  getGreet(){
    return "Hello 37c!";
  }
  // http://localhost:3000/greet/123
  @Get('/greet/:name')
  getGreetWithName(@Param('name') name: string){
    return "Hello " + name
  }
}
