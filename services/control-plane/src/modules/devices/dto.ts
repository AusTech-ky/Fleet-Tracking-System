import { IsIn, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { ASSET_TYPES, type AssetType, type DeviceStatus } from '../../domain/entities';

export class CreateDeviceDto {
  @Matches(/^\d{15}$/, { message: 'imei must be exactly 15 digits' })
  imei!: string;

  @IsString()
  @MinLength(2)
  model!: string;

  @IsOptional()
  @IsString()
  name?: string | null;

  /** asset category → map icon; defaults to 'car' */
  @IsOptional()
  @IsIn(ASSET_TYPES as unknown as string[])
  assetType?: AssetType;

  @IsOptional()
  @IsString()
  departmentId?: string | null;

  /** SIM identifiers. Shape is checked in the service, which owns normalisation. */
  @IsOptional()
  @IsString()
  iccid?: string | null;

  @IsOptional()
  @IsString()
  msisdn?: string | null;
}

/**
 * Record (or clear) the SIM in a tracker. Both fields are optional so you can
 * set one without touching the other; an empty string clears a field.
 */
export class SetSimDto {
  @IsOptional()
  @IsString()
  iccid?: string | null;

  @IsOptional()
  @IsString()
  msisdn?: string | null;
}

/**
 * Edit a provisioned tracker's details. Every field is optional and only the
 * ones present are touched, so the dialog can send a partial patch and a field
 * the operator never opened is not overwritten with a stale value.
 *
 * `imei` is here but is not an ordinary field: it is the tracker's identity,
 * and the service restricts who may change it and re-keys the ingestion
 * allow-list when it does.
 */
export class UpdateDeviceDto {
  @IsOptional()
  @Matches(/^\d{15}$/, { message: 'imei must be exactly 15 digits' })
  imei?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  model?: string;

  @IsOptional()
  @IsString()
  name?: string | null;

  @IsOptional()
  @IsIn(ASSET_TYPES as unknown as string[])
  assetType?: AssetType;

  @IsOptional()
  @IsString()
  departmentId?: string | null;

  @IsOptional()
  @IsString()
  iccid?: string | null;

  @IsOptional()
  @IsString()
  msisdn?: string | null;
}

export class RenameDeviceDto {
  @IsOptional()
  @IsString()
  name!: string | null;
}

export class AssignDepartmentDto {
  @IsOptional()
  @IsString()
  departmentId!: string | null;
}

export class UpdateDeviceStatusDto {
  @IsIn(['provisioned', 'active', 'suspended', 'retired'])
  status!: DeviceStatus;
}

export class AssignVehicleDto {
  @IsOptional()
  @IsString()
  vehicleId!: string | null;
}

export class SetAssetTypeDto {
  @IsIn(ASSET_TYPES as unknown as string[])
  assetType!: AssetType;
}
