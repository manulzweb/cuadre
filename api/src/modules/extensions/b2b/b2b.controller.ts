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
  AddQuoteItemDto,
  ChangeQuoteStatusDto,
  CreateDeliveryNoteDto,
  CreateQuoteDto,
  CreditEligibilityDto,
  DeliverNoteDto,
  RequestQuoteConversionDto,
  UpsertCreditProfileDto,
} from './b2b.dto.js';
import { B2BService } from './b2b.service.js';

@Controller('extensions/b2b')
@UseGuards(FeatureFlagGuard)
@RequireFeature('quotes_and_credit')
export class B2BController {
  constructor(private readonly service: B2BService) {}

  @Post('quotes') createQuote(@Body() dto: CreateQuoteDto) {
    return this.service.createQuote(dto);
  }
  @Get('quotes/:id') getQuote(@Param('id') id: string) {
    return this.service.getQuote(id);
  }
  @Post('quotes/:id/items') addQuoteItem(
    @Param('id') id: string,
    @Body() dto: AddQuoteItemDto,
  ) {
    return this.service.addQuoteItem(id, dto);
  }
  @Patch('quotes/:id/status') changeQuoteStatus(
    @Param('id') id: string,
    @Body() dto: ChangeQuoteStatusDto,
  ) {
    return this.service.changeQuoteStatus(id, dto);
  }
  @Post('quotes/:id/conversion') requestConversion(
    @Param('id') id: string,
    @Body() dto: RequestQuoteConversionDto,
  ) {
    return this.service.requestConversion(id, dto);
  }

  @Post('delivery-notes')
  @RequireFeature('delivery_notes')
  createDeliveryNote(@Body() dto: CreateDeliveryNoteDto) {
    return this.service.createDeliveryNote(dto);
  }
  @Post('delivery-notes/:id/dispatch')
  @RequireFeature('delivery_notes')
  dispatchDeliveryNote(@Param('id') id: string) {
    return this.service.dispatchDeliveryNote(id);
  }
  @Post('delivery-notes/:id/deliver')
  @RequireFeature('delivery_notes')
  deliverDeliveryNote(@Param('id') id: string, @Body() dto: DeliverNoteDto) {
    return this.service.deliverDeliveryNote(id, dto);
  }

  @Patch('customers/:customerId/credit')
  @RequireFeature('customer_accounts')
  upsertCredit(
    @Param('customerId') customerId: string,
    @Body() dto: UpsertCreditProfileDto,
  ) {
    return this.service.upsertCredit(customerId, dto);
  }
  @Post('customers/:customerId/credit/eligibility')
  @RequireFeature('customer_accounts')
  creditEligibility(
    @Param('customerId') customerId: string,
    @Body() dto: CreditEligibilityDto,
  ) {
    return this.service.creditEligibility(customerId, dto);
  }
}
