import { SetMetadata } from '@nestjs/common';
import { PERMISSIONS_KEY } from '../constants/permissions-key.constant.js';

export const Permissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
