import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Inject } from '@nestjs/common';
import { TENANT_ENTITY_MANAGER, type TenantEntityManagerProvider } from '../../common/database/tenant-manager.js';
import {
  Category,
  Product,
  ProductBundleComponent,
  ProductPresentation,
  ProductType,
  Tax,
  UnitOfMeasure,
  VolumePrice,
} from './entities/catalog.entities.js';
import type {
  CreateCategoryDto,
  CreateTaxDto,
  CreateUnitDto,
  ImportCatalogDto,
  ProductQueryDto,
  UpdateProductDto,
} from './dto/catalog.dto.js';
import { CreateProductDto } from './dto/catalog.dto.js';

@Injectable()
export class CatalogService {
  constructor(@Inject(TENANT_ENTITY_MANAGER) private readonly tenantManager: TenantEntityManagerProvider) {}

  private manager(): EntityManager {
    const manager = this.tenantManager.getManager();
    if (!manager.queryRunner?.isTransactionActive) {
      throw new ServiceUnavailableException({
        code: 'TENANT_TRANSACTION_REQUIRED',
        message: 'La operación requiere la transacción aislada del tenant',
      });
    }
    return manager;
  }

  listCategories(): Promise<Category[]> {
    return this.manager().find(Category, { order: { name: 'ASC' } });
  }

  async createCategory(dto: CreateCategoryDto): Promise<Category> {
    const manager = this.manager();
    const name = dto.name.trim();
    const exists = await manager.findOne(Category, { where: { name } });
    if (exists) throw new ConflictException({ code: 'CATEGORY_NAME_EXISTS', message: 'La categoría ya existe' });
    return manager.save(Category, manager.create(Category, { name, description: dto.description?.trim() ?? null }));
  }

  listTaxes(): Promise<Tax[]> {
    return this.manager().find(Tax, { where: { isActive: true }, order: { name: 'ASC' } });
  }

  async createTax(dto: CreateTaxDto): Promise<Tax> {
    const manager = this.manager();
    const rate = Number(dto.rate);
    if (rate > 100) throw new BadRequestException({ code: 'TAX_RATE_INVALID', message: 'La tarifa no puede superar 100' });
    return manager.save(Tax, manager.create(Tax, {
      code: dto.code.trim().toUpperCase(), name: dto.name.trim(), rate: dto.rate,
      isIncluded: dto.isIncluded ?? true,
    }));
  }

  listUnits(): Promise<UnitOfMeasure[]> {
    return this.manager().find(UnitOfMeasure, { where: { isActive: true }, order: { name: 'ASC' } });
  }

  createUnit(dto: CreateUnitDto): Promise<UnitOfMeasure> {
    const manager = this.manager();
    const unit = manager.create(UnitOfMeasure, {
      code: dto.code.trim().toUpperCase(),
      name: dto.name.trim(),
      allowsDecimals: dto.allowsDecimals ?? false,
      decimalPlaces: dto.allowsDecimals ? (dto.decimalPlaces ?? 3) : 0,
    });
    return manager.save(UnitOfMeasure, unit);
  }

  async listProducts(query: ProductQueryDto) {
    const manager = this.manager();
    const builder = manager.createQueryBuilder(Product, 'product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.tax', 'tax')
      .leftJoinAndSelect('product.unit', 'unit')
      .where('product.deleted_at IS NULL');
    if (query.search) {
      builder.andWhere('(product.name ILIKE :term OR product.sku ILIKE :term OR product.barcode ILIKE :term)', {
        term: `%${query.search.replaceAll('%', '\\%').replaceAll('_', '\\_')}%`,
      });
    }
    if (query.categoryId) builder.andWhere('product.category_id = :categoryId', { categoryId: query.categoryId });
    if (query.lowStock) builder.andWhere('product.tracks_inventory = true AND product.stock_quantity <= product.minimum_stock');
    const [items, total] = await builder.orderBy('product.name', 'ASC')
      .skip((query.page - 1) * query.limit).take(query.limit).getManyAndCount();
    return { items, total, page: query.page, limit: query.limit };
  }

  async getProduct(id: string): Promise<Product> {
    const product = await this.manager().findOne(Product, {
      where: { id },
      relations: { category: true, tax: true, unit: true, presentations: true },
    });
    if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Producto no encontrado' });
    return product;
  }

  async createProduct(dto: CreateProductDto): Promise<Product> {
    const manager = this.manager();
    await this.assertProductReferences(manager, dto);
    const existing = await manager.findOne(Product, { where: [{ sku: dto.sku.trim() }, ...(dto.barcode ? [{ barcode: dto.barcode.trim() }] : [])] });
    if (existing) throw new ConflictException({ code: 'PRODUCT_IDENTIFIER_EXISTS', message: 'El SKU o código de barras ya existe' });

    const product = await manager.save(Product, manager.create(Product, {
      name: dto.name.trim(), sku: dto.sku.trim(), barcode: dto.barcode?.trim() ?? null,
      type: dto.type ?? ProductType.SIMPLE, categoryId: dto.categoryId ?? null, taxId: dto.taxId ?? null,
      unitId: dto.unitId, salePrice: dto.salePrice, minimumStock: dto.minimumStock ?? '0',
      tracksInventory: dto.tracksInventory ?? true,
    }));

    if (dto.presentations?.length) {
      await manager.save(ProductPresentation, dto.presentations.map((item) => manager.create(ProductPresentation, {
        productId: product.id, name: item.name.trim(), barcode: item.barcode?.trim() ?? null,
        conversionFactor: item.conversionFactor, salePrice: item.salePrice ?? null,
      })));
    }
    if (dto.components?.length) {
      if (product.type !== ProductType.BUNDLE) throw new BadRequestException({ code: 'PRODUCT_NOT_BUNDLE', message: 'Solo un combo puede tener componentes' });
      if (new Set(dto.components.map((item) => item.componentId)).size !== dto.components.length) {
        throw new BadRequestException({ code: 'BUNDLE_COMPONENT_DUPLICATED', message: 'Un componente no puede repetirse' });
      }
      const componentCount = await manager.createQueryBuilder(Product, 'p').where('p.id IN (:...ids)', { ids: dto.components.map((x) => x.componentId) }).getCount();
      if (componentCount !== dto.components.length) throw new BadRequestException({ code: 'BUNDLE_COMPONENT_NOT_FOUND', message: 'Uno o más componentes no existen' });
      await manager.save(ProductBundleComponent, dto.components.map((item) => manager.create(ProductBundleComponent, {
        bundleId: product.id, componentId: item.componentId, quantity: item.quantity,
      })));
    }
    if (dto.volumePrices?.length) {
      const thresholds = dto.volumePrices.map((item) => item.minimumQuantity);
      if (new Set(thresholds).size !== thresholds.length) throw new BadRequestException({ code: 'VOLUME_THRESHOLD_DUPLICATED', message: 'Los mínimos por volumen deben ser únicos' });
      await manager.save(VolumePrice, dto.volumePrices.map((item) => manager.create(VolumePrice, {
        productId: product.id, minimumQuantity: item.minimumQuantity, unitPrice: item.unitPrice,
      })));
    }
    return this.getProduct(product.id);
  }

  async updateProduct(id: string, dto: UpdateProductDto): Promise<Product> {
    const manager = this.manager();
    const product = await manager.findOne(Product, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Producto no encontrado' });
    Object.assign(product, dto);
    if (typeof dto.name === 'string') product.name = dto.name.trim();
    if (typeof dto.barcode === 'string') product.barcode = dto.barcode.trim();
    await manager.save(Product, product);
    return this.getProduct(id);
  }

  async archiveProduct(id: string): Promise<void> {
    const result = await this.manager().softDelete(Product, { id });
    if (!result.affected) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Producto no encontrado' });
  }

  async importCsv(dto: ImportCatalogDto) {
    const rows = parseCsv(dto.csv);
    if (rows.length < 2) throw new BadRequestException({ code: 'CSV_EMPTY', message: 'El archivo no contiene productos' });
    if (rows.length > 2001) throw new BadRequestException({ code: 'CSV_LIMIT_EXCEEDED', message: 'Máximo 2.000 productos por importación' });
    const header = rows[0].map((cell) => cell.trim().toLowerCase());
    const required = ['name', 'sku', 'unit_id', 'sale_price'];
    if (required.some((key) => !header.includes(key))) throw new BadRequestException({ code: 'CSV_HEADER_INVALID', message: `Columnas requeridas: ${required.join(', ')}` });
    const errors: Array<{ row: number; message: string }> = [];
    let imported = 0;
    for (let index = 1; index < rows.length; index += 1) {
      const values = Object.fromEntries(header.map((key, position) => [key, rows[index][position]?.trim() ?? '']));
      try {
        const candidate = plainToInstance(CreateProductDto, {
          name: values.name, sku: values.sku, unitId: values.unit_id, salePrice: values.sale_price,
          barcode: values.barcode || undefined, categoryId: values.category_id || undefined,
          taxId: values.tax_id || undefined, minimumStock: values.minimum_stock || '0',
          tracksInventory: values.tracks_inventory !== 'false',
        });
        const validationErrors = await validate(candidate, { whitelist: true, forbidNonWhitelisted: true });
        if (validationErrors.length) throw new BadRequestException({ code: 'CSV_ROW_INVALID', message: 'Campos inválidos' });
        await this.createProduct(candidate);
        imported += 1;
      } catch (error) {
        errors.push({ row: index + 1, message: error instanceof Error ? error.message : 'Fila inválida' });
      }
    }
    return { imported, rejected: errors.length, errors };
  }

  async exportCsv(): Promise<string> {
    const products = await this.manager().find(Product, { order: { name: 'ASC' } });
    const escape = (value: string | null) => `"${(value ?? '').replaceAll('"', '""')}"`;
    return [
      'name,sku,barcode,unit_id,category_id,tax_id,sale_price,minimum_stock,tracks_inventory',
      ...products.map((p) => [p.name, p.sku, p.barcode, p.unitId, p.categoryId, p.taxId, p.salePrice, p.minimumStock, String(p.tracksInventory)].map(escape).join(',')),
    ].join('\n');
  }

  private async assertProductReferences(manager: EntityManager, dto: CreateProductDto): Promise<void> {
    const [unit, category, tax] = await Promise.all([
      manager.findOneBy(UnitOfMeasure, { id: dto.unitId, isActive: true }),
      dto.categoryId ? manager.findOneBy(Category, { id: dto.categoryId }) : Promise.resolve(null),
      dto.taxId ? manager.findOneBy(Tax, { id: dto.taxId, isActive: true }) : Promise.resolve(null),
    ]);
    if (!unit) throw new BadRequestException({ code: 'UNIT_NOT_FOUND', message: 'Unidad de medida inválida' });
    if (dto.categoryId && !category) throw new BadRequestException({ code: 'CATEGORY_NOT_FOUND', message: 'Categoría inválida' });
    if (dto.taxId && !tax) throw new BadRequestException({ code: 'TAX_NOT_FOUND', message: 'Impuesto inválido' });
  }
}

function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') { field += '"'; index += 1; } else quoted = !quoted;
    } else if (char === ',' && !quoted) { row.push(field); field = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && input[index + 1] === '\n') index += 1;
      row.push(field); field = '';
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
    } else field += char;
  }
  if (quoted) throw new BadRequestException({ code: 'CSV_MALFORMED', message: 'Comillas sin cerrar en CSV' });
  row.push(field);
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}
