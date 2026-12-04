import {
  Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get,
  Injectable, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CreateSaasDiscountDto, DisableSaasDiscountDto } from './discount.dto.js';
import { DiscountService } from './discount.service.js';

@Injectable()
export class DiscountAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<{ user?: { channel: string; roles: string[] } }>();
    if (user?.channel !== 'platform' || !user.roles?.includes('SUPERADMIN')) {
      throw new ForbiddenException({ code: 'FORBIDDEN_ROLE', message: 'Se requiere acceso de administrador de plataforma' });
    }
    return true;
  }
}

@Roles('SUPERADMIN')
@UseGuards(DiscountAdminGuard)
@Controller('platform/discounts')
export class DiscountController {
  constructor(private readonly discounts: DiscountService) {}

  @Post()
  create(@Body() input: CreateSaasDiscountDto, @CurrentUser('id') actorId: string) {
    return this.discounts.create(input, actorId);
  }

  @Get()
  list(@Query('beforeId', new ParseUUIDPipe({ optional: true })) beforeId?: string) {
    return this.discounts.list(beforeId);
  }

  @Patch(':id/disable')
  disable(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: DisableSaasDiscountDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.discounts.disable(id, input.reason, actorId);
  }

  @Get(':id/redemptions')
  redemptions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('beforeId', new ParseUUIDPipe({ optional: true })) beforeId?: string,
  ) {
    return this.discounts.redemptions(id, beforeId);
  }
}
