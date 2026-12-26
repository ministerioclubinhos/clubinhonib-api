import {
  IsString,
  MaxLength,
  Matches,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsUUID,
} from 'class-validator';
export class PushSubscriptionDto {
  @IsString() @MaxLength(2048) endpoint: string;
  @Matches(/^B[A-Za-z0-9_-]{86}$/) p256dh: string;
  @Matches(/^[A-Za-z0-9_-]{22}$/) auth: string;
  @Matches(/^B[A-Za-z0-9_-]{86}$/) applicationKey: string;
  @IsOptional() @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER) expirationTime?:
    | number
    | null;
  @IsUUID() owner: string;
}
