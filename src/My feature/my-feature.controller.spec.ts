import { Test, TestingModule } from '@nestjs/testing';
import { MyFeatureController } from './my-feature.controller.js';

describe('MyFeatureController', () => {
  let controller: MyFeatureController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MyFeatureController],
    }).compile();

    controller = module.get<MyFeatureController>(MyFeatureController);
  });

  it('returns the feature name', () => {
    expect(controller.getFeature()).toEqual({ name: 'My feature' });
  });
});
