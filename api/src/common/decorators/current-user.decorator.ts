// src/common/decorators/current-user.decorator.ts

import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthChannel } from '../constants/cookie.constant.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  tenantId?: string;
  sessionId: string;
  channel: AuthChannel;
  tokenVersion: number;
  roles: string[];
  permissions: string[];
}

export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser;
    if (!user) return null;
    return data ? user[data] : user;
  },
);
