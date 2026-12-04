import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { CatalogService } from './catalog.service.js';
import {
  CreateCategoryDto,
  CreateProductDto,
  CreateTaxDto,
  CreateUnitDto,
  ImportCatalogDto,
  ProductQueryDto,
  UpdateProductDto,
} from './dto/catalog.dto.js';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories') listCategories() { return this.catalog.listCategories(); }
  @Post('categories') @Roles('OWNER', 'ADMIN', 'SUPERVISOR') createCategory(@Body() dto: CreateCategoryDto) { return this.catalog.createCategory(dto); }
  @Get('taxes') listTaxes() { return this.catalog.listTaxes(); }
  @Post('taxes') @Roles('OWNER', 'ADMIN') createTax(@Body() dto: CreateTaxDto) { return this.catalog.createTax(dto); }
  @Get('units') listUnits() { return this.catalog.listUnits(); }
  @Post('units') @Roles('OWNER', 'ADMIN') createUnit(@Body() dto: CreateUnitDto) { return this.catalog.createUnit(dto); }

  @Get('products') async listProducts(@Query() query: ProductQueryDto, @CurrentUser() user: AuthenticatedUser) {
    const page = await this.catalog.listProducts(query);
    return mayViewCost(user) ? page : { ...page, items: page.items.map(withoutCost) };
  }
  @Get('products/:id') async getProduct(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    const product = await this.catalog.getProduct(id);
    return mayViewCost(user) ? product : withoutCost(product);
  }
  @Post('products') @Roles('OWNER', 'ADMIN', 'SUPERVISOR') async createProduct(@Body() dto: CreateProductDto, @CurrentUser() user: AuthenticatedUser) {
    const product = await this.catalog.createProduct(dto);
    return mayViewCost(user) ? product : withoutCost(product);
  }
  @Patch('products/:id') @Roles('OWNER', 'ADMIN', 'SUPERVISOR') async updateProduct(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto, @CurrentUser() user: AuthenticatedUser) {
    const product = await this.catalog.updateProduct(id, dto);
    return mayViewCost(user) ? product : withoutCost(product);
  }
  @Delete('products/:id') @Roles('OWNER', 'ADMIN') @HttpCode(HttpStatus.NO_CONTENT)
  archiveProduct(@Param('id', ParseUUIDPipe) id: string) { return this.catalog.archiveProduct(id); }

  @Post('products/import/csv') @Roles('OWNER', 'ADMIN') importCsv(@Body() dto: ImportCatalogDto) { return this.catalog.importCsv(dto); }
  @Get('products/export/csv') @Roles('OWNER', 'ADMIN') @Header('Content-Type', 'text/csv; charset=utf-8')
  exportCsv() { return this.catalog.exportCsv(); }
}

function mayViewCost(user: AuthenticatedUser): boolean {
  return user?.roles?.includes('OWNER') || user?.roles?.includes('ADMIN') || false;
}

function withoutCost<T extends { averageCost: string }>(product: T): Omit<T, 'averageCost'> {
  const { averageCost: _averageCost, ...safe } = product;
  return safe;
}
