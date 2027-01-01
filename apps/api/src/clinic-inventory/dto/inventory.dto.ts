import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const STOCK_ITEM_CATEGORIES = ['MEDICINE', 'LAB_CONSUMABLE'] as const;
export type StockItemCategory = (typeof STOCK_ITEM_CATEGORIES)[number];

export class ListInventoryQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  activeOnly?: boolean;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(STOCK_ITEM_CATEGORIES, {
    message: 'Category must be MEDICINE or LAB_CONSUMABLE',
  })
  category?: StockItemCategory;
}

export class CreateSupplierDto {
  @IsString()
  @IsNotEmpty({ message: 'Supplier name is required' })
  @Matches(/^[A-Za-z\s]+$/, {
    message: 'Supplier name can only contain letters and spaces',
  })
  @MaxLength(200)
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'Mobile number is required' })
  @Matches(/^\d{10}$/, {
    message: 'Mobile number must be exactly 10 digits',
  })
  mobileNumber!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(200)
  email?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  physicalAddress?: string;
}

export class UpdateSupplierDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Supplier name cannot be empty' })
  @Matches(/^[A-Za-z\s]+$/, {
    message: 'Supplier name can only contain letters and spaces',
  })
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Mobile number cannot be empty' })
  @Matches(/^\d{10}$/, {
    message: 'Mobile number must be exactly 10 digits',
  })
  mobileNumber?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? '' : value))
  @IsString()
  @MaxLength(200)
  email?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? '' : value))
  @IsString()
  @MaxLength(500)
  physicalAddress?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockItemUnitDto)
  units?: StockItemUnitDto[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class SupplierPaymentLineDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Payment amount must be greater than 0' })
  amount!: number;

  @IsString()
  @IsNotEmpty({ message: 'Payment method is required' })
  @MaxLength(50)
  paymentMethod!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  accountId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  referenceNo?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  bankName?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  payableDate?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(20)
  chequeType?: 'OPEN' | 'CROSSED';
}

export class RecordSupplierPaymentDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  grnId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  grnIds?: string[];

  @ValidateIf((o: RecordSupplierPaymentDto) => !o.lines || o.lines.length === 0)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Payment amount must be greater than 0' })
  amount?: number;

  @ValidateIf((o: RecordSupplierPaymentDto) => !o.lines || o.lines.length === 0)
  @IsString()
  @IsNotEmpty({ message: 'Payment method is required' })
  @MaxLength(50)
  paymentMethod?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  accountId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  referenceNo?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  bankName?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  payableDate?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(20)
  chequeType?: 'OPEN' | 'CROSSED';

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SupplierPaymentLineDto)
  lines?: SupplierPaymentLineDto[];

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  paidAt?: string;
}

export class SupplierCashbookQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  supplierId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(50)
  paymentMethod?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  from?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  to?: string;
}

export class CreateBrandDto {
  @IsString()
  @IsNotEmpty({ message: 'Brand name is required' })
  @MaxLength(120)
  name!: string;
}

export class StockItemUnitDto {
  @IsString()
  @IsNotEmpty({ message: 'Unit name is required' })
  @MaxLength(50)
  unitName!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Conversion factor must be greater than 0' })
  conversionFactor!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Unit selling price cannot be negative' })
  sellingPrice?: number | null;
}

export class CreateStockItemDto {
  @IsUUID('4', { message: 'Select a valid brand' })
  brandId!: string;

  @IsOptional()
  @IsIn(STOCK_ITEM_CATEGORIES, {
    message: 'Category must be MEDICINE or LAB_CONSUMABLE',
  })
  category?: StockItemCategory;

  @IsString()
  @IsNotEmpty({ message: 'Item name is required' })
  @MaxLength(200)
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'Measurement type is required' })
  @MaxLength(50)
  measurementType!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Buying price cannot be negative' })
  buyingPrice!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Selling price cannot be negative' })
  sellingPrice!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Reorder level cannot be negative' })
  reorderLevel?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(50)
  packUnit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Units per pack must be greater than 0' })
  unitsPerPack?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockItemUnitDto)
  units?: StockItemUnitDto[];
}

export class UpdateStockItemDto {
  @IsOptional()
  @IsUUID('4', { message: 'Select a valid brand' })
  brandId?: string;

  @IsOptional()
  @IsIn(STOCK_ITEM_CATEGORIES, {
    message: 'Category must be MEDICINE or LAB_CONSUMABLE',
  })
  category?: StockItemCategory;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  measurementType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  buyingPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sellingPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  reorderLevel?: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? '' : value))
  @IsString()
  @MaxLength(50)
  packUnit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Units per pack must be greater than 0' })
  unitsPerPack?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockItemUnitDto)
  units?: StockItemUnitDto[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class CreateGrnItemDto {
  @IsUUID('4', { message: 'Select a valid stock item' })
  stockItemId!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Quantity must be greater than 0' })
  quantity!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Buying price cannot be negative' })
  buyingPrice!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Selling price cannot be negative' })
  sellingPrice!: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(50)
  enteredUnit?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Conversion factor must be greater than 0' })
  conversionFactor?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  batchNumber?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Manufacture date must be in YYYY-MM-DD format',
  })
  manufactureDate?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Expiry date must be in YYYY-MM-DD format',
  })
  expiryDate?: string;
}

export class WriteOffBatchDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(300)
  reason?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ExpiryAlertsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

export class CreateGrnPaymentDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Payment amount must be greater than 0' })
  amount!: number;

  @IsIn(['CASH', 'CARD_EXTERNAL', 'BANK_TRANSFER'], {
    message: 'Payment method must be CASH, CARD_EXTERNAL, or BANK_TRANSFER',
  })
  paymentMethod!: 'CASH' | 'CARD_EXTERNAL' | 'BANK_TRANSFER';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  accountId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(100)
  referenceNo?: string;
}

export class CreateGrnDto {
  @IsUUID('4', { message: 'Select a valid supplier' })
  supplierId!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  grnDate?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one stock item to the GRN' })
  @ValidateNested({ each: true })
  @Type(() => CreateGrnItemDto)
  items!: CreateGrnItemDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateGrnPaymentDto)
  payment?: CreateGrnPaymentDto;
}

export class ListStockLedgerQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID('4')
  stockItemId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(['GRN', 'SELL', 'EXPIRED_WRITEOFF', 'ADJUSTMENT'])
  inOutType?: 'GRN' | 'SELL' | 'EXPIRED_WRITEOFF' | 'ADJUSTMENT';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  from?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  to?: string;
}
