import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { FeatureFlagGuard } from '../common/feature-flag.guard.js';
import { RequireFeature } from '../common/feature-flag.decorator.js';
import { NormalizeWeightDto, UpsertQuickAccessItemDto } from './retail.dto.js';
import { RetailService } from './retail.service.js';

@Controller('extensions/retail')
@UseGuards(FeatureFlagGuard)
export class RetailController {
  constructor(private readonly service: RetailService) {}

  @Get('quick-access')
  @RequireFeature('quick_access_grid')
  listQuickAccess() {
    return this.service.listQuickAccess();
  }

  @Post('quick-access')
  @RequireFeature('quick_access_grid')
  upsertQuickAccess(@Body() dto: UpsertQuickAccessItemDto) {
    return this.service.upsertQuickAccess(dto);
  }

  @Delete('quick-access/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature('quick_access_grid')
  removeQuickAccess(@Param('id') id: string) {
    return this.service.removeQuickAccess(id);
  }

  @Post('weight/normalize')
  @RequireFeature('bulk_weight_sales')
  normalizeWeight(@Body() dto: NormalizeWeightDto) {
    return this.service.normalizeWeight(dto);
  }
}
