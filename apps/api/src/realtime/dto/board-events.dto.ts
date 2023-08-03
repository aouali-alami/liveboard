import type {
  BoardJoinPayload,
  CardChanges,
  CardCreatePayload,
  CardDeletePayload,
  CardMovePayload,
  CardTypingPayload,
  CardUpdatePayload,
  CursorMovePayload,
} from '@liveboard/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trim } from '../../common/transforms';

export const TITLE_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 5000;
const CURSOR_MAX = 100_000;

export class BoardJoinDto implements BoardJoinPayload {
  @IsUUID()
  boardId!: string;
}

export class CardCreateDto implements CardCreatePayload {
  @IsUUID()
  columnId!: string;

  @Transform(trim)
  @IsString()
  @Length(1, TITLE_MAX_LENGTH)
  title!: string;
}

export class CardChangesDto implements CardChanges {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, TITLE_MAX_LENGTH)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX_LENGTH)
  description?: string;
}

export class CardUpdateDto implements CardUpdatePayload {
  @IsUUID()
  cardId!: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => CardChangesDto)
  changes!: CardChangesDto;

  @IsInt()
  @Min(1)
  version!: number;
}

export class CardMoveDto implements CardMovePayload {
  @IsUUID()
  cardId!: string;

  @IsUUID()
  toColumn!: string;

  @IsInt()
  @Min(0)
  position!: number;

  @IsInt()
  @Min(1)
  version!: number;
}

export class CardDeleteDto implements CardDeletePayload {
  @IsUUID()
  cardId!: string;

  @IsInt()
  @Min(1)
  version!: number;
}

export class CardTypingDto implements CardTypingPayload {
  @IsUUID()
  cardId!: string;

  @IsBoolean()
  typing!: boolean;
}

export class CursorMoveDto implements CursorMovePayload {
  @IsNumber()
  @Min(0)
  @Max(CURSOR_MAX)
  x!: number;

  @IsNumber()
  @Min(0)
  @Max(CURSOR_MAX)
  y!: number;
}
