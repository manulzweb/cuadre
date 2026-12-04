export interface LoginResponseDto {
  accessToken: string;
  expiresIn: number;
  csrfToken: string;
  csrfExpiresAt: string;
  user: {
    id: string;
    email: string;
    tenantId?: string;
    roles: string[];
    permissions: string[];
  };
}
