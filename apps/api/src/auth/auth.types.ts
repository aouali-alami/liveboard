/** The authenticated user, as carried by the JWT. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface JwtPayload {
  sub: string;
  name: string;
  email: string;
}
