import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength, MinLength } from 'class-validator';
import { normaliseEmail, trim } from '../../common/transforms';

export class LoginDto {
  @Transform(normaliseEmail)
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

export class RegisterDto {
  @Transform(normaliseEmail)
  @IsEmail()
  email!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 60)
  name!: string;

  /** bcrypt only hashes the first 72 bytes, so longer passwords are refused. */
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}
