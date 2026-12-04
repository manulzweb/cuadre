import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateMembershipDto, CreateTenantDto } from './dto/index.js';
import { Membership, Tenant } from './entities/index.js';
import { TenantStatus } from './entities/platform.enums.js';
import { PLATFORM_DATA_SOURCE } from './platform.constants.js';

@Injectable()
export class PlatformService {
  constructor(
    @InjectRepository(Tenant, PLATFORM_DATA_SOURCE)
    private readonly tenants: Repository<Tenant>,
    @InjectRepository(Membership, PLATFORM_DATA_SOURCE)
    private readonly memberships: Repository<Membership>,
  ) {}

  async createTenant(input: CreateTenantDto): Promise<Tenant> {
    try {
      return await this.tenants.save(
        this.tenants.create({
          ...input,
          featureFlags: input.featureFlags ?? {},
        }),
      );
    } catch (error) {
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException({
          code: 'TENANT_ALREADY_EXISTS',
          message: 'El tenant ya existe',
        });
      throw error;
    }
  }

  addMembership(input: CreateMembershipDto): Promise<Membership> {
    return this.memberships.save(this.memberships.create(input));
  }

  async setStatus(id: string, status: TenantStatus): Promise<Tenant> {
    const tenant = await this.tenants.findOneBy({ id });
    if (!tenant)
      throw new NotFoundException({
        code: 'TENANT_NOT_FOUND',
        message: 'Tenant no encontrado',
      });
    tenant.status = status;
    return this.tenants.save(tenant);
  }
}
