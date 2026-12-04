import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { RequireFeature } from '../common/feature-flag.decorator.js';
import { FeatureFlagGuard } from '../common/feature-flag.guard.js';
import {
  AddRestaurantItemDto,
  CreateDiningTableDto,
  OpenRestaurantOrderDto,
  PlanBillSplitDto,
  SendKitchenCommandDto,
  UpdateKitchenCommandDto,
} from './gastronomy.dto.js';
import { GastronomyService } from './gastronomy.service.js';

@Controller('extensions/gastronomy')
@UseGuards(FeatureFlagGuard)
@RequireFeature('table_management')
export class GastronomyController {
  constructor(private readonly service: GastronomyService) {}

  @Get('tables') listTables() {
    return this.service.listTables();
  }
  @Post('tables') createTable(@Body() dto: CreateDiningTableDto) {
    return this.service.createTable(dto);
  }
  @Post('orders') openOrder(@Body() dto: OpenRestaurantOrderDto) {
    return this.service.openOrder(dto);
  }
  @Get('orders/:id') getOrder(@Param('id') id: string) {
    return this.service.getOrder(id);
  }

  @Post('orders/:id/items')
  @RequireFeature('product_modifiers')
  addItem(@Param('id') id: string, @Body() dto: AddRestaurantItemDto) {
    return this.service.addItem(id, dto);
  }

  @Post('orders/:id/kitchen-commands')
  @RequireFeature('kitchen_orders')
  sendKitchenCommand(
    @Param('id') id: string,
    @Body() dto: SendKitchenCommandDto,
  ) {
    return this.service.sendKitchenCommand(id, dto);
  }

  @Patch('kitchen-commands/:id')
  @RequireFeature('kitchen_orders')
  updateKitchenCommand(
    @Param('id') id: string,
    @Body() dto: UpdateKitchenCommandDto,
  ) {
    return this.service.updateKitchenCommand(id, dto);
  }

  @Post('orders/:id/splits')
  @RequireFeature('split_bill')
  planSplit(@Param('id') id: string, @Body() dto: PlanBillSplitDto) {
    return this.service.planSplit(id, dto);
  }
}
