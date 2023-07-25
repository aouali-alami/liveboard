import { Transform, Type } from 'class-transformer';
import { IsEmail, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { normaliseEmail, trim } from '../../common/transforms';

export class CreateBoardDto {
  @Transform(trim)
  @IsString()
  @Length(1, 80)
  name!: string;
}

export class AddMemberDto {
  @Transform(normaliseEmail)
  @IsEmail()
  email!: string;
}

export class ActivityQueryDto {
  /** Only return entries newer than this activity id. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  after?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
