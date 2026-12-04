import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';

export const TENANT_INVENTORY_POLICY = Symbol.for('CUADRE_TENANT_INVENTORY_POLICY');

export interface TenantInventoryPolicyProvider {
  allowNegativeStock(): Promise<boolean>;
}

@Injectable()
export class InventoryPolicyAccessor {
  constructor(private readonly moduleRef: ModuleRef) {}

  async allowNegativeStock(): Promise<boolean> {
    const provider = this.moduleRef.get<TenantInventoryPolicyProvider>(TENANT_INVENTORY_POLICY, { strict: false });
    return provider ? provider.allowNegativeStock() : false;
  }
}
